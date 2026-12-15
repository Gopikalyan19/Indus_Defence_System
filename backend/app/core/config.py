"""Backend configuration.

All settings are read from environment variables or ``backend/.env``.
Copy ``backend/.env.example`` to ``backend/.env`` and fill in the two API key
slots when the Project Indus and DSLM endpoints are available.

Secrets live only on the backend. Never put them in ``frontend/.env*``
(``VITE_*`` variables are bundled into browser code).
"""

from functools import lru_cache
from pathlib import Path

from pydantic import SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parents[2]
PROJECT_ROOT = BACKEND_DIR.parent
DEFAULT_DATASET = (
    PROJECT_ROOT / "PLAN_AND_DATASET" / "synthetic_bilingual_defence_training_1500_complete.jsonl"
)
DEFAULT_OFFLINE_CACHE = PROJECT_ROOT / "model_outputs" / "dslm_model_outputs.json"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=BACKEND_DIR / ".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "defence-training-dslm"
    # Comma-separated list of allowed frontend origins.
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"

    # ------------------------------------------------------------------
    # API KEY SLOT 1 — Base Project Indus model
    # ------------------------------------------------------------------
    indus_api_key: SecretStr = SecretStr("")
    indus_api_url: str = ""
    indus_model_name: str = "project-indus-base"

    # ------------------------------------------------------------------
    # API KEY SLOT 2 — Adapted DSLM model (Project Indus + LoRA/PEFT)
    # ------------------------------------------------------------------
    dslm_api_key: SecretStr = SecretStr("")
    dslm_api_url: str = ""
    dslm_model_name: str = "project-indus-dslm"

    # When a model has no key/URL configured, answer with deterministic mock
    # responses built from the synthetic dataset instead of failing.
    mock_when_unconfigured: bool = True
    dataset_path: Path = DEFAULT_DATASET

    # When the live model cannot be reached, answer matching prompts from saved real model outputs
    # (written by scripts/capture_model_outputs.py), so a demo works without internet.
    offline_cache_enabled: bool = True
    offline_cache_path: Path = DEFAULT_OFFLINE_CACHE

    request_timeout_seconds: float = 60.0
    max_message_chars: int = 2000
    max_history_messages: int = 8
    max_new_tokens: int = 512
    temperature: float = 0.0  # greedy, as in the DSLM evaluation

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
