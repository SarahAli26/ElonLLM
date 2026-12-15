"use client";

// HOW TO RUN:
// 1) Start the API in Codespaces: uvicorn app.main:app --host 0.0.0.0 --port 8000
//    and make port 8000 Public (Ports tab, right-click, Port Visibility, Public).
// 2) Set API_BASE_URL in ui/config.ts to your public port 8000 URL.
// 3) cd ui && npm install && npm run dev

import { useState, useRef, useEffect } from "react";
import { API_BASE_URL } from "../config";
import { ChatMessage, ChatRequest, ChatResponse } from "../lib/types/chat";

export default function Home() {
  // 1. STATE VARIABLES (React updates the screen whenever these change)
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [question, setQuestion] = useState("");
  const [maxNewTokens, setMaxNewTokens] = useState(64); // Rule: 1 to 512 (64 keeps CPU answers under ~30s)
  const [temperature, setTemperature] = useState(0.7);    // Rule: 0 to 1.5, default 0.7
  const [seed, setSeed] = useState<string>("");           // Optional integer

  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Reference to an invisible div at the bottom of the chat for auto-scrolling
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  // Runs automatically whenever `messages` or `isLoading` changes
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isLoading]);

  // 2. FUNCTION THAT SENDS ONLY THE LATEST QUESTION TO FASTAPI
  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault(); // Stops the browser from reloading the page
    if (isLoading) return; // Block double sends while a request is running

    const trimmedQuestion = question.trim();
    if (!trimmedQuestion) {
      setError("Please enter a question before sending.");
      return;
    }

    // Add the user's question to the visible chat window
    const userMessage: ChatMessage = {
      id: Date.now(),
      sender: "user",
      text: trimmedQuestion,
    };
    setMessages((prev) => [...prev, userMessage]);
    setQuestion("");
    setError(null);
    setIsLoading(true);

    // Build the exact JSON body expected by FastAPI POST /chat (no chat history!)
    const payload: ChatRequest = {
      question: trimmedQuestion,
      max_new_tokens: Number(maxNewTokens),
      temperature: Number(temperature),
    };

    if (seed.trim() !== "") {
      payload.seed = Number(seed);
    }

    try {
      const response = await fetch(`${API_BASE_URL}/chat`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });

      // Handle HTTP errors (like 422 Validation Error or 500 Server Error)
      if (!response.ok) {
        const errorData = await response.json().catch(() => null);
        const detail = Array.isArray(errorData?.detail)
          ? errorData.detail[0]?.msg
          : errorData?.detail;
        setError(
          `The API returned an error (HTTP ${response.status}): ${detail ?? "unknown error"}`
        );
        return;
      }

      // Parse the JSON response: { "answer": "...", "latency_ms": 4200 }
      const data: ChatResponse = await response.json();

      // Add Elon's answer + latency_ms to the visible chat window
      const elonMessage: ChatMessage = {
        id: Date.now() + 1,
        sender: "elon",
        text: data.answer,
        latencyMs: data.latency_ms,
      };
      setMessages((prev) => [...prev, elonMessage]);
    } catch {
      setError(
        `Cannot reach the API at ${API_BASE_URL}. Make sure the service is running and Codespaces port 8000 is Public.`
      );
    } finally {
      setIsLoading(false);
    }
  };

  // 3. USER INTERFACE (JSX + Tailwind CSS classes)
  return (
    <div className="flex flex-col h-screen bg-zinc-950 text-zinc-100">
      {/* Top Header & Parameter Controls */}
      <header className="border-b border-zinc-800 bg-zinc-900/90 px-4 py-3">
        <div className="max-w-3xl mx-auto flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          <div>
            <h1 className="text-lg font-bold text-white flex items-center gap-2">
              Talk Like Elon 🚀
              <span className="text-[11px] font-normal bg-zinc-800 text-zinc-400 px-2 py-0.5 rounded-full">
                Single-Turn API
              </span>
            </h1>
            <p className="text-xs text-zinc-400">
              AI-generated imitation, not the real Elon Musk. It can invent things he never said.
            </p>
          </div>

          {/* Controls: max_new_tokens, temperature, seed, and Clear button */}
          <div className="flex flex-wrap items-center gap-4 text-xs">
            {/* Max New Tokens (1 - 512) */}
            <div className="flex flex-col w-28">
              <div className="flex justify-between text-zinc-400">
                <label htmlFor="tokens">Tokens</label>
                <span className="font-mono text-zinc-200">{maxNewTokens}</span>
              </div>
              <input
                id="tokens"
                type="range"
                min={1}
                max={512}
                value={maxNewTokens}
                onChange={(e) => setMaxNewTokens(Number(e.target.value))}
                className="accent-blue-500 cursor-pointer"
              />
            </div>

            {/* Temperature (0.0 - 1.5) */}
            <div className="flex flex-col w-28">
              <div className="flex justify-between text-zinc-400">
                <label htmlFor="temp">Temp</label>
                <span className="font-mono text-zinc-200">{temperature}</span>
              </div>
              <input
                id="temp"
                type="range"
                min={0}
                max={1.5}
                step={0.1}
                value={temperature}
                onChange={(e) => setTemperature(Number(e.target.value))}
                className="accent-blue-500 cursor-pointer"
              />
            </div>

            {/* Optional Seed */}
            <div className="flex flex-col w-20">
              <label htmlFor="seed" className="text-zinc-400">
                Seed (opt)
              </label>
              <input
                id="seed"
                type="number"
                placeholder="42"
                value={seed}
                onChange={(e) => setSeed(e.target.value)}
                className="rounded bg-zinc-950 border border-zinc-700 px-2 py-0.5 text-zinc-200 font-mono focus:border-blue-500 focus:outline-none"
              />
            </div>

            {/* Clear Chat Screen Button */}
            {messages.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setMessages([]);
                  setError(null);
                }}
                className="rounded-lg border border-zinc-700 hover:bg-zinc-800 px-2.5 py-1.5 text-zinc-300 transition cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Scrollable Chat Messages Window */}
      <main className="flex-1 overflow-y-auto px-4 py-6">
        <div className="max-w-3xl mx-auto space-y-4">
          {/* Empty State Helper */}
          {messages.length === 0 && (
            <div className="text-center py-20 space-y-2">
              <p className="text-zinc-300 text-sm font-medium">
                Ask Elon about Mars, Starship, AI, Tesla, or first principles.
              </p>
              <p className="text-zinc-500 text-xs">
                Your conversation stays visible on screen, while each request sends only the newest question.
              </p>
            </div>
          )}

          {/* Render Each Chat Bubble */}
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex ${
                msg.sender === "user" ? "justify-end" : "justify-start"
              }`}
            >
              <div
                className={`max-w-[80%] rounded-2xl px-4 py-3 text-sm leading-relaxed shadow ${
                  msg.sender === "user"
                    ? "bg-blue-600 text-white rounded-br-sm"
                    : "bg-zinc-900 border border-zinc-800 text-zinc-100 rounded-bl-sm"
                }`}
              >
                {msg.sender === "elon" && (
                  <div className="flex items-center justify-between gap-4 border-b border-zinc-800 pb-1.5 mb-2 text-xs">
                    <span className="font-semibold text-blue-400">Elon Musk</span>
                    {msg.latencyMs !== undefined && (
                      <span className="font-mono text-zinc-300 bg-zinc-800 px-2 py-0.5 rounded">
                        Latency: {msg.latencyMs} ms
                      </span>
                    )}
                  </div>
                )}
                <p className="whitespace-pre-wrap">{msg.text}</p>
              </div>
            </div>
          ))}

          {/* Loading Bubble */}
          {isLoading && (
            <div className="flex justify-start">
              <div className="bg-zinc-900 border border-zinc-800 rounded-2xl rounded-bl-sm px-4 py-3 text-sm text-zinc-400 animate-pulse">
                Elon is thinking...
              </div>
            </div>
          )}

          {/* Clear Error Message Banner */}
          {error && (
            <div className="rounded-xl border border-red-800 bg-red-950/70 p-3 text-xs text-red-200">
              <strong>Error: </strong>
              {error}
            </div>
          )}

          <div ref={chatEndRef} />
        </div>
      </main>

      {/* Bottom Question Input Bar */}
      <footer className="border-t border-zinc-800 bg-zinc-900/90 p-4">
        <form
          onSubmit={handleSendMessage}
          className="max-w-3xl mx-auto flex items-end gap-2"
        >
          <div className="flex-1 relative">
            <textarea
              rows={1}
              maxLength={2000}
              placeholder="Ask Elon a question..."
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  handleSendMessage(e);
                }
              }}
              className="w-full resize-none rounded-xl bg-zinc-950 border border-zinc-700 px-4 py-3 pr-16 text-sm text-white placeholder-zinc-500 focus:border-blue-500 focus:outline-none"
            />
            <span className="absolute right-3 bottom-3 text-[11px] text-zinc-500">
              {question.length}/2000
            </span>
          </div>

          <button
            type="submit"
            disabled={isLoading || !question.trim()}
            className="rounded-xl bg-blue-600 hover:bg-blue-500 disabled:bg-zinc-800 disabled:text-zinc-500 px-5 py-3 text-sm font-semibold text-white transition cursor-pointer"
          >
            Send
          </button>
        </form>
      </footer>
    </div>
  );
}
