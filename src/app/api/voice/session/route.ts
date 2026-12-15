import { createHmac, randomUUID } from "node:crypto";
import { isIP } from "node:net";

const secondsPerDay = 86_400;
const colomboOffsetSeconds = 5 * 3600 + 30 * 60;
const dailySessionLimit = 7;
const localHosts = new Set(["localhost", "127.0.0.1", "[::1]", "ticket-triage.localhost"]);
const reserveSession = `
  -- Preserve any session reserved by the previous one-session limit.
  if redis.call('TYPE', KEYS[1]).ok == 'string' then
    local existing = redis.call('GET', KEYS[1])
    redis.call('DEL', KEYS[1])
    redis.call('SADD', KEYS[1], existing)
  end

  if redis.call('SCARD', KEYS[1]) >= tonumber(ARGV[2]) then
    return 0
  end

  redis.call('SADD', KEYS[1], ARGV[1])
  redis.call('EXPIREAT', KEYS[1], ARGV[3])
  return 1
`;

function sessionResponse(body: object, status: number, retryAfter?: number) {
  const headers = new Headers({ "Cache-Control": "no-store" });
  if (retryAfter !== undefined) headers.set("Retry-After", String(retryAfter));
  return Response.json(body, { status, headers });
}

function unavailable() {
  return sessionResponse({ error: "voice_unavailable" }, 503);
}

export async function POST(request: Request) {
  const onVercel = process.env.VERCEL === "1";
  const requestUrl = new URL(request.url);
  const host = request.headers.get("host");
  const origin = host ? `${onVercel ? "https:" : requestUrl.protocol}//${host}` : requestUrl.origin;
  if (request.headers.get("origin") !== origin) {
    return sessionResponse({ error: "invalid_origin" }, 403);
  }

  // Vercel supplies this header at its ingress. A local dev run uses a shared loopback bucket.
  const ip = onVercel
    ? request.headers.get("x-vercel-forwarded-for")?.trim()
    : process.env.NODE_ENV === "development" && localHosts.has(new URL(origin).hostname)
      ? "127.0.0.1"
      : undefined;
  const ipVersion = isIP(ip ?? "");
  const agentId = process.env.NEXT_PUBLIC_ELEVENLABS_AGENT_ID?.trim();
  const apiKey = process.env.ELEVENLABS_API_KEY?.trim();
  const redisUrl = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const redisToken = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (!ip || !ipVersion || !agentId || !apiKey || !redisUrl || !redisToken) {
    return unavailable();
  }

  const redis = async (command: (string | number)[]) => {
    const response = await fetch(redisUrl, {
      method: "POST",
      headers: { Authorization: `Bearer ${redisToken}`, "Content-Type": "application/json" },
      body: JSON.stringify(command),
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) throw new Error("Voice quota store unavailable");
    const data = await response.json();
    if (!Object.hasOwn(data, "result")) throw new Error("Voice quota store returned an invalid result");
    return data.result as unknown;
  };

  const now = Math.floor(Date.now() / 1000);
  const day = Math.floor((now + colomboOffsetSeconds) / secondsPerDay);
  const resetAt = (day + 1) * secondsPerDay - colomboOffsetSeconds;
  const normalizedIp = ipVersion === 6 ? new URL(`http://[${ip}]`).hostname : ip;
  const identifier = createHmac("sha256", apiKey).update(`voice:${day}:${normalizedIp}`).digest("hex");
  const key = `ticket-triage:voice:${process.env.VERCEL_ENV ?? "local"}:${identifier}`;
  const reservation = randomUUID();
  try {
    const result = await redis(["EVAL", reserveSession, 1, key, reservation, dailySessionLimit, resetAt]);
    if (result === 0) return sessionResponse({ error: "daily_limit" }, 429, resetAt - now);
    if (result !== 1) return unavailable();
  } catch {
    return unavailable();
  }

  try {
    const endpoint = new URL("https://api.elevenlabs.io/v1/convai/conversation/get-signed-url");
    endpoint.searchParams.set("agent_id", agentId);
    endpoint.searchParams.set("include_conversation_id", "true");
    const response = await fetch(endpoint, {
      headers: { "xi-api-key": apiKey },
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) throw new Error("ElevenLabs could not issue a voice session");
    const { signed_url: signedUrl } = await response.json();
    const url = new URL(signedUrl);
    if (url.origin !== "wss://api.elevenlabs.io" || url.pathname !== "/v1/convai/conversation") {
      throw new Error("ElevenLabs returned an invalid voice session URL");
    }
    return sessionResponse({ signedUrl }, 200);
  } catch {
    // A provider error can be retried. Remove only the reservation this request owns.
    await redis(["SREM", key, reservation]).catch(() => undefined);
    return unavailable();
  }
}
