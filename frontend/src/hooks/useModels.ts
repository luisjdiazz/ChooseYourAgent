"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { ModelInfo } from "@/lib/types";

export function useModels() {
  const [models, setModels] = useState<ModelInfo[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchModels = useCallback(async () => {
    try {
      const data = await api.getModels();
      setModels(data);
    } catch {
      // fallback empty
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchModels();
  }, [fetchModels]);

  const modelsByProvider = models.reduce<Record<string, ModelInfo[]>>(
    (acc, m) => {
      if (!acc[m.provider]) acc[m.provider] = [];
      acc[m.provider].push(m);
      return acc;
    },
    {}
  );

  return { models, modelsByProvider, loading };
}
