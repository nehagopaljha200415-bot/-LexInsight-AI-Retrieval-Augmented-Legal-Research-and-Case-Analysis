<<<<<<< HEAD
# LexInsight AI

LexInsight AI is a legal research application for searching an uploaded case
corpus, reviewing source-linked evidence, and exploring citations and labeled
case outcomes. It includes a Next.js web interface and a FastAPI backend.

> **Research tool, not legal advice.** Search ranking and outcome summaries are
> informational and require independent verification. Outcome analysis is a
> descriptive baseline, not a trained or calibrated prediction model. Citation
> text-overlap checks do not establish legal entailment.

## Features

- Search uploaded judgments with keyword, semantic, or hybrid retrieval.
- Review matching evidence with source and page/paragraph coordinates when
  available.
- Browse documents, case-shaped records, citation relationships, and research
  history.
- Explore outcome frequencies for labeled judgments, with uncertainty
  information.
- Optionally query the authorized Indian Kanoon API through the legal-source
  adapter.

## Project layout

- `app/`, `components/`, and `lib/`: Next.js frontend.
- `backend/`: FastAPI API, document ingestion, retrieval, and storage.
- `backend/README.md`: backend configuration and API details.
- `CHAPTER_3_SYSTEM_DESIGN.md`: system design notes.

Runtime uploads, extracted case text, local activity, environment files, and
local evaluation labels are intentionally excluded from version control. Add
only material you are authorized to redistribute.

## Requirements

- Node.js 20.9 or later.
- pnpm 12.3.4 (specified in `package.json`).
- Python 3.10 or later for the backend.

## Run locally

Install frontend dependencies and start the web app:

```powershell
pnpm install
pnpm dev
```

In another terminal, install and start the API:

```powershell
python -m venv backend\.venv
backend\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt
backend\.venv\Scripts\python.exe -m uvicorn main:app --app-dir backend --reload --port 8000
```

The frontend API client defaults to `http://localhost:8000`. To use another
backend URL, set `NEXT_PUBLIC_API_BASE_URL` before starting Next.js.

The backend uses a persistent JSON document store in `backend/data/` when
`MONGODB_URI` is unset. Configure optional providers and storage using
`backend/.env.example`; copy it to `backend/.env` and add only credentials for
services you are authorized to access. Never commit secrets or uploaded
documents.

For API endpoints, storage options, legal-source terms, and retrieval
limitations, see [`backend/README.md`](backend/README.md).

## Data and legal-source considerations

This repository does not include uploaded judgments, extracted document
records, activity history, or evaluation labels. Before adding any legal
material, confirm that you have the right to redistribute it. External-source
access must comply with the provider's current terms and attribution
requirements. The Indian Kanoon integration is disabled unless configured
with an authorized API token.

## License

No license is currently specified. Unless a license is added, all rights are
reserved; do not assume the code or bundled assets may be reused or
redistributed.
=======
# -LexInsight-AI-Retrieval-Augmented-Legal-Research-and-Case-Analysis
AI-assisted legal research platform using BM25, semantic search, and hybrid retrieval to find relevant passages from legal documents.
>>>>>>> a224afd985e1686981e49c53a62a3fe24f493744
