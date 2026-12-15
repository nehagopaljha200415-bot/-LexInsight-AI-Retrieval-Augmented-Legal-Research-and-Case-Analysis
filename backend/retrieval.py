from __future__ import annotations

import hashlib
import logging
import math
import os
import re
import threading
import uuid
from pathlib import Path
from typing import Any, Literal, Protocol

import faiss
import numpy as np

SearchType = Literal["keyword", "semantic", "hybrid"]
TOKEN_RE = re.compile(r"[a-z0-9]+")
STOP_WORDS = {
    "a", "an", "and", "are", "as", "at", "be", "by", "for", "from", "in", "is",
    "it", "of", "on", "or", "that", "the", "this", "to", "was", "were", "with",
}
MIN_SEMANTIC_SCORE = float(os.getenv("MIN_SEMANTIC_SCORE", "0.65"))


class Encoder(Protocol):
    def encode(self, texts: list[str]) -> np.ndarray: ...


class FastEmbedEncoder:
    def __init__(self) -> None:
        self.model_name = os.getenv("EMBEDDING_MODEL", "BAAI/bge-small-en-v1.5")
        self._model: Any = None

    def encode(self, texts: list[str]) -> np.ndarray:
        if self._model is None:
            from fastembed import TextEmbedding

            self._model = TextEmbedding(model_name=self.model_name)
        return np.asarray(list(self._model.embed(texts)), dtype=np.float32)


def tokenize(text: str) -> list[str]:
    return TOKEN_RE.findall(text.casefold())


def document_text(document: dict[str, Any]) -> str:
    return " ".join(
        str(value)
        for value in (
            document.get("caseName", ""),
            document.get("citation", ""),
            document.get("court", ""),
            " ".join(document.get("tags", [])),
            document.get("text", ""),
        )
    )


def bm25_scores(query: str, documents: list[dict[str, Any]]) -> list[float]:
    terms = list(dict.fromkeys(token for token in tokenize(query) if token not in STOP_WORDS))
    if not terms or not documents:
        return [0.0] * len(documents)

    document_tokens = [tokenize(document_text(document)) for document in documents]
    average_length = max(1.0, sum(map(len, document_tokens)) / len(document_tokens))
    scores = [0.0] * len(documents)
    k1, b = 1.5, 0.75

    for term in terms:
        frequencies = [tokens.count(term) for tokens in document_tokens]
        document_frequency = sum(frequency > 0 for frequency in frequencies)
        inverse_frequency = math.log(
            1.0 + (len(documents) - document_frequency + 0.5) / (document_frequency + 0.5)
        )
        for index, frequency in enumerate(frequencies):
            if frequency:
                length = len(document_tokens[index])
                denominator = frequency + k1 * (1 - b + b * length / average_length)
                scores[index] += inverse_frequency * frequency * (k1 + 1) / denominator

    maximum = max(scores, default=0.0)
    return [score / maximum if maximum else 0.0 for score in scores]


def evidence_snippet(text: str, query: str, limit: int = 640) -> str:
    passages = [passage.strip() for passage in re.split(r"\n+|(?<=[.!?])\s+", text) if passage.strip()]
    if not passages:
        return ""
    query_terms = {token for token in tokenize(query) if token not in STOP_WORDS}
    best = max(passages, key=lambda passage: len(query_terms.intersection(tokenize(passage))))
    return best[:limit].rstrip()


def paragraph_offsets(text: str) -> list[int]:
    offsets: list[int] = []
    for block in re.finditer(r"\S(?:.*?\S)?(?=\n\s*\n|$)", text, flags=re.DOTALL):
        lines = block.group(0).splitlines(keepends=True)
        line_offset = block.start()
        for line in lines:
            stripped = line.strip()
            if stripped and not re.fullmatch(r"#{1,6}\s+.*", stripped):
                offsets.append(line_offset + len(line) - len(line.lstrip()))
                break
            line_offset += len(line)
    return offsets


