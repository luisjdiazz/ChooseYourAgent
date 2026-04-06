"use client";

import { useEffect, useRef, useState } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { useChat } from "@/hooks/useChat";
import { ChatArea } from "@/components/chat/ChatArea";
import { MessageInput } from "@/components/chat/MessageInput";
import { ModelSelector } from "@/components/chat/ModelSelector";

export default function ConversationPage() {
  const params = useParams();
  const searchParams = useSearchParams();
  const id = params.id as string;
  const {
    messages,
    streamingContent,
    isStreaming,
    error,
    loadConversation,
    sendMessage,
    stopGeneration,
  } = useChat(id);

  const [model, setModel] = useState(() => {
    if (typeof window !== "undefined") {
      return localStorage.getItem("cya_last_model") || "gpt-4o";
    }
    return "gpt-4o";
  });

  const initialMsgSent = useRef(false);

  useEffect(() => {
    loadConversation(id);
  }, [id, loadConversation]);

  // Handle initial message from new chat page
  useEffect(() => {
    const msg = searchParams.get("msg");
    if (msg && !initialMsgSent.current && messages.length === 0) {
      initialMsgSent.current = true;
      // Small delay to ensure conversation is loaded
      const timer = setTimeout(() => {
        sendMessage(msg, model);
        // Clean the URL
        window.history.replaceState({}, "", `/chat/${id}`);
      }, 300);
      return () => clearTimeout(timer);
    }
  }, [searchParams, messages.length, id, model, sendMessage]);

  function handleSend(text: string) {
    sendMessage(text, model);
  }

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      <ChatArea
        messages={messages}
        streamingContent={streamingContent}
        isStreaming={isStreaming}
        currentModel={model}
      />

      {error && (
        <div className="mx-4 mb-2 rounded-lg bg-red-500/10 px-4 py-2 text-sm text-red-400">
          {error}
        </div>
      )}

      <div className="border-t border-border px-4 py-3">
        <div className="mx-auto max-w-3xl">
          <div className="mb-2 flex items-center gap-2">
            <ModelSelector value={model} onChange={setModel} compact />
          </div>
          <MessageInput
            onSend={handleSend}
            disabled={isStreaming}
            isStreaming={isStreaming}
            onStop={stopGeneration}
          />
        </div>
      </div>
    </div>
  );
}
