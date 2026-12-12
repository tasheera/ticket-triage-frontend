"use client";

import { useEffect, useRef, useState, type SubmitEvent } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, CircleAlert, Eye, EyeOff, Inbox, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type FieldErrors = { email?: string; password?: string };
type SignInPhase = "idle" | "submitting" | "slow" | "redirecting";

function getSignInError(status: number) {
    if (status === 401) return "The email or password is incorrect. Please try again.";
    if (status === 403) return "This account does not have access to the agent workspace.";
    if (status === 429) return "Too many sign-in attempts. Please wait before trying again.";
    if (status >= 500 || status === 408) {
        return "The sign-in service is taking longer than expected or is temporarily unavailable. Please try again shortly.";
    }
    return "We couldn’t sign you in. Please check your details and try again.";
}

export default function LoginForm() {
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [showPassword, setShowPassword] = useState(false);
    const [phase, setPhase] = useState<SignInPhase>("idle");
    const [errors, setErrors] = useState<FieldErrors>({});
    const [submitError, setSubmitError] = useState<string | null>(null);
    const emailRef = useRef<HTMLInputElement>(null);
    const passwordRef = useRef<HTMLInputElement>(null);
    const errorRef = useRef<HTMLDivElement>(null);
    const activeRequest = useRef<AbortController | null>(null);
    const router = useRouter();
    const isSubmitting = phase !== "idle";

    useEffect(() => {
        if (submitError) errorRef.current?.focus();
    }, [submitError]);

    useEffect(() => () => {
        activeRequest.current?.abort();
        activeRequest.current = null;
    }, []);

    async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
        event.preventDefault();
        if (activeRequest.current || isSubmitting) return;

        const newErrors: FieldErrors = {};
        if (!email.trim()) newErrors.email = "Enter your email address.";
        else if (!emailRef.current?.validity.valid) newErrors.email = "Enter a valid email address.";
        if (!password) newErrors.password = "Enter your password.";

        setErrors(newErrors);
        setSubmitError(null);
        if (Object.keys(newErrors).length > 0) {
            (newErrors.email ? emailRef : passwordRef).current?.focus();
            return;
        }

        const controller = new AbortController();
        activeRequest.current = controller;
        const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(50_000)]);
        let signedIn = false;
        setPhase("submitting");
        const slowTimer = window.setTimeout(() => {
            if (activeRequest.current === controller) setPhase("slow");
        }, 8_000);

        try {
            const response = await fetch("/api/auth/login", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ email: email.trim(), password }),
                signal,
            });

            if (!response.ok) {
                setSubmitError(getSignInError(response.status));
                return;
            }

            signedIn = true;
            window.clearTimeout(slowTimer);
            setPhase("redirecting");
            router.replace("/dashboard");
            router.refresh();
        } catch {
            if (controller.signal.aborted) return;
            setSubmitError(signal.aborted
                ? "Sign-in took too long. The service may still be starting up. Please try again shortly."
                : "We couldn’t connect to the sign-in service. Check your connection and try again.");
        } finally {
            window.clearTimeout(slowTimer);
            if (activeRequest.current === controller) {
                activeRequest.current = null;
                if (!signedIn) setPhase("idle");
            }
        }
    }

    const inputClassName = "h-12 rounded-xl border-slate-200 bg-slate-50/70 px-4 text-slate-900 placeholder:text-slate-400 focus-visible:border-indigo-500 focus-visible:ring-indigo-500/15";

    return (
        <main className="flex min-h-svh items-center justify-center bg-[#f5f6fa] px-4 py-6 text-slate-900 sm:px-8 sm:py-8">
            <div className="grid w-full max-w-lg overflow-hidden rounded-3xl border border-slate-200/70 bg-white shadow-xl shadow-slate-200/60 lg:min-h-160 lg:max-w-6xl lg:grid-cols-2">
                <aside className="relative hidden flex-col overflow-hidden bg-indigo-950 px-10 py-10 text-white lg:flex xl:px-12">
                    <div aria-hidden="true" className="pointer-events-none absolute -left-48 top-36 size-120 rounded-full border border-white/5" />
                    <div aria-hidden="true" className="pointer-events-none absolute -bottom-60 -right-52 size-140 rounded-full bg-indigo-500/15 blur-3xl" />

                    <Link href="/" className="relative flex w-fit items-center gap-2.5 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300">
                        <span className="flex size-9 items-center justify-center rounded-xl border border-white/15 bg-white/10">
                            <Inbox aria-hidden="true" className="size-5" />
                        </span>
                        <span className="text-base font-semibold tracking-tight">AI Ticket Triage</span>
                    </Link>

                    <div className="relative mt-10">
                        <p className="text-xs font-medium tracking-[0.18em] text-indigo-300 uppercase">A little order. A lot of clarity.</p>
                        <h2 className="mt-4 text-[2.75rem] leading-[1.12] font-semibold tracking-tight">Less sorting.<br /><span className="text-indigo-300">More solving.</span></h2>
                        <p className="mt-5 max-w-80 text-sm leading-6 text-indigo-100/75">Turn incoming requests into clear priorities, so you can focus on the people who need you.</p>
                    </div>

                    <div aria-hidden="true" className="pointer-events-none relative -mx-6 my-2 h-72 xl:h-76">
                        <Image
                            src="/images/login-illustration.jpeg"
                            alt=""
                            width={2496}
                            height={1664}
                            sizes="(min-width: 1280px) 456px, 432px"
                            className="mx-auto h-full w-auto max-w-full object-contain mix-blend-lighten"
                            style={{
                                // Fade only the outer background so the artwork blends into the panel
                                maskImage: "linear-gradient(to right, transparent, black 6%, black 94%, transparent), linear-gradient(to bottom, transparent, black 8%, black 92%, transparent)",
                                maskComposite: "intersect",
                            }}
                        />
                    </div>
                    <p className="relative mt-auto pt-6 text-xs leading-5 text-indigo-200/70">AI-powered classification. Human-powered support.</p>
                </aside>

                <section aria-labelledby="login-heading" className="flex min-w-0 flex-col px-6 py-7 sm:px-12 sm:py-8 lg:px-14 xl:px-16">
                    <Link href="/" className="inline-flex w-fit items-center gap-2 rounded-md text-xs text-slate-500 transition-colors hover:text-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500">
                        <ArrowLeft aria-hidden="true" className="size-3.5" /> Back to home
                    </Link>

                    <div className="my-auto py-8">
                        <div className="mb-8 flex items-center gap-2.5 text-sm font-semibold lg:hidden">
                            <span className="flex size-9 items-center justify-center rounded-xl bg-indigo-600 text-white"><Inbox aria-hidden="true" className="size-4.5" /></span>
                            AI Ticket Triage
                        </div>
                        <p className="text-xs font-semibold tracking-[0.16em] text-indigo-600 uppercase">Agent workspace</p>
                        <h1 id="login-heading" className="mt-3 text-3xl font-semibold tracking-tight sm:text-[2rem]">Welcome back</h1>
                        <p className="mt-3 text-sm leading-6 text-slate-500">Sign in to your account. Your support inbox is waiting.</p>

                        <form onSubmit={handleSubmit} noValidate className="mt-8">
                            <div>
                                <Label htmlFor="loginEmail" className="mb-2 block text-sm font-medium text-slate-700">Email address</Label>
                                <Input
                                    ref={emailRef}
                                    id="loginEmail"
                                    name="email"
                                    value={email}
                                    onChange={event => { setEmail(event.target.value); setErrors(previous => ({ ...previous, email: undefined })); }}
                                    type="email"
                                    autoComplete="username"
                                    autoCapitalize="none"
                                    spellCheck={false}
                                    placeholder="you@company.com"
                                    required
                                    disabled={isSubmitting}
                                    aria-invalid={Boolean(errors.email)}
                                    aria-describedby={errors.email ? "login-email-error" : undefined}
                                    className={inputClassName}
                                />
                                <p id="login-email-error" className="min-h-6 pt-1 text-xs text-red-600">{errors.email}</p>
                            </div>

                            <div className="mt-2">
                                <Label htmlFor="password" className="mb-2 block text-sm font-medium text-slate-700">Password</Label>
                                <div className="relative">
                                    <Input
                                        ref={passwordRef}
                                        id="password"
                                        name="password"
                                        value={password}
                                        onChange={event => { setPassword(event.target.value); setErrors(previous => ({ ...previous, password: undefined })); }}
                                        type={showPassword ? "text" : "password"}
                                        autoComplete="current-password"
                                        placeholder="Enter your password"
                                        required
                                        disabled={isSubmitting}
                                        aria-invalid={Boolean(errors.password)}
                                        aria-describedby={errors.password ? "password-error" : undefined}
                                        className={`${inputClassName} pr-12`}
                                    />
                                    <button
                                        type="button"
                                        onClick={() => setShowPassword(previous => !previous)}
                                        aria-label={showPassword ? "Hide password" : "Show password"}
                                        aria-pressed={showPassword}
                                        className="absolute inset-y-0 right-0 flex w-12 items-center justify-center rounded-r-xl text-slate-400 transition-colors hover:text-indigo-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-500"
                                    >
                                        {showPassword ? <EyeOff aria-hidden="true" className="size-4.5" /> : <Eye aria-hidden="true" className="size-4.5" />}
                                    </button>
                                </div>
                                <p id="password-error" className="min-h-6 pt-1 text-xs text-red-600">{errors.password}</p>
                            </div>

                            {submitError && (
                                <div ref={errorRef} role="alert" tabIndex={-1} className="mt-3 flex gap-2.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-sm leading-5 text-red-800 focus:outline-none focus:ring-2 focus:ring-red-200">
                                    <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
                                    <p>{submitError}</p>
                                </div>
                            )}

                            <Button type="submit" disabled={isSubmitting} className="mt-4 h-12 w-full gap-2 rounded-xl bg-indigo-600 text-sm font-medium text-white hover:bg-indigo-700 focus-visible:ring-indigo-500/30 disabled:opacity-75">
                                {isSubmitting ? <LoaderCircle aria-hidden="true" className="size-4 motion-safe:animate-spin" /> : null}
                                {phase === "redirecting" ? "Opening your workspace…" : isSubmitting ? "Signing in…" : "Sign in"}
                                {!isSubmitting && <ArrowRight aria-hidden="true" className="size-4" />}
                            </Button>

                            <div role="status" aria-live="polite" aria-atomic="true" className="min-h-14 pt-3 text-center text-xs leading-5 text-slate-500">
                                {phase === "submitting" && "Checking your details…"}
                                {phase === "slow" && "This is taking a little longer. The service may be waking up. Please keep this page open."}
                                {phase === "redirecting" && "You’re signed in. Taking you to your inbox…"}
                            </div>
                        </form>

                    </div>

                    <p className="text-center text-[11px] text-slate-400">A clearer inbox. A calmer workday.</p>
                </section>
            </div>
        </main>
    );
}
