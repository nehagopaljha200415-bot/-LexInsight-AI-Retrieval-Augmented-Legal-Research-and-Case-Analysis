from __future__ import annotations

import io
import logging
import os
import re
import uuid
from contextlib import asynccontextmanager
from datetime import date, datetime, timezone
from pathlib import Path
from typing import Literal

from fastapi import FastAPI, File, Form, HTTPException, Query, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field, field_validator
from pypdf import PdfReader

from config import load_backend_environment

load_backend_environment()

from legal_sources import IndianKanoonProvider, LegalSourceError
from query_understanding import understand_legal_query
from retrieval import STOP_WORDS, SearchEngine, evidence_snippet, paragraph_offsets, tokenize
from storage import create_document_store

logger = logging.getLogger(__name__)
store = create_document_store()
search_engine = SearchEngine()
legal_source_provider = IndianKanoonProvider()
search_query_count = 0


def record_activity(**event: str | int | None) -> None:
    item = {
        "id": str(uuid.uuid4()),
        "occurredAt": datetime.now(timezone.utc).isoformat(),
        **event,
    }
    try:
        store.record_activity(item)
    except Exception:
        logger.exception("Could not persist research activity")


def record_document_view(document_id: str, document_name: str, source_provider: str) -> None:
    record_activity(
        kind="document",
        documentId=document_id,
        documentName=document_name,
        sourceProvider=source_provider,
    )


