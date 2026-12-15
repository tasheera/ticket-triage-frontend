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

function unavailable(stage: string, details: Record<string, string | number | boolean | string[]>) {
  console.error("[voice/session] unavailable", { stage, ...details });
  return sessionResponse({ error: "voice_unavailable" }, 503);
}

class UpstreamResponseError extends Error {
  readonly status: number;
  readonly reason: "http_error" | "invalid_response";

  constructor(status: number, reason: "http_error" | "invalid_response") {
    super(reason);
    this.status = status;
    this.reason = reason;
  }
}

function dependencyUnavailable(stage: "upstash" | "elevenlabs", error: unknown) {
  if (error instanceof UpstreamResponseError) {
    return unavailable(stage, { reason: error.reason, upstreamStatus: error.status });
  }

  // Upstream errors can contain request details. Log only a known category.
  const errorName = error instanceof Error ? error.name : "";
  const reason = errorName === "TimeoutError" ? "timeout"
    : errorName === "SyntaxError" ? "invalid_response"
    : "request_failed";
  return unavailable(stage, { reason });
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
  const forwardedIp = request.headers.get("x-vercel-forwarded-for")?.trim();
  const ip = onVercel
    ? forwardedIp
    : process.env.NODE_ENV === "development" && localHosts.has(new URL(origin).hostname)
      ? "127.0.0.1"
      : undefined;
  const ipVersion = isIP(ip ?? "");
  const agentId = process.env.NEXT_PUBLIC_ELEVENLABS_AGENT_ID?.trim();
  const apiKey = process.env.ELEVENLABS_API_KEY?.trim();
  const redisUrl = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const redisToken = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (!agentId || !apiKey || !redisUrl || !redisToken) {
    const missing = Object.entries({
      NEXT_PUBLIC_ELEVENLABS_AGENT_ID: agentId,
      ELEVENLABS_API_KEY: apiKey,
      UPSTASH_REDIS_REST_URL: redisUrl,
      UPSTASH_REDIS_REST_TOKEN: redisToken,
    }).filter(([, value]) => !value).map(([name]) => name);
    return unavailable("configuration", { missing });
  }
  if (!ip || !ipVersion) {
    return unavailable("client_ip", { onVercel, forwardedIpPresent: Boolean(forwardedIp) });
  }

  const redis = async (command: (string | number)[]) => {
    const response = await fetch(redisUrl, {
      method: "POST",
      headers: { Authorization: `Bearer ${redisToken}`, "Content-Type": "application/json" },
      body: JSON.stringify(command),
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) throw new UpstreamResponseError(response.status, "http_error");
    const data: unknown = await response.json();
    if (!data || typeof data !== "object" || !Object.hasOwn(data, "result")) {
      throw new UpstreamResponseError(response.status, "invalid_response");
    }
    return (data as { result: unknown }).result;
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
    if (result !== 1) return unavailable("upstash", { reason: "invalid_quota_result" });
  } catch (error) {
    return dependencyUnavailable("upstash", error);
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
    if (!response.ok) throw new UpstreamResponseError(response.status, "http_error");
    const data = await response.json() as { signed_url?: unknown } | null;
    const signedUrl = data?.signed_url;
    if (typeof signedUrl !== "string" || !URL.canParse(signedUrl)) {
      throw new UpstreamResponseError(response.status, "invalid_response");
    }
    const url = new URL(signedUrl);
    if (url.origin !== "wss://api.elevenlabs.io" || url.pathname !== "/v1/convai/conversation") {
      throw new UpstreamResponseError(response.status, "invalid_response");
    }
    return sessionResponse({ signedUrl }, 200);
  } catch (error) {
    // A provider error can be retried. Remove only the reservation this request owns.
    await redis(["SREM", key, reservation]).catch(() => undefined);
    return dependencyUnavailable("elevenlabs", error);
  }
}
