from __future__ import annotations

import html
import json
import os
import re
from html.parser import HTMLParser
from typing import Any
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import Request, urlopen


class LegalSourceError(RuntimeError):
    pass


class _TextExtractor(HTMLParser):
    def __init__(self) -> None:
        super().__init__()
        self.parts: list[str] = []
        self._skip_depth = 0

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        if tag in {"script", "style"}:
            self._skip_depth += 1

    def handle_endtag(self, tag: str) -> None:
        if tag in {"script", "style"} and self._skip_depth:
            self._skip_depth -= 1

    def handle_data(self, data: str) -> None:
        if not self._skip_depth:
            text = data.strip()
            if text:
                self.parts.append(text)


def html_to_text(value: str) -> str:
    parser = _TextExtractor()
    parser.feed(value)
    text = re.sub(r"\s+", " ", html.unescape(" ".join(parser.parts))).strip()
    return re.sub(r"\s+([,.;:!?])", r"\1", text)


class IndianKanoonProvider:
    """Access Indian Kanoon's licensed API; never scrape its public website."""

    name = "Indian Kanoon API"
    homepage = "https://indiankanoon.org/"
    attribution_image = "https://api.indiankanoon.org/static/pics/ikanoon6_powered_transparent.png"

    def __init__(self, token: str | None = None, timeout: float = 12) -> None:
        self.token = (token if token is not None else os.getenv("INDIANKANOON_API_TOKEN", "")).strip()
        self.timeout = timeout
        self.base_url = os.getenv("INDIANKANOON_API_BASE_URL", "https://api.indiankanoon.org").strip().rstrip("/")

    @property
    def configured(self) -> bool:
        return bool(self.token)

    def _request(self, path: str, params: dict[str, str | int]) -> dict[str, Any]:
        if not self.configured:
            raise LegalSourceError("Indian Kanoon API is not configured. Add an authorized API token to the backend environment.")

        query = urlencode(params)
        request = Request(
            f"{self.base_url}{path}?{query}",
            data=b"",
            headers={
                "Authorization": f"Token {self.token}",
                "Accept": "application/json",
                "User-Agent": "LexInsightAI-ResearchPrototype/0.1",
            },
            method="POST",
        )
        try:
            with urlopen(request, timeout=self.timeout) as response:
                body = response.read()
        except HTTPError as exc:
            if exc.code == 403:
                raise LegalSourceError("Indian Kanoon rejected the API token or the account has no API access.") from exc
            raise LegalSourceError(f"Indian Kanoon API returned HTTP {exc.code}.") from exc
        except (TimeoutError, URLError) as exc:
            raise LegalSourceError("Indian Kanoon API could not be reached.") from exc

        try:
            payload = json.loads(body.decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError) as exc:
            raise LegalSourceError("Indian Kanoon API returned an invalid JSON response.") from exc
        if not isinstance(payload, dict):
            raise LegalSourceError("Indian Kanoon API returned an unexpected response.")
        return payload

    @staticmethod
    def _case_url(document_id: str) -> str:
        return f"https://indiankanoon.org/doc/{document_id}/"

    def search(self, query: str, limit: int = 10) -> list[dict[str, Any]]:
        payload = self._request("/search/", {"formInput": query, "pagenum": 0})
        documents = payload.get("docs", [])
        if not isinstance(documents, list):
            raise LegalSourceError("Indian Kanoon search response did not contain a result list.")

        results = []
        for document in documents[:limit]:
            if not isinstance(document, dict) or not document.get("tid"):
                continue
            document_id = str(document["tid"])
            results.append({
                "id": document_id,
                "caseName": html_to_text(str(document.get("title", ""))) or "Untitled legal document",
                "court": html_to_text(str(document.get("docsource", ""))) or "Court not specified by source",
                "date": str(document.get("date", document.get("publishdate", ""))),
                "citation": str(document.get("citation", document.get("cite", ""))),
                "passage": html_to_text(str(document.get("headline", ""))),
                "source": self.name,
                "sourceUrl": self._case_url(document_id),
                "providerRank": len(results) + 1,
            })
        return results

    def get_case(self, document_id: str) -> dict[str, Any]:
        payload = self._request(f"/doc/{document_id}/", {"maxcites": 50, "maxcitedby": 50})
        document_html = str(payload.get("doc", ""))
        return {
            "id": str(payload.get("tid", document_id)),
            "caseName": html_to_text(str(payload.get("title", ""))) or "Untitled legal document",
            "court": html_to_text(str(payload.get("docsource", ""))) or "Court not specified by source",
            "date": str(payload.get("date", payload.get("publishdate", ""))),
            "citation": str(payload.get("citation", payload.get("cite", ""))),
            "text": html_to_text(document_html),
            "citations": payload.get("citeList", []),
            "citedBy": payload.get("citedbyList", []),
            "source": self.name,
            "sourceUrl": self._case_url(document_id),
        }