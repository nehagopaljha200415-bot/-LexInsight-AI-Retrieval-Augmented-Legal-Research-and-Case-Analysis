# LexInsight API

Run the API from the repository root:

```powershell
backend\.venv\Scripts\python.exe -m uvicorn main:app --app-dir backend --reload --port 8000
```

Run the Next.js frontend from the repository root with `pnpm dev`. The API client defaults to `http://localhost:8000`; override it with `NEXT_PUBLIC_API_BASE_URL` when the backend runs elsewhere.

With no `MONGODB_URI`, development uses a persistent JSON document store in `backend/data/`. A fresh store is empty; uploaded files and document records persist there across restarts. Set `MONGODB_URI` to use MongoDB instead. Mongo stores document metadata in the configured collection and original uploads in GridFS.

| Variable | Default | Purpose |
| --- | --- | --- |
| `MONGODB_URI` | unset | MongoDB connection string; enables MongoDB and GridFS storage |
| `MONGODB_DATABASE` | `lexinsight` | MongoDB database |
| `MONGODB_COLLECTION` | `legal_documents` | Document metadata collection |
| `VECTOR_BACKEND` | `faiss` | Select `faiss` or `qdrant` |
| `QDRANT_URL` | unset | Remote Qdrant URL; without it, Qdrant uses local persistent storage |
| `QDRANT_API_KEY` | unset | Optional remote Qdrant API key |
| `EMBEDDING_MODEL` | `BAAI/bge-small-en-v1.5` | FastEmbed sentence embedding model |
| `MIN_SEMANTIC_SCORE` | `0.65` | Minimum cosine similarity for semantic-only candidates |
| `INDIANKANOON_API_TOKEN` | unset | Authorized Indian Kanoon API token; the provider is disabled when unset |
| `INDIANKANOON_API_BASE_URL` | `https://api.indiankanoon.org` | Indian Kanoon API base URL |

Copy `backend/.env.example` to `backend/.env`, add a token only if your account is authorized for API access, and restart the backend. The backend loads that ignored local file without overriding environment variables already set by the host. `GET /api/health` reports whether a legal source is configured; it never returns credentials. Review the provider's current terms and prepaid API conditions before use.

The first semantic or hybrid request downloads the configured FastEmbed model. FAISS builds a normalized inner-product index from the active document corpus. Qdrant stores normalized vectors and document IDs; document metadata and originals remain in MongoDB/GridFS. Keyword requests use BM25 without loading the embedding model.

`POST /api/documents/upload` accepts searchable PDF, TXT, and Markdown files up to 25 MB. PDF uploads require embedded text; scanned documents need OCR before upload. Optional multipart fields are `caseName`, `court`, `citation`, `date`, and an observed `outcome`. Ingestion cleans extracted text, creates overlapping passage chunks, records PDF page positions and paragraph positions based on blank-line-delimited text blocks when available, extracts common reporter citations, stores metadata, and makes chunks available to the vector index. Markdown headings are not counted as evidence paragraphs. Plain-text uploads have paragraph positions but no page numbers. `GET /api/documents`, `GET /api/documents/{id}`, and `DELETE /api/documents/{id}` manage the corpus.

Search with `POST /api/search` and JSON such as `{"query":"breach of contract","searchType":"hybrid"}`. The response contains ranked uploaded-document metadata, a query-matched evidence snippet, lexical and semantic scores, and a combined relevance score. Court, year, minimum-relevance, and result-limit filters are applied server-side. `GET /api/cases` and `GET /api/cases/{id}` expose case-shaped views of uploaded documents; similar-case and extracted-citation links resolve only against the uploaded corpus.

`GET /api/dashboard` reports counts from the active corpus and the current process's search-query count. `GET /api/pipeline` reports stored ingestion artifacts and whether the vector index has been built. `GET /api/history` returns the latest persisted searches and opened source documents; the local JSON backend stores activity in `backend/data/activity.json`, while MongoDB uses a separate activity collection. Embeddings are created lazily on the first semantic or hybrid search.

## External Legal Sources