class SearchRequest(BaseModel):
    query: str = Field(min_length=1, max_length=1000)
    searchType: Literal["keyword", "semantic", "hybrid"] = "hybrid"
    court: str | None = Field(default=None, max_length=200)
    yearFrom: int | None = Field(default=None, ge=1000, le=3000)
    yearTo: int | None = Field(default=None, ge=1000, le=3000)
    minRelevance: float = Field(default=0, ge=0, le=1)
    limit: int = Field(default=10, ge=1, le=50)

    @field_validator("query")
    @classmethod
    def query_must_not_be_blank(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Enter a search query.")
        return value


class LegalSearchRequest(BaseModel):
    query: str = Field(min_length=1, max_length=1000)
    mode: Literal["keyword", "semantic", "hybrid"] = "keyword"
    court: str | None = Field(default=None, max_length=200)
    yearFrom: int | None = Field(default=None, ge=1000, le=3000)
    yearTo: int | None = Field(default=None, ge=1000, le=3000)
    minRelevance: float = Field(default=0, ge=0, le=1)
    limit: int = Field(default=10, ge=1, le=20)

    @field_validator("query")
    @classmethod
    def query_must_not_be_blank(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Enter a legal search query.")
        return value


class LegalSearchHit(BaseModel):
    caseId: str
    caseName: str
    court: str
    date: str = ""
    citation: str = ""
    outcome: str = "Unlabeled"
    passage: str
    sourceProvider: str
    sourceUrl: str
    resultType: Literal["case", "uploaded_document"]
    relevanceScore: float | None = None
    page: int | None = None
    paragraph: int | None = None
    rank: int


class LegalSearchResponse(BaseModel):
    query: str
    queryUnderstanding: dict
    results: list[LegalSearchHit]
    message: str | None = None
    providerStatus: Literal["available", "not_configured", "unavailable"]
    providerMessage: str | None = None
    attribution: dict[str, str] | None = None


class ActivityEvent(BaseModel):
    id: str
    kind: Literal["search", "document"]
    occurredAt: str
    query: str | None = None
    mode: Literal["keyword", "semantic", "hybrid"] | None = None
    resultCount: int | None = None
    documentId: str | None = None
    documentName: str | None = None
    sourceProvider: str | None = None


class OutcomeRequest(BaseModel):
    facts: str = Field(min_length=1, max_length=10000)
    legalIssue: str = Field(min_length=1, max_length=1000)
    court: str | None = Field(default=None, max_length=200)
    asOf: date | None = None
    limit: int = Field(default=10, ge=1, le=20)

    @field_validator("facts", "legalIssue")
    @classmethod
    def text_must_not_be_blank(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Enter case facts and a legal issue.")
        return value


class CitationVerificationRequest(BaseModel):
    claim: str = Field(min_length=1, max_length=2000)
    caseId: str = Field(min_length=1, max_length=200)

    @field_validator("claim", "caseId")
    @classmethod
    def value_must_not_be_blank(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Enter a claim and select a source judgment.")
        return value


class LegalCitationVerificationRequest(BaseModel):
    claim: str = Field(min_length=1, max_length=2000)
    citation: str | None = Field(default=None, max_length=500)
    caseId: str | None = Field(default=None, max_length=200)

    @field_validator("claim")
    @classmethod
    def claim_must_not_be_blank(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Enter a claim to verify.")
        return value


class LegalAnalyzeRequest(BaseModel):
    query: str = Field(min_length=1, max_length=1000)
    mode: Literal["keyword", "semantic", "hybrid"] = "hybrid"

    @field_validator("query")
    @classmethod
    def query_must_not_be_blank(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Enter a legal research question.")
        return value


class RetrievalExplanation(BaseModel):
    semanticSimilarity: float
    keywordRelevance: float
    courtMatch: Literal["High", "Medium", "Low"] = "Medium"
    temporalRelevance: Literal["High", "Medium", "Low"] = "Medium"


class SearchResult(BaseModel):
    caseId: str
    caseName: str
    court: str
    date: str
    citation: str
    outcome: str = "Relevant"
    relevanceScore: float
    semanticScore: float
    keywordScore: float
    citationCount: int = 0
    passage: str
    badges: list[str] = Field(default_factory=list)
    explanation: RetrievalExplanation


class LegalDocument(BaseModel):
    id: str
    caseName: str
    court: str
    date: str
    citation: str = ""
    text: str
    tags: list[str] = Field(default_factory=list)
    chunks: list[str] = Field(default_factory=list)
    chunkCount: int = 0
    citations: list[str] = Field(default_factory=list)
    processingStatus: str = "processed"
    outcome: str = "Relevant"
    citationCount: int = 0


@asynccontextmanager
async def lifespan(_: FastAPI):
    yield


app = FastAPI(title="LexInsight AI API", version="1.0.0", lifespan=lifespan)
origins = [origin.strip() for origin in os.getenv(
    "FRONTEND_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000"
).split(",") if origin.strip()]
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/health")
def health() -> dict[str, str]:
    try:
        store.health_check()
    except Exception as exc:
        logger.exception("Document store health check failed")
        raise HTTPException(status_code=503, detail="Document storage is unavailable.") from exc
    return {
        "status": "ok",
        "storage": store.backend,
        "retrieval": "bm25+fastembed",
        "vectorIndex": search_engine.vector_backend,
        "legalSource": "available" if legal_source_provider.configured else "not_configured",
    }


def eligible_search_documents(request: SearchRequest) -> list[dict]:
    candidates = store.list_documents()
    if request.court:
        candidates = [
            item for item in candidates
            if request.court.casefold() in str(item.get("court", "")).casefold()
        ]
    if request.yearFrom is not None:
        candidates = [
            item for item in candidates
            if str(item.get("date", ""))[:4].isdigit()
            and int(str(item["date"])[:4]) >= request.yearFrom
        ]
    if request.yearTo is not None:
        candidates = [
            item for item in candidates
            if str(item.get("date", ""))[:4].isdigit()
            and int(str(item["date"])[:4]) <= request.yearTo
        ]
    return candidates


@app.post("/api/search", response_model=list[SearchResult])
def search(request: SearchRequest) -> list[SearchResult]:
    global search_query_count
    try:
        results = search_engine.search(
            request.query,
            request.searchType,
            eligible_search_documents(request),
            limit=request.limit,
        )
        results = [item for item in results if item["relevanceScore"] >= request.minRelevance]
        search_query_count += 1
        record_activity(kind="search", query=request.query, mode=request.searchType, resultCount=len(results))
        return results
    except Exception as exc:
        logger.exception("Legal document search failed")
        raise HTTPException(
            status_code=503,
            detail="Search is unavailable. Check the document store and embedding model configuration.",
        ) from exc


@app.post("/api/legal/search", response_model=LegalSearchResponse)
def legal_search(request: LegalSearchRequest) -> LegalSearchResponse:
    global search_query_count
    local_hits: list[LegalSearchHit] = []
    local_error: str | None = None
    try:
        local_request = SearchRequest(
            query=request.query,
            searchType=request.mode,
            court=request.court,
            yearFrom=request.yearFrom,
            yearTo=request.yearTo,
            minRelevance=request.minRelevance,
            limit=request.limit,
        )
        ranked_documents = search_engine.search(
            request.query,
            request.mode,
            eligible_search_documents(local_request),
            limit=request.limit,
        )
        local_hits = [
            LegalSearchHit(
                caseId=item["caseId"],
                caseName=item["caseName"],
                court=item["court"],
                date=item["date"],
                citation=item["citation"],
                outcome=item["outcome"],
                passage=item["passage"],
                sourceProvider="Uploaded corpus",
                sourceUrl=f"/api/legal/case/{item['caseId']}",
                resultType="uploaded_document",
                relevanceScore=item["relevanceScore"],
                page=item["page"],
                paragraph=item["paragraph"],
                rank=index,
            )
            for index, item in enumerate(ranked_documents, start=1)
            if item["relevanceScore"] >= request.minRelevance
        ]
    except Exception as exc:
        logger.exception("Local legal retrieval failed")
        local_error = "Uploaded-document search is temporarily unavailable."

    provider_status: Literal["available", "not_configured", "unavailable"]
    provider_message = local_error
    external_hits: list[LegalSearchHit] = []
    attribution = None
    if legal_source_provider.configured:
        provider_status = "available"
        try:
            source_results = legal_source_provider.search(request.query, request.limit)
            if request.court:
                source_results = [
                    item for item in source_results
                    if request.court.casefold() in item["court"].casefold()
                ]
            if request.yearFrom is not None:
                source_results = [
                    item for item in source_results
                    if item["date"][:4].isdigit() and int(item["date"][:4]) >= request.yearFrom
                ]
            if request.yearTo is not None:
                source_results = [
                    item for item in source_results
                    if item["date"][:4].isdigit() and int(item["date"][:4]) <= request.yearTo
                ]
            external_hits = [
                LegalSearchHit(
                    caseId=item["id"],
                    caseName=item["caseName"],
                    court=item["court"],
                    date=item["date"],
                    citation=item["citation"],
                    passage=item["passage"],
                    sourceProvider=item["source"],
                    sourceUrl=item["sourceUrl"],
                    resultType="case",
                    rank=item["providerRank"],
                )
                for item in source_results
            ]
            attribution = {
                "label": "Powered by Indian Kanoon",
                "url": legal_source_provider.homepage,
                "imageUrl": legal_source_provider.attribution_image,
            }
        except LegalSourceError as exc:
            provider_status = "unavailable"
            provider_message = str(exc)
    else:
        provider_status = "not_configured"
        provider_message = "Configure an authorized Indian Kanoon API token to search external Indian legal sources."

    results = external_hits + local_hits
    search_query_count += 1
    record_activity(kind="search", query=request.query, mode=request.mode, resultCount=len(results))
    return LegalSearchResponse(
        query=request.query,
        queryUnderstanding=understand_legal_query(request.query),
        results=results,
        message=None if results else "No relevant legal authority found.",
        providerStatus=provider_status,
        providerMessage=provider_message,
        attribution=attribution,
    )


@app.get("/api/legal/section")
def legal_section(
    query: str = Query(min_length=1, max_length=1000),
    limit: int = Query(default=10, ge=1, le=20),
) -> dict:
    result = legal_search(LegalSearchRequest(query=query, mode="keyword", limit=limit))
    match = re.match(r"\s*(?:section|sec\.?|article)\s+([0-9A-Za-z-]+)\s*(.*)", query, flags=re.IGNORECASE)
    return {
        "query": query,
        "queryUnderstanding": understand_legal_query(query),
        "requestedProvision": match.group(1) if match else None,
        "actQuery": match.group(2).strip() if match else None,
        "authorities": result.results,
        "message": result.message,
        "providerStatus": result.providerStatus,
        "providerMessage": result.providerMessage,
        "attribution": result.attribution,
    }


@app.get("/api/legal/case/{case_id}")
def legal_case(case_id: str) -> dict:
    local_document = store.get_document(case_id)
    if local_document is not None:
        result = {
            **case_record(local_document, store.list_documents()),
            "sourceProvider": "Uploaded corpus",
            "sourceUrl": f"/api/documents/{case_id}",
        }
        record_document_view(case_id, result["caseName"], result["sourceProvider"])
        return result
    if not legal_source_provider.configured:
        raise HTTPException(status_code=503, detail="External case retrieval requires an authorized Indian Kanoon API token.")
    try:
        source_case = legal_source_provider.get_case(case_id)
    except LegalSourceError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc
    citation_items = source_case.get("citations", [])
    cited_by_items = source_case.get("citedBy", [])
    citation_names = [
        str(item.get("title", item.get("citation", item.get("cite", ""))))
        if isinstance(item, dict) else str(item)
        for item in citation_items
    ]
    cited_ids = [str(item.get("tid", "")) for item in citation_items if isinstance(item, dict) and item.get("tid")]
    text = source_case["text"]
    summary = re.split(r"(?<=[.!?])\s+", text.strip(), maxsplit=1)[0][:600] if text.strip() else ""
    result = {
        "id": source_case["id"],
        "caseName": source_case["caseName"],
        "court": source_case["court"],
        "date": source_case["date"],
        "judges": [],
        "caseType": "Unspecified",
        "legalDomain": "Unspecified",
        "legalIssues": [],
        "facts": "",
        "summary": summary,
        "judgment": text,
        "arguments": [],
        "decision": "",
        "decisionExcerpt": decision_excerpt(text),
        "outcome": "Unlabeled",
        "citationCount": len(citation_items),
        "citations": citation_names,
        "citedCaseIds": cited_ids,
        "documentId": source_case["id"],
        "documentUrl": source_case["sourceUrl"],
        "sourceProvider": source_case["source"],
        "sourceUrl": source_case["sourceUrl"],
    }
    record_document_view(case_id, result["caseName"], result["sourceProvider"])
    return result


@app.get("/api/legal/citations/{case_id}")
def legal_citations(case_id: str) -> dict:
    local_document = store.get_document(case_id)
    if local_document is not None:
        local_case = case_record(local_document, store.list_documents())
        return {
            "caseId": case_id,
            "citations": local_case["citations"],
            "citedBy": [
                case_record(document, store.list_documents())
                for document in store.list_documents()
                if case_id in case_record(document, store.list_documents())["citedCaseIds"]
            ],
            "sourceProvider": "Uploaded corpus",
            "sourceUrl": f"/api/documents/{case_id}",
        }
    if not legal_source_provider.configured:
        raise HTTPException(status_code=503, detail="Citation relationships require an authorized Indian Kanoon API token.")
    try:
        case = legal_source_provider.get_case(case_id)
    except LegalSourceError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc
    return {
        "caseId": case_id,
        "citations": case["citations"],
        "citedBy": case["citedBy"],
        "sourceProvider": case["source"],
        "sourceUrl": case["sourceUrl"],
    }


@app.post("/api/legal/verify-citation")
def legal_verify_citation(request: LegalCitationVerificationRequest) -> dict:
    source: dict | None = None
    source_name = ""
    source_url = ""
    source_citation = request.citation or ""

    local_documents = store.list_documents()
    if request.caseId:
        source = next((item for item in local_documents if str(item.get("id", "")) == request.caseId), None)
    if source is None and request.citation:
        source = next(
            (item for item in local_documents if str(item.get("citation", "")).casefold() == request.citation.casefold()),
            None,
        )
    if source is not None:
        source_name = str(source.get("caseName", "Uploaded document"))
        source_url = f"/api/documents/{source.get('id', '')}"
        source_citation = str(source.get("citation", "")) or source_citation
        source_text = str(source.get("text", ""))
        source_provider = "Uploaded corpus"
    else:
        source_text = ""
        source_provider = ""
        external_case_id = request.caseId
        if not external_case_id and request.citation and legal_source_provider.configured:
            try:
                matches = legal_source_provider.search(request.citation, limit=10)
                citation_match = next(
                    (item for item in matches if item["citation"].casefold() == request.citation.casefold()),
                    None,
                )
                external_case_id = citation_match["id"] if citation_match else None
            except LegalSourceError:
                external_case_id = None
        if external_case_id and legal_source_provider.configured:
            try:
                external_case = legal_source_provider.get_case(external_case_id)
            except LegalSourceError:
                external_case = None
            if external_case:
                source_text = external_case["text"]
                source_name = external_case["caseName"]
                source_url = external_case["sourceUrl"]
                source_citation = external_case["citation"] or source_citation
                source_provider = external_case["source"]

    if not source_text:
        return {
            "id": str(uuid.uuid4()),
            "claim": request.claim,
            "citation": source_citation,
            "caseId": request.caseId,
            "source": source_name or "",
            "sourceProvider": source_provider,
            "sourceUrl": source_url,
            "evidence": "",
            "similarity": 0.0,
            "supportScore": 0.0,
            "status": "Source Not Found",
        }

    claim_tokens = tokenize(request.claim)
    claim_terms = set(claim_tokens) - STOP_WORDS
    if not claim_terms:
        raise HTTPException(status_code=422, detail="Enter a claim containing searchable terms.")
    normalized_claim = " ".join(claim_tokens)
    normalized_source = " ".join(tokenize(source_text))
    exact_match = normalized_claim in normalized_source
    overlap = len(claim_terms & set(tokenize(source_text))) / len(claim_terms)
    status = "Verified" if exact_match else "Partially Supported" if overlap >= 0.25 else "Unsupported"
    return {
        "id": str(uuid.uuid4()),
        "claim": request.claim,
        "citation": source_citation,
        "caseId": request.caseId,
        "source": source_name,
        "sourceProvider": source_provider,
        "sourceUrl": source_url,
        "evidence": evidence_snippet(source_text, request.claim),
        "similarity": overlap,
        "supportScore": 1.0 if exact_match else 0.0,
        "status": status,
    }


@app.post("/api/legal/analyze")
def legal_analyze(request: LegalAnalyzeRequest) -> dict:
    retrieval = legal_search(
        LegalSearchRequest(query=request.query, mode=request.mode, limit=10)
    )
    excerpts = [
        {
            "text": authority.passage,
            "documentId": authority.caseId,
            "page": authority.page,
            "paragraph": authority.paragraph,
            "sourceUrl": authority.sourceUrl,
            "authority": authority.model_dump(),
        }
        for authority in retrieval.results
        if authority.passage.strip()
    ]
    evidence_count = len(excerpts)
    supporting_authorities = len({item["authority"]["caseId"] for item in excerpts})
    evidence_strength = round(evidence_count / len(retrieval.results), 4) if retrieval.results else 0.0

    if not excerpts:
        retrieval_confidence = 0.0
        confidence = 0.0
        uncertainty = 1.0
    elif all(item["authority"]["relevanceScore"] is not None for item in excerpts):
        retrieval_confidence = round(
            sum(item["authority"]["relevanceScore"] for item in excerpts) / evidence_count,
            4,
        )
        support_breadth = min(1.0, supporting_authorities / 3)
        confidence = round(
            0.5 * retrieval_confidence + 0.3 * evidence_strength + 0.2 * support_breadth,
            4,
        )
        uncertainty = round(1 - confidence, 4)
    else:
        retrieval_confidence = None
        confidence = None
        uncertainty = None

    citations = [
        {
            "index": index,
            "caseId": excerpt["authority"]["caseId"],
            "caseName": excerpt["authority"]["caseName"],
            "court": excerpt["authority"]["court"],
            "date": excerpt["authority"]["date"],
            "citation": excerpt["authority"]["citation"],
            "sourceProvider": excerpt["authority"]["sourceProvider"],
            "sourceUrl": excerpt["authority"]["sourceUrl"],
        }
        for index, excerpt in enumerate(excerpts, start=1)
    ]
    answer = "\n\n".join(
        f'[{index}] {excerpt["text"]}'
        for index, excerpt in enumerate(excerpts, start=1)
    )
    explanation = [
        "The answer contains only verbatim retrieved passages; no generative synthesis was performed.",
        f"{supporting_authorities} distinct authorities provide passages; evidence strength is the fraction of retrieved authorities with a passage.",
        "The confidence score is an uncalibrated retrieval/evidence heuristic, not a probability that a legal conclusion is correct.",
        "Substantive conflict detection and independent citation verification are NOT IMPLEMENTED.",
    ]
    if retrieval_confidence is None and excerpts:
        explanation.append(
            "A comparable retrieval-confidence score is unavailable for provider-ranked sources."
        )
    if not excerpts:
        explanation.append("No source passage was found, so no answer was produced.")

    return {
        "query": request.query,
        "queryUnderstanding": retrieval.queryUnderstanding,
        "answer": answer or None,
        "answerMode": "extractive",
        "excerpts": excerpts,
        "citations": citations,
        "uncertainty": {
            "confidence": confidence,
            "uncertainty": uncertainty,
            "retrievalConfidence": retrieval_confidence,
            "evidenceStrength": evidence_strength,
            "supportingAuthorities": supporting_authorities,
            "conflictingAuthorities": {"status": "NOT_IMPLEMENTED", "count": None},
            "citationVerification": {"status": "NOT_IMPLEMENTED"},
            "explanation": explanation,
        },
        "message": retrieval.message,
        "providerStatus": retrieval.providerStatus,
        "providerMessage": retrieval.providerMessage,
        "attribution": retrieval.attribution,
    }


@app.get("/api/dashboard")
def dashboard() -> dict:
    try:
        corpus = store.list_documents()
        total_citations = sum(int(item.get("citationCount", len(item.get("citations", [])))) for item in corpus)
        store.health_check()
    except Exception as exc:
        logger.exception("Could not load dashboard data")
        raise HTTPException(status_code=503, detail="Dashboard data is unavailable.") from exc
    return {
        "documentsTotal": len(corpus),
        "processedDocuments": sum(bool(str(item.get("text", "")).strip()) for item in corpus),
        "totalCitations": total_citations,
        "searchQueries": search_query_count,
        "systemStatus": "Online",
        "storage": store.backend,
        "retrieval": "BM25 + FastEmbed",
    }


@app.get("/api/pipeline")
def processing_pipeline() -> list[dict[str, str]]:
    corpus = store.list_documents()
    total = len(corpus)

    def status(completed: int) -> str:
        if total == 0:
            return "pending"
        return "done" if completed == total else "running"

    extracted = sum(bool(str(item.get("text", "")).strip()) for item in corpus)
    chunked = sum(bool(item.get("chunks")) for item in corpus)
    metadata = sum(bool(item.get("caseName") and item.get("court")) for item in corpus)
    citation_stage = sum("citations" in item for item in corpus)
    indexed = total if search_engine.is_indexed_for(corpus) else 0
    return [
        {"id": "extract", "label": "PDF / text extraction", "detail": f"{extracted} of {total} documents contain extracted text", "status": status(extracted)},
        {"id": "clean", "label": "Text cleaning", "detail": f"{extracted} of {total} documents have normalized searchable text", "status": status(extracted)},
        {"id": "chunk", "label": "Passage chunking", "detail": f"{chunked} of {total} documents have stored chunks", "status": status(chunked)},
        {"id": "metadata", "label": "Metadata", "detail": f"{metadata} of {total} documents have a case name and court", "status": status(metadata)},
        {"id": "citations", "label": "Citation extraction", "detail": f"{citation_stage} of {total} documents were checked for reporter citations", "status": status(citation_stage)},
        {"id": "embeddings", "label": "Chunk embeddings", "detail": "Built on the first semantic or hybrid search", "status": status(indexed)},
        {"id": "index", "label": "Vector index", "detail": f"{indexed} of {total} documents included in the latest vector index", "status": status(indexed)},
    ]


OUTCOME_LABELS = ("Allowed", "Dismissed", "Partly Allowed", "Remanded")


def wilson_interval(successes: int, total: int) -> tuple[float, float]:
    z = 1.96
    proportion = successes / total
    denominator = 1 + z * z / total
    center = (proportion + z * z / (2 * total)) / denominator
    margin = z * (proportion * (1 - proportion) / total + z * z / (4 * total * total)) ** 0.5 / denominator
    return max(0.0, center - margin), min(1.0, center + margin)


@app.post("/api/outcome/predict")
def predict_outcome(request: OutcomeRequest) -> dict:
    query = f"{request.legalIssue} {request.facts}"
    try:
        candidates = [
            document
            for document in store.list_documents()
            if document.get("outcome") in OUTCOME_LABELS
        ]
        if request.court:
            candidates = [
                item for item in candidates
                if request.court.casefold() in str(item.get("court", "")).casefold()
            ]
        if request.asOf:
            candidates = [
                item for item in candidates
                if item.get("date") and str(item["date"]) <= request.asOf.isoformat()
            ]
        precedents = search_engine.search(query, "hybrid", candidates, limit=request.limit)
    except Exception as exc:
        logger.exception("Outcome precedent retrieval failed")
        raise HTTPException(
            status_code=503,
            detail="Outcome analysis is unavailable. Check the document store and embedding model configuration.",
        ) from exc

    if not precedents:
        raise HTTPException(
            status_code=422,
            detail="No matching precedents have recorded outcomes. Add labeled judgments to the corpus before estimating an outcome.",
        )

    counts = {label: sum(item["outcome"] == label for item in precedents) for label in OUTCOME_LABELS}
    top_count = max(counts.values())
    leaders = [label for label, count in counts.items() if count == top_count]
    outcome = leaders[0] if len(leaders) == 1 else "Inconclusive"
    sample_size = len(precedents)
    probability = top_count / sample_size
    confidence_interval = wilson_interval(top_count, sample_size)
    confidence = "High" if sample_size >= 30 else "Moderate" if sample_size >= 10 else "Low"
    uncertainty = "Low" if sample_size >= 30 else "Moderate" if sample_size >= 10 else "High"
    return {
        "outcome": outcome,
        "label": f"Likely {outcome}",
        "probability": probability,
        "confidence": confidence,
        "uncertainty": uncertainty,
        "confidenceInterval": confidence_interval,
        "distribution": [
            {"outcome": label, "probability": counts[label] / sample_size}
            for label in OUTCOME_LABELS
        ],
        "factors": [
            f"Descriptive frequency across {sample_size} retrieved judgments with recorded outcomes.",
            "The interval reflects sampling uncertainty; it is not a calibrated or causal probability.",
        ] + (["Top outcome frequencies are tied; no single outcome is most frequent."] if len(leaders) > 1 else []),
        "precedents": precedents,
    }


@app.post("/api/citation/verify")
def verify_citation(request: CitationVerificationRequest) -> dict:
    document = next(
        (item for item in store.list_documents() if str(item.get("id", "")) == request.caseId),
        None,
    )
    if document is None:
        raise HTTPException(status_code=404, detail="The selected source judgment was not found.")

    claim_tokens = tokenize(request.claim)
    claim_terms = set(claim_tokens) - STOP_WORDS
    source_text = str(document.get("text", ""))
    source_terms = set(tokenize(source_text))
    if not claim_terms:
        raise HTTPException(status_code=422, detail="Enter a claim containing searchable terms.")

    normalized_claim = " ".join(claim_tokens)
    normalized_source = " ".join(tokenize(source_text))
    exact_match = normalized_claim in normalized_source
    overlap = len(claim_terms & source_terms) / len(claim_terms)
    status = "verified" if exact_match else "partial" if overlap >= 0.25 else "unsupported"
    case_id = str(document.get("id", ""))
    citation = str(document.get("citation", "")) or case_id
    case_name = str(document.get("caseName", "Untitled judgment"))
    court = str(document.get("court", "Unspecified"))
    return {
        "id": str(uuid.uuid4()),
        "claim": request.claim,
        "citation": citation,
        "caseId": case_id,
        "source": f"{case_name} · {court}",
        "similarity": overlap,
        "supportScore": 1.0 if exact_match else 0.0,
        "status": status,
        "evidence": evidence_snippet(source_text, request.claim),
    }


@app.get("/api/documents", response_model=list[LegalDocument])
def documents() -> list[LegalDocument]:
    try:
        return [LegalDocument.model_validate(item) for item in store.list_documents()]
    except Exception as exc:
        logger.exception("Could not list legal documents")
        raise HTTPException(status_code=503, detail="Document storage is unavailable.") from exc


@app.get("/api/history", response_model=list[ActivityEvent])
def history(limit: int = Query(default=100, ge=1, le=1000)) -> list[ActivityEvent]:
    try:
        return [ActivityEvent.model_validate(item) for item in store.list_activity(limit)]
    except Exception as exc:
        logger.exception("Could not load research history")
        raise HTTPException(status_code=503, detail="Research history is unavailable.") from exc


def decision_excerpt(text: str, limit: int = 3000) -> str:
    if not text.strip():
        return ""

    disposition = re.compile(
        r"\b(?:accordingly|for the foregoing reasons|in view of the above|"
        r"in the result|we hereby|appeal is allowed|appeal is dismissed|"
        r"petition is allowed|petition is dismissed|petition stands dismissed|"
        r"appeal stands allowed|appeal stands dismissed|disposed of|"
        r"set aside|remanded)\b",
        re.IGNORECASE,
    )
    matches = list(disposition.finditer(text))
    if matches:
        start = text.rfind("\n\n", 0, matches[-1].start()) + 2
        excerpt = text[start:].strip()
    else:
        excerpt = text.strip()[-limit:]

    return excerpt[:limit].rstrip()


def case_record(document: dict, corpus: list[dict]) -> dict:
    document_id = str(document.get("id", ""))
    text = str(document.get("text", ""))
    cited_case_ids = [
        str(candidate.get("id", ""))
        for candidate in corpus
        if candidate.get("id") != document_id
        and any(
            reference and reference.casefold() in text.casefold()
            for reference in (str(candidate.get("citation", "")), str(candidate.get("caseName", "")))
        )
    ]
    first_sentence = re.split(r"(?<=[.!?])\s+", text.strip(), maxsplit=1)[0] if text.strip() else ""
    return {
        "id": document_id,
        "caseName": str(document.get("caseName", "Untitled document")),
        "court": str(document.get("court", "Unspecified")),
        "date": str(document.get("date", "")),
        "judges": list(document.get("judges", [])),
        "caseType": str(document.get("caseType", "Unspecified")),
        "legalDomain": str(document.get("legalDomain", "Unspecified")),
        "legalIssues": list(document.get("tags", [])),
        "facts": str(document.get("facts", "")),
        "summary": str(document.get("summary") or first_sentence[:600]),
        "judgment": text,
        "arguments": list(document.get("arguments", [])),
        "decision": str(document.get("decision", "")),
        "decisionExcerpt": decision_excerpt(text),
        "outcome": document.get("outcome") if document.get("outcome") in OUTCOME_LABELS else "Unlabeled",
        "citationCount": int(document.get("citationCount", len(document.get("citations", [])))),
        "citations": list(document.get("citations", [])),
        "citedCaseIds": cited_case_ids,
        "documentId": document_id,
        "documentUrl": f"/api/documents/{document_id}",
    }


@app.get("/api/cases")
def cases() -> list[dict]:
    corpus = store.list_documents()
    return [case_record(document, corpus) for document in corpus]


@app.get("/api/cases/{document_id}")
def get_case(document_id: str) -> dict:
    corpus = store.list_documents()
    document = next((item for item in corpus if str(item.get("id", "")) == document_id), None)
    if document is None:
        raise HTTPException(status_code=404, detail="Case not found.")
    result = case_record(document, corpus)
    record_document_view(document_id, result["caseName"], "Uploaded corpus")
    return result


@app.get("/api/cases/{document_id}/similar")
def similar_cases(document_id: str) -> list[dict]:
    corpus = store.list_documents()
    source = next((item for item in corpus if str(item.get("id", "")) == document_id), None)
    if source is None:
        if not legal_source_provider.configured:
            raise HTTPException(status_code=404, detail="Case not found in the uploaded corpus.")
        try:
            source_case = legal_source_provider.get_case(document_id)
            related_cases = legal_source_provider.search(
                " ".join(part for part in (source_case["caseName"], source_case.get("citation", "")) if part),
                limit=20,
            )
        except LegalSourceError as exc:
            status_code = 404 if "HTTP 404" in str(exc) else 502
            raise HTTPException(status_code=status_code, detail=str(exc)) from exc
        return [
            {
                "caseId": item["id"],
                "caseName": item["caseName"],
                "court": item["court"],
                "similarity": None,
                "rank": item["providerRank"],
                "sharedIssues": [],
                "outcome": "Unlabeled",
                "sourceProvider": item["source"],
                "sourceUrl": item["sourceUrl"],
            }
            for item in related_cases
            if item["id"] != document_id
        ]
    candidates = [item for item in corpus if str(item.get("id", "")) != document_id]
    try:
        ranked = search_engine.search(str(source.get("text", "")), "hybrid", candidates)
    except Exception as exc:
        logger.exception("Similar case retrieval failed")
        raise HTTPException(status_code=503, detail="Similar-case retrieval is unavailable.") from exc
    source_tags = set(source.get("tags", []))
    return [
        {
            "caseId": item["caseId"],
            "caseName": item["caseName"],
            "court": item["court"],
            "similarity": item["relevanceScore"],
            "rank": None,
            "sharedIssues": sorted(source_tags & set(item["badges"])),
            "outcome": item["outcome"] if item["outcome"] in OUTCOME_LABELS else "Unlabeled",
            "sourceProvider": "Uploaded corpus",
            "sourceUrl": f"/cases/{item['caseId']}",
        }
        for item in ranked
    ]


@app.get("/api/documents/{document_id}")
def get_document(document_id: str) -> dict:
    document = store.get_document(document_id)
    if document is None:
        raise HTTPException(status_code=404, detail="Document not found.")
    return document


@app.delete("/api/documents/{document_id}")
def delete_document(document_id: str) -> dict[str, str]:
    if not store.delete_document(document_id):
        raise HTTPException(status_code=404, detail="Document not found.")
    return {"id": document_id, "status": "deleted"}


def _normalize_document_text(text: str) -> str:
    return re.sub(r"\n{3,}", "\n\n", text).strip()


def extract_text_with_pages(filename: str, content: bytes) -> tuple[str, list[dict[str, int]]]:
    suffix = Path(filename).suffix.lower()
    if suffix == ".pdf":
        reader = PdfReader(io.BytesIO(content))
        page_texts = [_normalize_document_text(page.extract_text() or "") for page in reader.pages]
        parts: list[str] = []
        page_ranges: list[dict[str, int]] = []
        offset = 0
        for page_number, page_text in enumerate(page_texts, start=1):
            if parts:
                parts.append("\n\n")
                offset += 2
            start = offset
            parts.append(page_text)
            offset += len(page_text)
            page_ranges.append({"page": page_number, "start": start, "end": offset})
        text = "".join(parts)
    elif suffix in {".txt", ".md", ".text"}:
        text = _normalize_document_text(content.decode("utf-8", errors="replace"))
        page_ranges = []
    else:
        raise HTTPException(status_code=415, detail="Upload a searchable PDF, TXT, or Markdown document.")
    if not text:
        raise HTTPException(status_code=422, detail="No searchable text could be extracted from this document.")
    return text, page_ranges


def extract_text(filename: str, content: bytes) -> str:
    return extract_text_with_pages(filename, content)[0]


def chunk_text_with_metadata(
    text: str,
    page_ranges: list[dict[str, int]] | None = None,
    chunk_size: int = 1200,
    overlap: int = 150,
) -> tuple[list[str], list[dict[str, int | None]]]:
    chunks: list[str] = []
    metadata: list[dict[str, int | None]] = []
    paragraph_starts = paragraph_offsets(text)
    start = 0
    while start < len(text):
        end = min(start + chunk_size, len(text))
        if end < len(text):
            boundary = text.rfind(" ", start, end)
            if boundary > start:
                end = boundary
        raw_chunk = text[start:end]
        chunk = raw_chunk.strip()
        if chunk:
            chunks.append(chunk)
            content_start = start + len(raw_chunk) - len(raw_chunk.lstrip())
            content_end = content_start + len(chunk)
            page = next(
                (
                    item["page"] for item in page_ranges or []
                    if item["start"] <= content_start < item["end"]
                ),
                None,
            )
            overlapping_paragraph = next(
                (
                    position for position in paragraph_starts
                    if content_start <= position < content_end
                ),
                None,
            )
            if overlapping_paragraph is None:
                overlapping_paragraph = next(
                    (
                        position for position in reversed(paragraph_starts)
                        if position <= content_start
                    ),
                    None,
                )
            metadata.append({
                "start": content_start,
                "end": content_end,
                "page": page,
                "paragraph": (
                    paragraph_starts.index(overlapping_paragraph) + 1
                    if overlapping_paragraph is not None else None
                ),
            })
        if end >= len(text):
            break
        start = max(start + 1, end - overlap)
    return chunks, metadata


def chunk_text(text: str, chunk_size: int = 1200, overlap: int = 150) -> list[str]:
    return chunk_text_with_metadata(text, chunk_size=chunk_size, overlap=overlap)[0]


def extract_citations(text: str) -> list[str]:
    citation_pattern = re.compile(
        r"\(\d{4}\)\s+\d+\s+[A-Z][A-Za-z.]*\s+\d+|\[\d{4}\]\s+[A-Z]{2,}\s+\d+|\bAIR\s+\d{4}\s+[A-Z]+\s+\d+"
    )
    return list(dict.fromkeys(match.group(0).strip() for match in citation_pattern.finditer(text)))


@app.post("/api/documents/upload", status_code=201)
async def upload_document(
    file: UploadFile = File(...),
    case_name: str | None = Form(default=None, alias="caseName"),
    court: str = Form(default="Unspecified"),
    citation: str = Form(default=""),
    document_date: date | None = Form(default=None, alias="date"),
    outcome: str | None = Form(default=None),
) -> dict[str, str]:
    content = await file.read(25 * 1024 * 1024 + 1)
    if len(content) > 25 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="Documents must be 25 MB or smaller.")
    filename = file.filename or "document.txt"
    text, page_ranges = extract_text_with_pages(filename, content)
    if outcome and outcome not in OUTCOME_LABELS:
        raise HTTPException(status_code=422, detail="Choose a valid recorded case outcome.")
    chunks, chunk_metadata = chunk_text_with_metadata(text, page_ranges)
    citations = extract_citations(text)
    document = {
        "id": str(uuid.uuid4()),
        "caseName": case_name.strip() if case_name and case_name.strip() else Path(filename).stem,
        "court": court.strip() or "Unspecified",
        "date": (document_date or date.today()).isoformat(),
        "citation": citation.strip(),
        "text": text,
        "tags": [],
        "chunks": chunks,
        "chunkMetadata": chunk_metadata,
        "pageRanges": page_ranges,
        "chunkCount": len(chunks),
        "citations": citations,
        "outcome": outcome or "Relevant",
        "citationCount": len(citations),
        "processingStatus": "processed",
    }
    try:
        store.save_upload(document, filename, content)
    except Exception as exc:
        logger.exception("Could not store uploaded legal document")
        raise HTTPException(status_code=503, detail="Document storage is unavailable.") from exc
    return {
        "id": document["id"],
        "fileName": filename,
        "status": "processed",
        "message": "Text extracted and chunks stored. Vector embeddings are built on first semantic or hybrid search.",
    }
