"use client";

import { useEffect, useRef, useState, type SubmitEvent } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Check, CircleAlert, Inbox, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import VoiceIntake, { type VoiceDraft } from "./VoiceIntake";

type TicketForm = {
  customerName: string;
  customerEmail: string;
  subject: string;
  description: string;
};
type FieldErrors = Partial<Record<keyof TicketForm, string>>;

const CONTACT_FIELDS = [
  { name: "customerName", label: "Name", type: "text", autoComplete: "name", placeholder: "Your full name" },
  { name: "customerEmail", label: "Email address", type: "email", autoComplete: "email", placeholder: "you@example.com" },
] as const;
const voiceAgentId = process.env.NEXT_PUBLIC_ELEVENLABS_AGENT_ID?.trim();

export default function SubmitPage() {
  const [form, setForm] = useState<TicketForm>({ customerName: "", customerEmail: "", subject: "", description: "" });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSuccess, setIsSuccess] = useState(false);
  const [pendingVoiceDraft, setPendingVoiceDraft] = useState<VoiceDraft | null>(null);
  const manuallyEditedDetails = useRef(false);
  const requestInFlight = useRef(false);
  const errorRef = useRef<HTMLDivElement>(null);
  const successRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (submitError) errorRef.current?.focus();
  }, [submitError]);

  useEffect(() => {
    if (isSuccess) successRef.current?.focus();
  }, [isSuccess]);

  function updateField(field: keyof TicketForm, value: string) {
    if (field === "subject" || field === "description") {
      manuallyEditedDetails.current = true;
    }
    setForm(previous => ({ ...previous, [field]: value }));
    setErrors(previous => ({ ...previous, [field]: undefined }));
  }

  function applyVoiceDraft(draft: VoiceDraft) {
    manuallyEditedDetails.current = false;
    setForm(previous => ({ ...previous, ...draft }));
    setErrors(previous => ({ ...previous, subject: undefined, description: undefined }));
    setPendingVoiceDraft(null);
  }

  function receiveVoiceDraft(draft: VoiceDraft) {
    if (requestInFlight.current) return false;

    if (manuallyEditedDetails.current) {
      setPendingVoiceDraft(draft);
    } else {
      applyVoiceDraft(draft);
    }
    return true;
  }

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (requestInFlight.current) return;

    const newErrors: FieldErrors = {};
    if (!form.customerName.trim()) newErrors.customerName = "Enter your name.";
    const emailInput = event.currentTarget.elements.namedItem("customerEmail") as HTMLInputElement;
    if (!form.customerEmail.trim()) newErrors.customerEmail = "Enter your email address.";
    else if (!emailInput.validity.valid) newErrors.customerEmail = "Enter a valid email address.";
    if (!form.subject.trim()) newErrors.subject = "Add a short subject for your request.";
    if (!form.description.trim()) newErrors.description = "Tell us a little about the issue.";

    setErrors(newErrors);
    setSubmitError(null);
    const firstError = Object.keys(newErrors)[0];
    if (firstError) {
      const firstInvalidField = event.currentTarget.elements.namedItem(firstError);
      if (firstInvalidField instanceof HTMLElement) firstInvalidField.focus();
      return;
    }

    requestInFlight.current = true;
    setIsSubmitting(true);

    try {
      const response = await fetch("/api/tickets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerName: form.customerName.trim(),
          customerEmail: form.customerEmail.trim(),
          subject: form.subject.trim(),
          description: form.description.trim(),
        }),
      });

      if (!response.ok) {
        const problem = await response.json().catch(() => null);
        if (response.status === 429) {
          setSubmitError("Too many submissions. Please wait a minute before trying again.");
        } else if (response.status >= 500) {
          setSubmitError("The support service is temporarily unavailable. Please try again shortly.");
        } else {
          const message = typeof problem?.detail === "string" ? problem.detail
            : typeof problem?.message === "string" ? problem.message
              : "We couldn’t submit your ticket. Please check your details and try again.";
          setSubmitError(message);
        }
        return;
      }

      setIsSuccess(true);
    } catch {
      setSubmitError("We couldn’t connect to the support service. Check your connection and try again.");
    } finally {
      requestInFlight.current = false;
      setIsSubmitting(false);
    }
  }

  const inputClassName = "h-12 rounded-xl border-slate-200 bg-slate-50/70 px-4 text-slate-900 placeholder:text-slate-400 focus-visible:border-indigo-500 focus-visible:ring-indigo-500/15";
  const labelClassName = "mb-2 block text-sm leading-5 font-medium text-slate-700";
  const errorClassName = "min-h-5 pt-1 text-xs leading-4 text-red-600";

  return (
    <main className="flex min-h-svh items-center justify-center bg-[#f5f6fa] px-4 py-6 text-slate-900 sm:px-8">
      <div className="w-full max-w-xl">
        <div className="flex justify-center">
          <Link href="/" className="flex w-fit items-center gap-2.5 rounded-lg text-sm font-semibold tracking-tight focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500">
            <span className="flex size-9 items-center justify-center rounded-xl bg-indigo-600 text-white">
              <Inbox aria-hidden="true" className="size-4.5" />
            </span>
            AI Ticket Triage
          </Link>
        </div>

        {isSuccess ? (
          <section aria-labelledby="ticket-success-heading" className="mt-6 rounded-3xl border border-slate-200/70 bg-white px-6 py-10 text-center shadow-sm shadow-slate-200/50 sm:px-10">
            <span className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
              <Check aria-hidden="true" className="size-7" />
            </span>
            <h1 ref={successRef} id="ticket-success-heading" tabIndex={-1} className="mt-6 text-2xl font-semibold tracking-tight outline-none">Your ticket has been submitted</h1>
            <p className="mx-auto mt-3 max-w-sm text-sm leading-6 text-slate-500">We’ve received your request. Our support team will review the details and follow up using the email address you provided.</p>
            <Link href="/" className="mt-8 inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 text-sm font-medium text-white transition-colors hover:bg-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2">
              <ArrowLeft aria-hidden="true" className="size-4" /> Back to home
            </Link>
          </section>
        ) : (
          <>
            <header className="mt-4 text-center">
              <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Submit a support ticket</h1>
              <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-slate-500">Tell us what’s happening and our support team will take a look.</p>
            </header>

            <div className="mt-5 rounded-3xl border border-slate-200/70 bg-white p-5 shadow-sm shadow-slate-200/50 sm:p-6">
              <p className="mb-4 text-xs text-slate-500">All fields are required.</p>
              <form onSubmit={handleSubmit} noValidate>
                <div className="grid gap-x-4 sm:grid-cols-2">
                  {CONTACT_FIELDS.map(field => (
                    <div key={field.name}>
                      <Label htmlFor={field.name} className={labelClassName}>{field.label}</Label>
                      <Input
                        id={field.name}
                        name={field.name}
                        type={field.type}
                        autoComplete={field.autoComplete}
                        autoCapitalize={field.type === "email" ? "none" : "words"}
                        spellCheck={field.type !== "email"}
                        placeholder={field.placeholder}
                        value={form[field.name]}
                        onChange={event => updateField(field.name, event.target.value)}
                        required
                        disabled={isSubmitting}
                        aria-invalid={Boolean(errors[field.name])}
                        aria-describedby={errors[field.name] ? `${field.name}-error` : undefined}
                        className={inputClassName}
                      />
                      <p id={`${field.name}-error`} className={errorClassName}>{errors[field.name]}</p>
                    </div>
                  ))}
                </div>

                {voiceAgentId && !isSubmitting && (
                  <VoiceIntake agentId={voiceAgentId} onDraft={receiveVoiceDraft} />
                )}

                {pendingVoiceDraft && (
                  <div className="mb-4 rounded-xl border border-indigo-100 bg-indigo-50/60 p-3 text-sm text-slate-700">
                    <p className="font-medium text-slate-900">{pendingVoiceDraft.subject}</p>
                    <p className="mt-1 whitespace-pre-wrap break-words">{pendingVoiceDraft.description}</p>
                    <Button
                      type="button"
                      variant="outline"
                      disabled={isSubmitting}
                      onClick={() => applyVoiceDraft(pendingVoiceDraft)}
                      className="mt-3"
                    >
                      Use voice draft
                    </Button>
                  </div>
                )}

                <div className="mt-2">
                  <Label htmlFor="subject" className={labelClassName}>Subject</Label>
                  <Input
                    id="subject"
                    name="subject"
                    placeholder="A short summary of the issue"
                    value={form.subject}
                    onChange={event => updateField("subject", event.target.value)}
                    required
                    disabled={isSubmitting}
                    aria-invalid={Boolean(errors.subject)}
                    aria-describedby={errors.subject ? "subject-error" : undefined}
                    className={inputClassName}
                  />
                  <p id="subject-error" className={errorClassName}>{errors.subject}</p>
                </div>

                <div className="mt-2">
                  <Label htmlFor="description" className={labelClassName}>Description</Label>
                  <Textarea
                    id="description"
                    name="description"
                    placeholder="What happened, and how can we help?"
                    value={form.description}
                    onChange={event => updateField("description", event.target.value)}
                    rows={6}
                    required
                    disabled={isSubmitting}
                    aria-invalid={Boolean(errors.description)}
                    aria-describedby={errors.description ? "description-error description-hint" : "description-hint"}
                    className="min-h-36 resize-y rounded-xl border-slate-200 bg-slate-50/70 px-4 py-3 text-slate-900 placeholder:text-slate-400 focus-visible:border-indigo-500 focus-visible:ring-indigo-500/15"
                  />
                  <p id="description-error" className={errorClassName}>{errors.description}</p>
                  <p id="description-hint" className="text-xs leading-5 text-slate-500">Include any error messages and what you’ve already tried.</p>
                </div>

                {submitError && (
                  <div ref={errorRef} role="alert" tabIndex={-1} className="mt-5 flex gap-2.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-sm leading-5 text-red-800 focus:outline-none focus:ring-2 focus:ring-red-200">
                    <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
                    <p>{submitError}</p>
                  </div>
                )}

                <Button type="submit" disabled={isSubmitting} className="mt-4 h-12 w-full gap-2 rounded-xl bg-indigo-600 text-sm font-medium text-white hover:bg-indigo-700 focus-visible:ring-indigo-500/30 disabled:opacity-75">
                  {isSubmitting ? <LoaderCircle aria-hidden="true" className="size-4 motion-safe:animate-spin" /> : null}
                  {isSubmitting ? "Submitting ticket…" : "Submit ticket"}
                  {!isSubmitting && <ArrowRight aria-hidden="true" className="size-4" />}
                </Button>
                <p role="status" aria-live="polite" className="sr-only">{isSubmitting ? "Submitting your support ticket. Please wait." : ""}</p>
              </form>
            </div>

          </>
        )}
      </div>
    </main>
  );
}
