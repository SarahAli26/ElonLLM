# ElonLLM — Talk Like Elon 🚀

A fine-tuned Llama 3.2 3B model that answers in Elon Musk's voice, served through a FastAPI + `llama.cpp` backend and a Next.js chat UI.

> **Disclaimer:** this is an AI imitation for an educational project. It is not affiliated with Elon Musk, and it can confidently invent quotes he never said.

---

## What it is

- **Data:** 416 interviewer → Elon Musk Q&A pairs extracted from 36 public English interview transcripts.
- **Training:** LoRA fine-tune of `unsloth/Llama-3.2-3B-Instruct` (Unsloth + TRL `SFTTrainer`, loss on Elon's answers only).
- **Serving:** the merged model is exported to GGUF (`Q4_K_M`) and served with `llama-cpp-python` behind FastAPI.
- **UI:** Next.js 16 chat interface with token/temperature/seed controls and per-answer latency.

## Live links

| Piece | URL |
|---|---|
| Frontend (Vercel) | https://elon-llm-bo63.vercel.app |
| Model (Hugging Face) | https://huggingface.co/sarahali26/elon-llama-3b-gguf |
| Backend | GitHub Codespaces, port 8000 (see [Backend hosting](#backend-hosting)) |
| API docs | `<backend>/docs` (Swagger UI) |

The backend is a Codespace and is **ephemeral**. It only answers while the codespace is running and port 8000 is set to **Public**. The frontend's backend URL lives in [`ui/config.ts`](ui/config.ts).

## Architecture

```
Browser
  │  POST /chat  {question, max_new_tokens, temperature, seed}
  ▼
Next.js UI (Vercel, https://elon-llm-bo63.vercel.app)
  │  JSON over HTTPS + CORS
  ▼
FastAPI  (app/main.py, Codespaces port 8000)
  │  Llama-3.1 chat template, system prompt = Elon persona
  ▼
llama.cpp  →  elon-llama-3b.Q4_K_M.gguf  (downloaded from Hugging Face, cached)
```

## Repository layout

```
app/
  main.py          FastAPI app: /health, /chat, model loading, prompt builder
  config.py        HF repo id, GGUF filename, SYSTEM_PROMPT
data/
  elon_qa.json     416 cleaned Q&A pairs with train/val/test splits
ui/
  app/page.tsx     chat UI (single-turn)
  config.ts        API base URL
  lib/types/       shared TypeScript chat types
  package.json     Next.js 16 / React 19
notebook.ipynb     data pipeline, LoRA training, evaluation
requirements.txt   backend dependencies
.devcontainer/     Codespaces / devcontainer config
```

## Dataset

- **Source:** public English interview transcripts from `elonmuskinterviews.wordpress.com` (WordPress REST API).
- **Extraction:** speaker-turn parsing → interviewer question paired with Elon's reply; one standalone question per turn, short answers (<15 words), duplicates, leaked speakers and event chatter removed.
- **Size:** 3377 raw pairs → 476 cleaned → **416 kept** from **36 interviews** (max 70 pairs per interview).
- **Split by interview** (no interview appears in two splits): **train 337 / val 29 / test 50**.
- **Limitations:** spoken transcripts, so answers are truncated at sentence boundaries and some questions require context that was stripped. The data is used for educational purposes; see the disclaimer.

## Model and training

| Item | Value |
|---|---|
| Base model | `unsloth/Llama-3.2-3B-Instruct` (4-bit) |
| Method | LoRA, `r=16`, `alpha=16`, dropout 0, 7 projection modules |
| Trainable params | 24.3M (0.75%) |
| Training | 3 epochs, 117 steps, lr 2e-4, 8-bit AdamW, seq len 1024, seed 3407 |
| Loss | computed on Elon's answers only (`train_on_responses_only`) |
| Hardware | Tesla T4, ~3.5 min |
| Export | merged, converted to GGUF, quantized `Q4_K_M` (~1.9 GB) |
| Chat template | Unsloth `llama-3.1` (the API's `build_prompt()` matches it, including the knowledge-date header) |

Evaluation (notebook Section 3) compares base vs fine-tuned on the 50 held-out test questions with identical greedy decoding, using ROUGE-L, perplexity of real answers, style words per 100 words, and answer length.

## API

Base URL: the backend root (no trailing slash). Interactive docs at `/docs`.

### `GET /health`

```json
{
  "status": "ok",
  "model": "sarahali26/elon-llama-3b-gguf",
  "base_model": "unsloth/Llama-3.2-3B-Instruct",
  "quantization": "Q4_K_M"
}
```

### `POST /chat`

| Field | Type | Rules | Default |
|---|---|---|---|
| `question` | string | 1–2000 chars, not blank after trimming | required |
| `max_new_tokens` | int | 1–512 | 256 |
| `temperature` | float | 0.0–1.5 | 0.7 |
| `seed` | int? | optional; same seed → same answer | unset (random) |

```bash
curl -s -X POST "$BACKEND/chat" \
  -H "Content-Type: application/json" \
  -d '{"question":"What is the point of Starship?","max_new_tokens":64,"temperature":0.7}'
```

```json
{
  "answer": "It's a fully reusable spacecraft. It will be the cheapest access to orbit of any kind, by far.",
  "latency_ms": 15418
}
```

Errors: `422` for validation failures (Pydantic detail list), `500` for generation failures, `503` if the model is not loaded.

**Sessions are single-turn:** the UI shows the conversation, but each request sends only the newest question. There is no server-side chat history.

## Run locally

**Prerequisites:** Python 3.11, Node 22, ~3 GB free RAM/disk (model download is ~1.9 GB on first start).

### Backend

```bash
python -m venv .venv
# Windows: .\.venv\Scripts\Activate.ps1
# Linux/macOS: source .venv/bin/activate
pip install -r requirements.txt
python -m uvicorn app.main:app --host 0.0.0.0 --port 8000
```

The first start downloads the GGUF from Hugging Face, then logs `Model loaded successfully!`. Until that line appears, the port does not answer.

> **Linux / Codespaces:** `llama-cpp-python` 0.3.x ships no usable glibc wheel. The pinned `0.3.2` wheel available from the abetlen index is musl-linked and fails with `libc.musl-x86_64.so.1: cannot open shared object file`. Build it from source once:
>
> ```bash
> sudo apt-get update && sudo apt-get install -y --no-install-recommends cmake
> pip install --force-reinstall --no-cache-dir --no-deps --no-binary llama-cpp-python "llama-cpp-python==0.3.2"
> python -c "import llama_cpp, platform; print(llama_cpp.__version__, platform.libc_ver())"
> # expect: 0.3.2 ('glibc', ...)
> ```
>
> Do **not** re-run `pip install -r requirements.txt` inside that container afterwards — it reinstalls the musl wheel.

### Frontend

```bash
cd ui
npm ci
npm run dev
```

Open http://localhost:3000. The backend URL is set in `ui/config.ts`; change it to `http://127.0.0.1:8000` if you run the API locally.

### Codespaces

1. Create a codespace on `main` (2-core is enough).
2. If `postCreateCommand` fails or `import llama_cpp` raises the musl error, run the source-build commands above.
3. Start the API: `python -m uvicorn app.main:app --host 0.0.0.0 --port 8000`.
4. **Ports → 8000 → right-click → Port Visibility → Public.**
5. Keep the codespace awake: **GitHub → Settings → Codespaces → Default idle timeout → 240 minutes**. A stopped codespace makes the deployed UI fail with a 401/502 from the tunnel.

## Deployment

### Frontend (Vercel)

The Vercel project builds from the `ui/` directory:

| Setting | Value |
|---|---|
| Root Directory | `ui` |
| Framework Preset | Next.js |
| Node.js Version | 22.x |
| Install / Build | `npm install` / `npm run build` |
| Environment variables | none required |

`ui/config.ts` currently hardcodes the demo backend URL. If the backend host changes (for example, a recreated codespace gets a new hostname), update that file and redeploy. For a more flexible setup, reintroduce `NEXT_PUBLIC_API_BASE_URL` and set it in Vercel before building.

### Backend hosting

The Codespace backend is fine for a demo but not permanent:

- It stops after the idle timeout and the public port stops answering.
- Free tiers with 512 MB RAM **cannot** load a 3B model (needs ~2.5 GB).
- Recreating the codespace changes its hostname.

For a durable demo, host the same FastAPI app where it has ≥4 GB RAM (an HF Space or a small Docker host), and set `ui/config.ts` to that URL. CORS is currently `allow_origins=["*"]` (demo setting).

## Testing

```bash
BACKEND=http://127.0.0.1:8000

curl -s $BACKEND/health
curl -s $BACKEND/docs > /dev/null && echo docs-ok
curl -s -X POST $BACKEND/chat -H "Content-Type: application/json" \
  -d '{"question":"Why Mars?","max_new_tokens":32}'

# validation cases — all should be 422
curl -s -o /dev/null -w '%{http_code}\n' -X POST $BACKEND/chat -H "Content-Type: application/json" -d '{"question":""}'
curl -s -o /dev/null -w '%{http_code}\n' -X POST $BACKEND/chat -H "Content-Type: application/json" -d '{"question":"Hi","max_new_tokens":513}'
curl -s -o /dev/null -w '%{http_code}\n' -X POST $BACKEND/chat -H "Content-Type: application/json" -d '{"question":"Hi","temperature":1.6}'
```

Expected performance on a 2-core CPU: roughly **2 tokens/sec** (32 tokens ≈ 16 s, 64 ≈ 30 s). The UI defaults to 64 tokens for that reason.

## Troubleshooting

| Symptom | Cause / fix |
|---|---|
| `libc.musl-x86_64.so.1: cannot open shared object file` | musl wheel on glibc; build `llama-cpp-python` from source (see above) |
| `401` with `Server: Kestrel` and `tunnels-prod-rel` headers | GitHub tunnel: port is private or the codespace is stopped |
| `502` from the backend URL | the FastAPI process is not running |
| Vercel site still calls `localhost:8000` | stale deployment; redeploy after the latest commit |
| Vercel build: "No package.json found" | set Root Directory to `ui` |
| Vercel build: unsupported Node version | set Node.js Version to 22.x |
| `Module not found: ../types/chat` | old checkout; pull `main` (types now live in `ui/lib/types/chat.ts`) |
| Browser says "Failed to fetch" | backend not public / not running / wrong URL in `ui/config.ts` |

## Known limitations / roadmap

- **Concurrency:** `app/main.py` shares one `Llama` instance without a lock; simultaneous requests can crash or corrupt generation. Add a `threading.Lock`.
- **Context:** `n_ctx=2048` with up to 512 new tokens is tight; a long question plus a long answer can overflow. Raise `n_ctx` and clamp tokens.
- **UX:** no streaming, no request timeout/abort, no retries, no persisted history, single-turn only.
- **Backend lifecycle:** no `/health` `loaded` flag; the server is unreachable while the model downloads/loads.
- **Reproducibility:** the notebook saves the LoRA adapter but has no merge → GGUF → quantize cells; the HF model card is empty.
- **Quality:** no automated tests or CI; evaluation numbers are only in notebook outputs.

## Responsible use

This project imitates a real public figure. Outputs are generated text, not statements by Elon Musk, and may be inaccurate or invented. Do not present them as real quotes or use them to misrepresent him. The training data comes from public interview transcripts and is used here for a university AI course project.
