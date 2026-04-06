import {
  Conversation,
  ConversationDetail,
  ModelInfo,
  TokenResponse,
  User,
} from "./types";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "/api";

class ApiClient {
  private accessToken: string | null = null;
  private refreshToken: string | null = null;

  constructor() {
    if (typeof window !== "undefined") {
      this.accessToken = localStorage.getItem("access_token");
      this.refreshToken = localStorage.getItem("refresh_token");
    }
  }

  isLoggedIn(): boolean {
    return !!this.accessToken;
  }

  private setTokens(access: string, refresh: string) {
    this.accessToken = access;
    this.refreshToken = refresh;
    localStorage.setItem("access_token", access);
    localStorage.setItem("refresh_token", refresh);
  }

  logout() {
    this.accessToken = null;
    this.refreshToken = null;
    localStorage.removeItem("access_token");
    localStorage.removeItem("refresh_token");
  }

  private async fetch<T>(
    path: string,
    options: RequestInit = {},
    timeoutMs = 15000
  ): Promise<T> {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      ...(options.headers as Record<string, string>),
    };
    if (this.accessToken) {
      headers["Authorization"] = `Bearer ${this.accessToken}`;
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);

    let res: Response;
    try {
      res = await fetch(`${API_URL}${path}`, {
        ...options,
        headers,
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timeout);
    }

    if (res.status === 401 && this.refreshToken) {
      const refreshed = await this.tryRefresh();
      if (refreshed) {
        headers["Authorization"] = `Bearer ${this.accessToken}`;
        res = await fetch(`${API_URL}${path}`, { ...options, headers });
      } else {
        this.logout();
        if (typeof window !== "undefined") {
          window.location.href = "/login";
        }
        throw new Error("Session expired");
      }
    }

    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new Error(body.detail || `API error: ${res.status}`);
    }

    if (res.status === 204) return undefined as T;
    return res.json();
  }

  private async tryRefresh(): Promise<boolean> {
    try {
      const res = await fetch(`${API_URL}/auth/refresh`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refresh_token: this.refreshToken }),
      });
      if (!res.ok) return false;
      const data: TokenResponse = await res.json();
      this.setTokens(data.access_token, data.refresh_token);
      return true;
    } catch {
      return false;
    }
  }

  // Auth
  async register(email: string, password: string, name: string): Promise<TokenResponse> {
    const data = await this.fetch<TokenResponse>("/auth/register", {
      method: "POST",
      body: JSON.stringify({ email, password, name }),
    });
    this.setTokens(data.access_token, data.refresh_token);
    return data;
  }

  async login(email: string, password: string): Promise<TokenResponse> {
    const data = await this.fetch<TokenResponse>("/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
    this.setTokens(data.access_token, data.refresh_token);
    return data;
  }

  async getMe(): Promise<User> {
    return this.fetch<User>("/auth/me");
  }

  // User
  async updateProfile(data: { name?: string; kie_api_key?: string }): Promise<User> {
    return this.fetch<User>("/users/me", {
      method: "PATCH",
      body: JSON.stringify(data),
    });
  }

  // Conversations
  async getConversations(limit = 50, offset = 0): Promise<Conversation[]> {
    return this.fetch<Conversation[]>(
      `/conversations?limit=${limit}&offset=${offset}`
    );
  }

  async createConversation(model: string, systemPrompt?: string): Promise<Conversation> {
    return this.fetch<Conversation>("/conversations", {
      method: "POST",
      body: JSON.stringify({ model, system_prompt: systemPrompt }),
    });
  }

  async getConversation(id: string): Promise<ConversationDetail> {
    return this.fetch<ConversationDetail>(`/conversations/${id}`);
  }

  async updateConversation(
    id: string,
    data: { title?: string; model?: string }
  ): Promise<Conversation> {
    return this.fetch<Conversation>(`/conversations/${id}`, {
      method: "PATCH",
      body: JSON.stringify(data),
    });
  }

  async deleteConversation(id: string): Promise<void> {
    await this.fetch<void>(`/conversations/${id}`, { method: "DELETE" });
  }

  // Models
  async getModels(): Promise<ModelInfo[]> {
    const data = await this.fetch<{ models: ModelInfo[] }>("/models");
    return data.models;
  }

  // Chat (streaming — returns raw Response)
  async sendMessageStream(
    conversationId: string,
    message: string,
    model?: string,
    signal?: AbortSignal
  ): Promise<Response> {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    if (this.accessToken) {
      headers["Authorization"] = `Bearer ${this.accessToken}`;
    }

    const res = await fetch(
      `${API_URL}/conversations/${conversationId}/messages`,
      {
        method: "POST",
        headers,
        body: JSON.stringify({ message, model }),
        signal,
      }
    );

    if (res.status === 401 && this.refreshToken) {
      const refreshed = await this.tryRefresh();
      if (refreshed) {
        headers["Authorization"] = `Bearer ${this.accessToken}`;
        return fetch(
          `${API_URL}/conversations/${conversationId}/messages`,
          {
            method: "POST",
            headers,
            body: JSON.stringify({ message, model }),
            signal,
          }
        );
      }
      this.logout();
      throw new Error("Session expired");
    }

    return res;
  }

  // Image generation
  async generateImage(prompt: string, size = "1:1"): Promise<{ taskId?: string; error?: boolean; detail?: string }> {
    return this.fetch("/images/generate", {
      method: "POST",
      body: JSON.stringify({ prompt, size }),
    });
  }

  async getImageStatus(taskId: string): Promise<Record<string, unknown>> {
    return this.fetch(`/images/${taskId}`);
  }
}

export const api = new ApiClient();
