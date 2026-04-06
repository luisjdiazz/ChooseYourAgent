"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth";
import { api } from "@/lib/api";
import { ModelSelector } from "@/components/chat/ModelSelector";

export default function NewChatPage() {
  const { user } = useAuth();
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [model, setModel] = useState(() => {
    if (typeof window !== "undefined") {
      return localStorage.getItem("cya_last_model") || "gemini-2.5-flash";
    }
    return "gemini-2.5-flash";
  });
  const [sending, setSending] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const text = message.trim();
    if (!text || sending) return;

    setSending(true);
    try {
      const conv = await api.createConversation(model);
      router.push(`/chat/${conv.id}?msg=${encodeURIComponent(text)}`);
    } catch {
      setSending(false);
    }
  }

  return (
    <div className="flex flex-1 flex-col items-center justify-center px-4">
      <div className="w-full max-w-2xl">
        <div className="mb-8 text-center">
          <h2 className="mb-2 text-2xl font-bold text-white">
            What can I help you with?
          </h2>
          <p className="text-sm text-muted">
            Choose a model and start chatting
          </p>
        </div>

        {user && !user.has_api_key && (
          <div className="mb-6 rounded-xl border border-yellow-500/30 bg-yellow-500/10 px-4 py-3 text-center text-sm text-yellow-300">
            You need to configure your KIE.AI API key first.{" "}
            <button
              onClick={() => router.push("/settings")}
              className="font-medium underline hover:text-yellow-200"
            >
              Go to Settings
            </button>
          </div>
        )}

        <div className="mb-4 flex justify-center">
          <ModelSelector value={model} onChange={setModel} />
        </div>

        <form onSubmit={handleSubmit}>
          <div className="relative">
            <textarea
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  handleSubmit(e);
                }
              }}
              placeholder="Type your message..."
              rows={3}
              className="w-full resize-none rounded-xl border border-border bg-card-bg px-4 py-3 pr-14 text-sm text-white placeholder-muted/50 focus:border-accent focus:outline-none"
            />
            <button
              type="submit"
              disabled={!message.trim() || sending}
              className="absolute bottom-3 right-3 flex h-9 w-9 items-center justify-center rounded-lg bg-accent text-white transition-colors hover:bg-accent-hover disabled:opacity-30"
            >
              <svg
                className="h-4 w-4"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M5 12h14M12 5l7 7-7 7"
                />
              </svg>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
