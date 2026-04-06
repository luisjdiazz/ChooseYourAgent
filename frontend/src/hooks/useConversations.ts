"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Conversation } from "@/lib/types";

export function useConversations() {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchConversations = useCallback(async () => {
    try {
      const data = await api.getConversations();
      setConversations(data);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchConversations();
  }, [fetchConversations]);

  const createConversation = useCallback(async (model: string) => {
    const conv = await api.createConversation(model);
    setConversations((prev) => [conv, ...prev]);
    return conv;
  }, []);

  const deleteConversation = useCallback(async (id: string) => {
    await api.deleteConversation(id);
    setConversations((prev) => prev.filter((c) => c.id !== id));
  }, []);

  const renameConversation = useCallback(
    async (id: string, title: string) => {
      const updated = await api.updateConversation(id, { title });
      setConversations((prev) =>
        prev.map((c) => (c.id === id ? { ...c, title: updated.title } : c))
      );
    },
    []
  );

  return {
    conversations,
    loading,
    createConversation,
    deleteConversation,
    renameConversation,
    refresh: fetchConversations,
  };
}
