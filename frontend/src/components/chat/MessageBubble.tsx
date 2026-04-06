"use client";

import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Message } from "@/lib/types";

interface Props {
  message: Message;
}

export function MessageBubble({ message }: Props) {
  const isUser = message.role === "user";

  return (
    <div
      className={`animate-fade-in flex ${isUser ? "justify-end" : "justify-start"}`}
    >
      <div
        className={`max-w-[85%] rounded-2xl px-4 py-3 md:max-w-[70%] ${
          isUser
            ? "bg-user-msg text-white"
            : "bg-card-bg text-gray-100"
        }`}
      >
        {!isUser && message.model && (
          <div className="mb-1.5 flex items-center gap-2">
            <span className="rounded-md bg-accent/20 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider text-accent">
              {message.model}
            </span>
          </div>
        )}

        {isUser ? (
          <p className="whitespace-pre-wrap text-sm leading-relaxed">
            {message.content}
          </p>
        ) : (
          <div className="prose prose-invert prose-sm max-w-none">
            <ReactMarkdown remarkPlugins={[remarkGfm]}>
              {message.content}
            </ReactMarkdown>
          </div>
        )}

        {!isUser && message.tokens_used && (
          <div className="mt-2 text-[10px] text-muted">
            {message.tokens_used.toLocaleString()} tokens
          </div>
        )}
      </div>
    </div>
  );
}
