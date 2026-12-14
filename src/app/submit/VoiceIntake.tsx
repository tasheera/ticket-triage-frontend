"use client";

import { useState } from "react";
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
  agentId: string;
  onDraft: (draft: VoiceDraft) => boolean;
};

function VoiceIntakeControls({ agentId, onDraft }: VoiceIntakeProps) {
  const { startSession, endSession } = useConversationControls();
  const { status } = useConversationStatus();
  const { isSpeaking } = useConversationMode();
  const [microphoneUnavailable, setMicrophoneUnavailable] = useState(false);
  const isConnected = status === "connected";
  const isConnecting = status === "connecting";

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

  function startVoice() {
    if (!navigator.mediaDevices?.getUserMedia) {
      setMicrophoneUnavailable(true);
      return;
    }

    setMicrophoneUnavailable(false);
    startSession({ agentId, connectionType: "websocket" });
  }

  let message = "Talk through the issue, then review the draft here.";
  if (microphoneUnavailable) {
    message = "Microphone access is unavailable. You can type your issue below.";
  } else if (status === "error") {
    message = "Couldn’t connect to voice. Check microphone access or type your issue below.";
  } else if (isConnecting) {
    message = "Connecting…";
  } else if (isConnected) {
    message = isSpeaking ? "Assistant is speaking…" : "Listening…";
  }

  return (
    <div className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-indigo-100 bg-indigo-50/60 p-3">
      <Button
        type="button"
        variant="outline"
        disabled={isConnecting}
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
