import os
from pathlib import Path
from dotenv import load_dotenv

load_dotenv()


class Config:
    SECRET_KEY = os.getenv("SECRET_KEY", "dev-only-secret")
    DEBUG = os.getenv("FLASK_DEBUG", "0") == "1"
    MAX_CONTENT_LENGTH = 20 * 1024 * 1024  # 20 MB upload limit (used from Phase 3)
    # Serverless deployments expose only a temporary writable filesystem.
    UPLOAD_FOLDER = os.getenv(
        "UPLOAD_FOLDER",
        "/tmp/knowledgehub-uploads" if os.getenv("VERCEL") else str(Path(__file__).resolve().parent / "uploads"),
    )
    GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "")
    GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-3.8-flash")
    GEMINI_FALLBACK_MODEL = os.getenv("GEMINI_FALLBACK_MODEL", "gemini-3.5-flash-lite")