def evidence_location(
    text: str,
    passage: str,
    chunk_metadata: list[dict[str, Any]],
    page_ranges: list[dict[str, int]] | None = None,
) -> dict[str, int | None]:
    passage_start = text.find(passage) if passage else -1
    if passage_start < 0:
        return {"page": None, "paragraph": None}
    chunk_location = next(
        (
            item for item in chunk_metadata
            if int(item.get("start", -1)) <= passage_start < int(item.get("end", -1))
        ),
        None,
    )
    page = next(
        (
            item["page"] for item in page_ranges or []
            if item["start"] <= passage_start < item["end"]
        ),
        chunk_location.get("page") if chunk_location else None,
    )
    paragraph_starts = paragraph_offsets(text)
    return {
        "page": page,
        "paragraph": sum(position <= passage_start for position in paragraph_starts) or None,
    }


class SearchEngine:
    def __init__(self, embedder: Encoder | None = None) -> None:
        self.embedder = embedder or FastEmbedEncoder()
        self.vector_backend = os.getenv("VECTOR_BACKEND", "faiss").casefold()
        if self.vector_backend not in {"faiss", "qdrant"}:
            raise ValueError("VECTOR_BACKEND must be 'faiss' or 'qdrant'.")
        self._lock = threading.RLock()
        self._signature: str | None = None
        self._index: faiss.Index | None = None
        self._document_ids: list[str] = []
        self._chunk_owner_indices: list[int] = []
        self._vector_size = 0
        self._qdrant: Any = None
        self._collection = os.getenv("QDRANT_COLLECTION", "lexinsight_documents")

    def _normalized_embeddings(self, texts: list[str]) -> np.ndarray:
        vectors = self.embedder.encode(texts)
        norms = np.linalg.norm(vectors, axis=1, keepdims=True)
        return vectors / np.maximum(norms, 1e-12)

    @staticmethod
    def _corpus_signature(documents: list[dict[str, Any]]) -> str:
        signature_source = "\n".join(
            f"{document.get('id', '')}\0{document_text(document)}\0{'|'.join(document.get('chunks', []))}"
            for document in documents
        )
        return hashlib.sha256(signature_source.encode("utf-8")).hexdigest()

    def is_indexed_for(self, documents: list[dict[str, Any]]) -> bool:
        return bool(documents) and self._signature == self._corpus_signature(documents)

    def _get_qdrant(self, dimensions: int) -> Any:
        if self._qdrant is None:
            from qdrant_client import QdrantClient
            from qdrant_client.models import Distance, VectorParams

            url = os.getenv("QDRANT_URL")
            if url:
                self._qdrant = QdrantClient(url=url, api_key=os.getenv("QDRANT_API_KEY"))
            else:
                path = os.getenv("QDRANT_PATH", str(Path(__file__).parent / "data" / "qdrant"))
                self._qdrant = QdrantClient(path=path)
            if not self._qdrant.collection_exists(self._collection):
                self._qdrant.create_collection(
                    collection_name=self._collection,
                    vectors_config=VectorParams(size=dimensions, distance=Distance.COSINE),
                )
        return self._qdrant

    def _ensure_index(self, documents: list[dict[str, Any]]) -> int:
        signature = self._corpus_signature(documents)
        if signature == self._signature:
            return self._vector_size

        indexed_texts: list[str] = []
        self._document_ids = []
        self._chunk_owner_indices = []
        for document_index, document in enumerate(documents):
            chunks = [chunk for chunk in document.get("chunks", []) if isinstance(chunk, str) and chunk.strip()]
            if not chunks:
                chunks = [str(document.get("text", ""))]
            for chunk in chunks:
                indexed_texts.append(document_text({**document, "text": chunk}))
                self._document_ids.append(str(document.get("id", "")))
                self._chunk_owner_indices.append(document_index)

        vectors = self._normalized_embeddings(indexed_texts)
        self._vector_size = vectors.shape[1]
        if self.vector_backend == "faiss":
            self._index = faiss.IndexFlatIP(vectors.shape[1])
            self._index.add(vectors)
        else:
            from qdrant_client.models import PointStruct

            client = self._get_qdrant(vectors.shape[1])
            points = [
                PointStruct(
                    id=str(uuid.uuid5(uuid.NAMESPACE_URL, f"lexinsight:{document_id}:{chunk_index}")),
                    vector=vector.tolist(),
                    payload={"document_id": document_id},
                )
                for chunk_index, (document_id, vector) in enumerate(zip(self._document_ids, vectors, strict=True))
            ]
            if points:
                client.upsert(collection_name=self._collection, points=points, wait=True)
        self._signature = signature
        return self._vector_size

    def _semantic_scores(self, query: str, documents: list[dict[str, Any]]) -> list[float]:
        if not documents:
            return []
        vector_size = self._ensure_index(documents)
        query_vector = self._normalized_embeddings([query])
        scores = [0.0] * len(documents)
        if self.vector_backend == "faiss":
            if self._index is None:
                return scores
            distances, indices = self._index.search(query_vector, len(self._chunk_owner_indices))
            for score, index in zip(distances[0], indices[0], strict=True):
                if index >= 0:
                    owner_index = self._chunk_owner_indices[int(index)]
                    scores[owner_index] = max(scores[owner_index], max(0.0, float(score)))
            return scores

        from qdrant_client.models import PointStruct

        client = self._get_qdrant(vector_size)
        query_point = client.query_points(
            collection_name=self._collection,
            query=query_vector[0].tolist(),
            limit=len(self._document_ids),
            with_payload=True,
        )
        index_by_id = {str(document.get("id", "")): index for index, document in enumerate(documents)}
        for point in query_point.points:
            document_id = point.payload.get("document_id", "") if point.payload else ""
            index = index_by_id.get(document_id)
            if index is not None:
                scores[index] = max(scores[index], max(0.0, float(point.score)))
        return scores

    def search(
        self,
        query: str,
        search_type: SearchType,
        documents: list[dict[str, Any]],
        limit: int = 10,
    ) -> list[dict[str, Any]]:
        if not documents:
            return []
        with self._lock:
            keyword_scores = bm25_scores(query, documents)
            semantic_scores: list[float]
            if search_type in {"semantic", "hybrid"}:
                try:
                    semantic_scores = self._semantic_scores(query, documents)
                except Exception:
                    logging.exception("Semantic retrieval failed; falling back to keyword-only ranking.")
                    semantic_scores = [0.0] * len(documents)
            else:
                semantic_scores = [0.0] * len(documents)
            ranked: list[dict[str, Any]] = []

            for document, keyword_score, semantic_score in zip(
                documents, keyword_scores, semantic_scores, strict=True
            ):
                if search_type == "keyword":
                    relevance = keyword_score
                    is_relevant = keyword_score > 0
                elif search_type == "semantic":
                    relevance = semantic_score
                    is_relevant = semantic_score >= MIN_SEMANTIC_SCORE
                else:
                    relevance = 0.55 * keyword_score + 0.45 * semantic_score
                    is_relevant = keyword_score > 0 or semantic_score >= MIN_SEMANTIC_SCORE
                if not is_relevant:
                    continue

                passage = evidence_snippet(str(document.get("text", "")), query)
                location = evidence_location(
                    str(document.get("text", "")),
                    passage,
                    document.get("chunkMetadata", []),
                    document.get("pageRanges", []),
                )
                ranked.append({
                    "caseId": str(document.get("id", "")),
                    "caseName": str(document.get("caseName", "Untitled document")),
                    "court": str(document.get("court", "Unspecified")),
                    "date": str(document.get("date", "")),
                    "citation": str(document.get("citation", "")),
                    "outcome": str(document.get("outcome", "Relevant")),
                    "relevanceScore": round(min(1.0, relevance), 4),
                    "semanticScore": round(min(1.0, semantic_score), 4),
                    "keywordScore": round(min(1.0, keyword_score), 4),
                    "citationCount": int(document.get("citationCount", 0)),
                    "passage": passage,
                    "page": location["page"],
                    "paragraph": location["paragraph"],
                    "badges": list(document.get("tags", [])),
                    "explanation": {
                        "semanticSimilarity": round(min(1.0, semantic_score), 4),
                        "keywordRelevance": round(min(1.0, keyword_score), 4),
                        "courtMatch": "Medium",
                        "temporalRelevance": "Medium",
                    },
                })

            ranked.sort(key=lambda result: result["relevanceScore"], reverse=True)
            return ranked[:limit]