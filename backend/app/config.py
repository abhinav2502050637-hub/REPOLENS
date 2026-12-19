"""Application configuration loaded from environment variables and backend/.env."""

from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parent.parent


class Settings(BaseSettings):
    """Runtime settings for RepoLens backend."""

    model_config = SettingsConfigDict(
        env_file=str(BACKEND_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    GEMINI_API_KEY: str = ""
    GITHUB_TOKEN: str = ""
    DATABASE_URL: str = "postgresql+asyncpg://postgres:postgres@localhost:5432/repolens"

    EMBEDDING_MODEL: str = "gemini-embedding-001"
    EMBEDDING_DIMENSIONS: int = 768
    CHAT_MODEL: str = "gemini-3.8-flash"

    MAX_FILE_SIZE_BYTES: int = 200 * 1024  # 200 KB
    EMBED_BATCH_SIZE: int = 64
    TOP_K_CHUNKS: int = 8


settings = Settings()