`POST /api/legal/search` searches the configured Indian Kanoon API and the uploaded corpus. Every hit identifies its provider and source URL. External results retain provider ranking; the BM25/vector relevance score is shown only for uploaded-corpus matches. Search requests are recorded in research history. When no source returns a match, the response message is `No relevant legal authority found.`

`GET /api/legal/section?query=Section%2023%20Indian%20Contract%20Act` routes provision queries through the same authorized source search and returns the parsed provision/Act query plus sourced authorities. It does not synthesize statute text from a search snippet. `GET /api/legal/case/{case_id}` retrieves uploaded or configured-provider case details, and `GET /api/legal/citations/{case_id}` returns source-provided citation relationships.

`POST /api/legal/analyze` uses the same retrieval path and returns only verbatim passages with source metadata, available page/paragraph coordinates, parsed query entities, and citation references. Query parsing is heuristic and does not resolve ambiguous case/Act names. Its confidence is an uncalibrated retrieval/evidence heuristic, not a legal-outcome probability. Generative synthesis, substantive conflict detection, and independent citation verification in this analysis flow are **NOT IMPLEMENTED**.

The Indian Kanoon API requires an authorized account/token and is prepaid. Direct use of its results requires conspicuous attribution; LexInsight displays the provider's supplied attribution graphic when those results are returned. Set `INDIANKANOON_API_TOKEN` in the backend process environment; never commit the token. See the [API documentation](https://api.indiankanoon.org/documentation/) and [API terms](https://api.indiankanoon.org/terms/) for current access and pricing conditions.

### Retrieval evaluation

`backend/evaluate_retrieval.py` scores live authorized-source results against manually judged authority IDs in a local JSON Lines file. Do not include case text; use source document IDs and labels you are permitted to retain. Example record (replace IDs with judgments independently reviewed under your source license):

```json
{"query":"Section 23 Indian Contract Act","relevant_case_ids":["<verified-source-document-id>"],"expected_query_understanding":{"section":"23","act":"Indian Contract Act"},"expected_evidence":[{"case_id":"<verified-source-document-id>","page":4,"paragraph":12}]}
```

Start the backend after configuring `backend/.env`, create your labeled file outside version control, and run:

```powershell
backend\.venv\Scripts\python.exe backend\evaluate_retrieval.py C:\path\to\authorized-judgments.jsonl --k 10
```

The report includes Recall@k, mean reciprocal rank, query-understanding exact-match accuracy, and evidence page/paragraph accuracy where gold coordinates are provided. Uploaded-corpus results are excluded from the authority ranking metrics. No benchmark labels or legal authorities are shipped with the project; evaluation requires a source-authorized, independently reviewed gold set.

IndiaCode's published [terms of use](https://indiacode.gov.in/info/term-of-use) prohibit automated access without express written permission, and its [copyright policy](https://indiacode.gov.in/info/copyright-policy) restricts automated extraction and API use. This project does not scrape IndiaCode. A permitted official statute API/provider can be added behind the legal-source adapter after authorization is obtained.

## Outcome analysis

When uploading a judgment, optionally include an `outcome` field with one of `Allowed`, `Dismissed`, `Partly Allowed`, or `Remanded`. Unlabeled documents remain searchable but are excluded from outcome analysis. The initial corpus contains no bundled judgments.

`POST /api/outcome/predict` accepts `facts`, `legalIssue`, and optional `court`, `asOf`, and `limit` fields. It retrieves matching labeled judgments and returns their outcome frequencies, the matching precedents and a 95% Wilson interval for the most frequent outcome. If no labeled precedents match, the API returns HTTP 422 rather than inventing a prediction.

`POST /api/citation/verify` accepts a `claim` and source `caseId`. It checks normalized exact text and content-word overlap in the selected document. “Supported” means exact text match only; partial overlap is not entailment verification.

Outcome analysis is a descriptive baseline, not a trained or calibrated legal prediction model. Its sample-size evidence/uncertainty bands are heuristics; the interval describes sampling uncertainty and does not establish calibration, causality, or a likely result for an individual case. A research evaluation should add a sufficiently large labeled dataset, use held-out or temporal splits, and report calibration and discrimination metrics before making predictive claims.