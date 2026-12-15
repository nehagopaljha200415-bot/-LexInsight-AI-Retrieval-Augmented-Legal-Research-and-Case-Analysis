# Local retrieval evaluation data

Place your manually reviewed JSON Lines evaluation file here as `judgments.jsonl`.
The `.jsonl` files in this directory are ignored by Git so licensed labels and
private evaluation data are not committed.

Each non-empty line must be one JSON object with a search `query` and a
non-empty `relevant_case_ids` array containing source document IDs you have
independently verified. Optional `expected_query_understanding` and
`expected_evidence` fields enable query parsing and page/paragraph accuracy
checks. Do not include judgment text or other source content unless your
provider's terms expressly permit it.

Run the evaluator from the repository root after configuring the authorized
source in `backend/.env` and starting the API:

```powershell
backend\.venv\Scripts\python.exe backend\evaluate_retrieval.py backend\evaluation\judgments.jsonl --k 10
```

The evaluation file starts empty. No case IDs, relevance labels, or legal
authorities are supplied by this project.
