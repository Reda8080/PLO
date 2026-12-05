from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

ROOT = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=str(ROOT / ".env"), extra="ignore")

    hawkflow_env: str = "dev"
    database_url: str = f"sqlite:///{ROOT / 'hawkflow.db'}"
    log_level: str = "INFO"
    log_json: bool = False
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"
    max_concurrent_runs: int = 2
    max_queued_runs: int = 10
    max_upload_mb: float = 5
    max_vehicles: int = 500
    default_time_limit_s: float = 120
    progress_throttle_ms: int = 250
    export_dir: str = str(ROOT / "exports")
    seed_samples: bool = True
    samples_dir: str = str(ROOT / "data" / "samples")
    serve_frontend: bool = False
    frontend_dist: str = str(ROOT / "frontend" / "dist")

    @property
    def cors_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
