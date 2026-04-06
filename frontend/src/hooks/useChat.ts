"use client";

import { useCallback, useRef, useState } from "react";
import { api } from "@/lib/api";
import { ConversationDetail, Message } from "@/lib/types";

export function useChat(conversationId: string | null) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [streamingContent, setStreamingContent] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [conversationTitle, setConversationTitle] = useState("New Chat");
  const abortRef = useRef<AbortController | null>(null);

  const loadConversation = useCallback(async (id: string) => {
    try {
      const data: ConversationDetail = await api.getConversation(id);
      setMessages(data.messages);
      setConversationTitle(data.title);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load");
    }
  }, []);

  const sendMessage = useCallback(
    async (text: string, model?: string) => {
      if (!conversationId || isStreaming) return;

      setError(null);
      setIsStreaming(true);
      setStreamingContent("");

      // Optimistically add user message
      const userMsg: Message = {
        id: `temp-${Date.now()}`,
        role: "user",
        content: text,
        model: null,
        tokens_used: null,
        created_at: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, userMsg]);

      // Handle image generation
      if (model === "gpt-image") {
        try {
          setStreamingContent("Generating image...");
          const result = await api.generateImage(text);
          if (result.error) {
            setError(result.detail || "Image generation failed");
            setIsStreaming(false);
            setStreamingContent("");
            return;
          }
          const taskId = result.taskId;
          if (!taskId) {
            setError("No task ID returned");
            setIsStreaming(false);
            setStreamingContent("");
            return;
          }
          // Poll for result (successFlag: 0=generating, 1=success, 2=failed)
          let imageUrl: string | null = null;
          for (let i = 0; i < 40; i++) {
            await new Promise((r) => setTimeout(r, 5000));
            const status = await api.getImageStatus(taskId);
            const taskData = (status as Record<string, unknown>).data as Record<string, unknown> | undefined;
            if (!taskData) continue;
            const flag = taskData.successFlag as number;
            const progress = taskData.progress as string | undefined;
            if (flag === 1) {
              const response = taskData.response as Record<string, unknown> | undefined;
              const urls = (response?.resultUrls || response?.result_urls) as string[] | undefined;
              imageUrl = urls?.[0] || null;
              break;
            }
            if (flag === 2) {
              setError((taskData.errorMessage as string) || "Image generation failed");
              setIsStreaming(false);
              setStreamingContent("");
              return;
            }
            const pct = progress ? `${Math.round(parseFloat(progress) * 100)}%` : "";
            setStreamingContent(`Generating image... ${pct} (${(i + 1) * 5}s)`);
          }
          const content = imageUrl
            ? `![Generated Image](${imageUrl})`
            : "Image generation timed out";
          const assistantMsg: Message = {
            id: `img-${Date.now()}`,
            role: "assistant",
            content,
            model: "gpt-image",
            tokens_used: null,
            created_at: new Date().toISOString(),
          };
          setMessages((prev) => [...prev, assistantMsg]);
          setStreamingContent("");
          setIsStreaming(false);
          return;
        } catch (err) {
          setError(err instanceof Error ? err.message : "Image generation error");
          setIsStreaming(false);
          setStreamingContent("");
          return;
        }
      }

      try {
        const controller = new AbortController();
        abortRef.current = controller;

        const response = await api.sendMessageStream(
          conversationId,
          text,
          model,
          controller.signal
        );

        if (!response.body) {
          throw new Error("No response body");
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        let fullContent = "";

        const CHUNK_TIMEOUT_MS = 60_000; // 60s max wait between chunks
        while (true) {
          const timeoutId = setTimeout(() => controller.abort(), CHUNK_TIMEOUT_MS);
          const { done, value } = await reader.read();
          clearTimeout(timeoutId);
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() || "";

          for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed || !trimmed.startsWith("data: ")) continue;

            try {
              const data = JSON.parse(trimmed.slice(6));

              if (data.error) {
                setError(data.detail || "API error");
                setIsStreaming(false);
                setStreamingContent("");
                return;
              }

              if (data.token) {
                fullContent += data.token;
                setStreamingContent(fullContent);
              }

              if (data.done) {
                const assistantMsg: Message = {
                  id: data.message_id || `msg-${Date.now()}`,
                  role: "assistant",
                  content: fullContent,
                  model: model || null,
                  tokens_used: data.tokens_used ?? null,
                  created_at: new Date().toISOString(),
                };
                setMessages((prev) => [...prev, assistantMsg]);
                setStreamingContent("");
              }
            } catch {
              // skip invalid JSON
            }
          }
        }
      } catch (err) {
        if (err instanceof Error && err.name !== "AbortError") {
          setError(err.message);
        }
      } finally {
        abortRef.current = null;
        setIsStreaming(false);
        setStreamingContent("");
      }
    },
    [conversationId, isStreaming]
  );

  const stopGeneration = useCallback(() => {
    abortRef.current?.abort();
    setIsStreaming(false);
    setStreamingContent("");
  }, []);

  return {
    messages,
    streamingContent,
    isStreaming,
    error,
    conversationTitle,
    loadConversation,
    sendMessage,
    stopGeneration,
  };
}
