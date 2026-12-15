from pathlib import Path

from dotenv import load_dotenv


BACKEND_DIRECTORY = Path(__file__).resolve().parent


def load_backend_environment() -> None:
    load_dotenv(BACKEND_DIRECTORY / ".env", override=False)
