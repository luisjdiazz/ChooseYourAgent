export interface User {
  id: string;
  email: string;
  name: string;
  has_api_key: boolean;
}

export interface TokenResponse {
  access_token: string;
  refresh_token: string;
  token_type: string;
}

export interface Conversation {
  id: string;
  title: string;
  model: string;
  created_at: string;
  updated_at: string;
  message_count: number;
}

export interface Message {
  id: string;
  role: "system" | "user" | "assistant";
  content: string;
  model: string | null;
  tokens_used: number | null;
  created_at: string;
}

export interface ConversationDetail extends Conversation {
  system_prompt: string | null;
  messages: Message[];
}

export interface ModelInfo {
  id: string;
  name: string;
  provider: string;
  type?: "image";
  cost?: string;
  status?: "stable" | "intermittent";
}
