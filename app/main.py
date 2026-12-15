import time
from contextlib import asynccontextmanager
from typing import Optional

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field, field_validator
from huggingface_hub import hf_hub_download
from llama_cpp import Llama

from app.config import HF_REPO_ID, GGUF_FILENAME, SYSTEM_PROMPT


# The model is loaded once when the API starts.
llm = None


@asynccontextmanager
async def lifespan(app: FastAPI):
    global llm

    print("Downloading model from Hugging Face...")
    model_path = hf_hub_download(repo_id=HF_REPO_ID, filename=GGUF_FILENAME)

    print("Loading model...")
    llm = Llama(model_path=model_path, n_ctx=2048, verbose=False)

    print("Model loaded successfully!")
    yield
    llm = None


app = FastAPI(
    title="Talk Like Elon API",
    description="Chat with a fine-tuned Elon Musk-style language model.",
    lifespan=lifespan,
)

# Allow the frontend to communicate with this API.
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


class ChatRequest(BaseModel):
    question: str = Field(..., min_length=1, max_length=2000)
    max_new_tokens: int = Field(default=256, ge=1, le=512)
    temperature: float = Field(default=0.7, ge=0.0, le=1.5)
    seed: Optional[int] = None

    @field_validator("question")
    @classmethod
    def validate_question(cls, value):
        value = value.strip()
        if not value:
            raise ValueError("Question cannot be empty.")
        return value


def build_prompt(question: str) -> str:
    # Same Llama 3.1 format used in training and evaluation.
    return (
        "<|start_header_id|>system<|end_header_id|>\n\n"
        "Cutting Knowledge Date: December 2023\nToday Date: 26 July 2024\n\n"
        f"{SYSTEM_PROMPT}<|eot_id|><|start_header_id|>user<|end_header_id|>\n\n"
        f"{question}<|eot_id|><|start_header_id|>assistant<|end_header_id|>\n\n"
    )


@app.get("/health")
def health():
    return {
        "status": "ok",
        "model": HF_REPO_ID,
        "base_model": "unsloth/Llama-3.2-3B-Instruct",
        "quantization": "Q4_K_M",
    }


@app.post("/chat")
def chat(request: ChatRequest):
    if llm is None:
        raise HTTPException(status_code=503, detail="Model is not loaded yet.")

    start_time = time.perf_counter()

    try:
        response = llm.create_completion(
            build_prompt(request.question),
            max_tokens=request.max_new_tokens,
            temperature=request.temperature,
            repeat_penalty=1.15,
            seed=request.seed,
            stop=["<|eot_id|>"],
        )
        answer = response["choices"][0]["text"].strip()
        latency_ms = round((time.perf_counter() - start_time) * 1000)
        return {"answer": answer, "latency_ms": latency_ms}

    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Generation failed: {str(e)}")
