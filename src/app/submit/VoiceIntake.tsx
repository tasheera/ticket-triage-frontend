"use client";

import { useEffect, useRef, useState } from "react";
import {
  ConversationProvider,
  useConversationClientTool,
  useConversationControls,
  useConversationMode,
  useConversationStatus,
} from "@elevenlabs/react";
import { Mic, PhoneOff } from "lucide-react";
import { Button } from "@/components/ui/button";

export type VoiceDraft = { subject: string; description: string };

type VoiceIntakeProps = {
  onDraft: (draft: VoiceDraft) => boolean;
};

const microphoneError = "Microphone access is unavailable. You can type your issue below.";
const agentLimitError = "The voice assistant has reached its daily call limit. You can type your issue below.";

function VoiceIntakeControls({ onDraft }: VoiceIntakeProps) {
  const { startSession, endSession } = useConversationControls();
  const { status } = useConversationStatus();
  const { isSpeaking } = useConversationMode();
  const [startError, setStartError] = useState("");
  const [isPreparing, setIsPreparing] = useState(false);
  const pendingSession = useRef<AbortController | null>(null);
  const isConnected = status === "connected";
  const isConnecting = status === "connecting";

  useEffect(() => () => pendingSession.current?.abort(), []);

  useConversationClientTool("fill_ticket_draft", (parameters) => {
    const subject = typeof parameters?.subject === "string" ? parameters.subject.trim() : "";
    const description = typeof parameters?.description === "string" ? parameters.description.trim() : "";

    // Match the ticket API's limits before offering the generated draft.
    if (!subject || subject.length > 200 || !description || description.length > 5000) {
      return JSON.stringify({ ok: false, message: "Send a short subject and a description of the issue." });
    }

    const ok = onDraft({ subject, description });
    return JSON.stringify({ ok });
  });

  async function startVoice() {
    if (pendingSession.current) return;
    if (!navigator.mediaDevices?.getUserMedia) {
      setStartError(microphoneError);
      return;
    }

    const request = new AbortController();
    pendingSession.current = request;
    setStartError("");
    setIsPreparing(true);
    try {
      const microphone = await navigator.mediaDevices.getUserMedia({ audio: true }).catch((error: unknown) => {
        if (!request.signal.aborted) {
          const blocked = error instanceof DOMException && error.name === "NotAllowedError";
          setStartError(blocked ? "Allow microphone access in your browser, or type your issue below." : microphoneError);
        }
        return null;
      });
      microphone?.getTracks().forEach(track => track.stop());
      if (!microphone || request.signal.aborted) return;

      const response = await fetch("/api/voice/session", { method: "POST", signal: request.signal });
      if (request.signal.aborted) return;
      if (response.status === 429) {
        setStartError("This connection has reached its daily voice limit. You can try again after midnight Sri Lanka time or type your issue below.");
        return;
      }
      if (!response.ok) throw new Error("Voice session unavailable");
      const { signedUrl } = await response.json();
      if (typeof signedUrl !== "string") throw new Error("Voice session URL missing");
      if (!request.signal.aborted) {
        startSession({
          signedUrl,
          connectionType: "websocket",
          onError: (message) => {
            if (/\bdaily (?:call )?limit\b/i.test(message)) setStartError(agentLimitError);
          },
        });
      }
    } catch {
      if (!request.signal.aborted) setStartError("Voice is unavailable right now. You can type your issue below.");
    } finally {
      pendingSession.current = null;
      if (!request.signal.aborted) setIsPreparing(false);
    }
  }

  let message = "Describe the issue and answer any follow-up. Then review the draft here.";
  if (startError) {
    message = startError;
  } else if (isPreparing || isConnecting) {
    message = "Connecting…";
  } else if (status === "error") {
    message = "Couldn’t connect to voice. Check microphone access or type your issue below.";
  } else if (isConnected) {
    message = isSpeaking ? "Assistant is speaking…" : "Listening…";
  }

  return (
    <div className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-indigo-100 bg-indigo-50/60 p-3">
      <Button
        type="button"
        variant="outline"
        disabled={isPreparing || isConnecting}
        onClick={isConnected ? endSession : startVoice}
        className="border-indigo-200 bg-white text-indigo-700 hover:bg-indigo-50 hover:text-indigo-800"
      >
        {isConnected ? <PhoneOff aria-hidden="true" /> : <Mic aria-hidden="true" />}
        {isConnected ? "End voice call" : "Describe by voice"}
      </Button>
      <p role="status" className="text-xs leading-5 text-slate-600">{message}</p>
    </div>
  );
}

export default function VoiceIntake(props: VoiceIntakeProps) {
  return (
    <ConversationProvider>
      <VoiceIntakeControls {...props} />
    </ConversationProvider>
  );
}
