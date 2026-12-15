# Talk Like Elon — web UI

Next.js 16 chat frontend for the ElonLLM backend. Full project docs, API reference and deployment steps are in the [root README](../README.md).

## Run

```bash
npm ci
npm run dev
```

Open http://localhost:3000.

The backend URL is defined in [`config.ts`](config.ts). It currently points at the demo Codespaces backend; change it to `http://127.0.0.1:8000` for a local API.

## Deploy (Vercel)

- Root Directory: `ui`
- Framework: Next.js
- Node.js: 22.x
- No environment variables required (the API URL is in `config.ts`)

Live: https://elon-llm-bo63.vercel.app

## Notes

- Each request sends only the newest question (single-turn by design).
- The backend must be running with port 8000 **Public**; otherwise the UI reports that it cannot reach the API.
- Defaults: 64 tokens, temperature 0.7. On a 2-core CPU that is roughly 30 seconds per answer.
