
export interface ChatMessage {
  id: number;
  sender: "user" | "elon";
  text: string;
  latencyMs?: number;
}

export interface ChatRequest {
  question: string;
  max_new_tokens?: number;
  temperature?: number;
  seed?: number;
}

export interface ChatResponse {
  answer: string;
  latency_ms: number;
}
