import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';

export const maxDuration = 60;

export async function POST(request: Request) {
    let body: unknown;
    try {
        body = await request.json();
    } catch {
        return NextResponse.json({ message: "Invalid sign-in request." }, { status: 400 });
    }

    if (!body || typeof body !== "object" ||
        !("email" in body) || typeof body.email !== "string" || !body.email.trim() ||
        !("password" in body) || typeof body.password !== "string" || !body.password) {
        return NextResponse.json({ message: "Email and password are required." }, { status: 400 });
    }

    if (!process.env.BACKEND_URL) {
        return NextResponse.json({ message: "The sign-in service is unavailable." }, { status: 503 });
    }

    const timeout = AbortSignal.timeout(45_000);

    try {
        const backendResponse = await fetch(
            `${process.env.BACKEND_URL}/api/auth/login`,
            {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ email: body.email.trim(), password: body.password }),
                signal: AbortSignal.any([request.signal, timeout]),
                cache: "no-store",
            }
        );

        if (!backendResponse.ok) {

            const status = backendResponse.status;
            const message = status === 401 ? "Email or password is incorrect."
                : status === 403 ? "This account does not have access to the agent workspace."
                : status === 429 ? "Too many sign-in attempts. Please wait before trying again."
                : status >= 500 || status === 408 ? "The sign-in service is temporarily unavailable. Please try again shortly."
                : "Could not sign in. Please check your details and try again.";
            return NextResponse.json(
                { message },
                { status }
            );
        }

        const data = await backendResponse.json().catch(error => {
            if (timeout.aborted || request.signal.aborted) throw error;
            return null;
        });

        if (typeof data?.token !== "string" || !data.token.trim()) {
            return NextResponse.json({ message: "The sign-in service returned an invalid response." }, { status: 502 });
        }

        const cookieStore = await cookies();
        cookieStore.set("auth-token", data.token, {
            httpOnly: true,
            secure: process.env.NODE_ENV === "production",
            sameSite: "strict",
            maxAge: 60 * 60 * 24,
            path: "/"
        });

        return NextResponse.json({
            name: data.name,
            email: data.email,
            role: data.role,
        });

    } catch {
        return NextResponse.json(
            { message: timeout.aborted ? "Sign-in timed out. Please try again shortly." : "Could not reach the sign-in service. Please try again shortly." },
            { status: timeout.aborted ? 504 : 503 }
        );
    }
}
