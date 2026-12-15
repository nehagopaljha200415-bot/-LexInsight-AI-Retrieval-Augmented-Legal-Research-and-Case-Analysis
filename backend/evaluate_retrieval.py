from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path
from typing import Any, Callable
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

from config import load_backend_environment

load_backend_environment()


SearchFunction = Callable[[str, int], dict[str, Any]]


def load_judgments(path: Path) -> list[dict[str, Any]]:
    judgments: list[dict[str, Any]] = []
    try:
        with path.open(encoding="utf-8") as input_file:
            for line_number, line in enumerate(input_file, start=1):
                if not line.strip():
                    continue
                try:
                    judgment = json.loads(line)
                except json.JSONDecodeError as exc:
                    raise ValueError(f"Invalid JSON on line {line_number}: {exc.msg}.") from exc
                if not isinstance(judgment, dict):
                    raise ValueError(f"Line {line_number} must contain a JSON object.")
                query = judgment.get("query")
                relevant_ids = judgment.get("relevant_case_ids")
                if not isinstance(query, str) or not query.strip():
                    raise ValueError(f"Line {line_number} needs a non-empty query.")
                if (
                    not isinstance(relevant_ids, list)
                    or not relevant_ids
                    or any(not isinstance(item, (str, int)) for item in relevant_ids)
                ):
                    raise ValueError(
                        f"Line {line_number} needs non-empty, manually verified relevant_case_ids."
                    )
                judgments.append({
                    **judgment,
                    "query": query.strip(),
                    "relevant_case_ids": {str(item) for item in relevant_ids},
                })
    except OSError as exc:
        raise ValueError(f"Could not read the judgments file: {exc}") from exc
    if not judgments:
        raise ValueError("The judgments file contains no evaluation queries.")
    return judgments


def evaluate_judgments(
    judgments: list[dict[str, Any]],
    search: SearchFunction,
    k: int = 10,
) -> dict[str, Any]:
    if k < 1:
        raise ValueError("k must be at least 1.")

    recall_scores: list[float] = []
    reciprocal_ranks: list[float] = []
    location_checks = 0
    location_matches = 0
    query_field_checks = 0
    query_field_matches = 0

    for judgment in judgments:
        response = search(judgment["query"], k)
        hits = [
            result
            for result in response.get("results", [])
            if result.get("sourceProvider") != "Uploaded corpus"
        ][:k]
        relevant_ids = {str(item) for item in judgment["relevant_case_ids"]}
        hit_ids = [str(hit.get("caseId", "")) for hit in hits]
        relevant_ranks = [
            rank for rank, case_id in enumerate(hit_ids, start=1)
            if case_id in relevant_ids
        ]
        recall_scores.append(len(set(hit_ids) & relevant_ids) / len(relevant_ids))
        reciprocal_ranks.append(1 / relevant_ranks[0] if relevant_ranks else 0.0)

        expected_understanding = judgment.get("expected_query_understanding", {})
        if not isinstance(expected_understanding, dict):
            raise ValueError("expected_query_understanding must be a JSON object.")
        actual_understanding = response.get("queryUnderstanding", {})
        for field, expected_value in expected_understanding.items():
            query_field_checks += 1
            if actual_understanding.get(field) == expected_value:
                query_field_matches += 1

        expected_locations = judgment.get("expected_evidence", [])
        if not isinstance(expected_locations, list):
            raise ValueError("expected_evidence must be a JSON array.")
        hit_by_id = {str(hit.get("caseId", "")): hit for hit in hits}
        for expected in expected_locations:
            if not isinstance(expected, dict) or "case_id" not in expected:
                raise ValueError("Each expected_evidence item needs a case_id.")
            result = hit_by_id.get(str(expected["case_id"]))
            for field in ("page", "paragraph"):
                if field not in expected:
                    continue
                location_checks += 1
                if result is not None and result.get(field) == expected[field]:
                    location_matches += 1

    count = len(judgments)
    return {
        "queries": count,
        "k": k,
        "recallAtK": round(sum(recall_scores) / count, 4),
        "meanReciprocalRankAtK": round(sum(reciprocal_ranks) / count, 4),
        "queryUnderstandingAccuracy": (
            round(query_field_matches / query_field_checks, 4)
            if query_field_checks else None
        ),
        "queryUnderstandingChecks": query_field_checks,
        "evidenceLocationAccuracy": (
            round(location_matches / location_checks, 4)
            if location_checks else None
        ),
        "evidenceLocationChecks": location_checks,
    }


def _api_search(api_url: str, query: str, limit: int) -> dict[str, Any]:
    payload = json.dumps({"query": query, "mode": "hybrid", "limit": limit}).encode("utf-8")
    request = Request(
        f"{api_url.rstrip('/')}/api/legal/search",
        data=payload,
        headers={"Content-Type": "application/json", "Accept": "application/json"},
        method="POST",
    )
    try:
        with urlopen(request, timeout=30) as response:
            result = json.loads(response.read().decode("utf-8"))
    except HTTPError as exc:
        raise RuntimeError(f"Legal search API returned HTTP {exc.code}.") from exc
    except (TimeoutError, URLError) as exc:
        raise RuntimeError("Could not reach the configured LexInsight API.") from exc
    except (UnicodeDecodeError, json.JSONDecodeError) as exc:
        raise RuntimeError("The LexInsight API returned invalid JSON.") from exc
    if not isinstance(result, dict) or not isinstance(result.get("results"), list):
        raise RuntimeError("The LexInsight API returned an unexpected search response.")
    if result.get("providerStatus") != "available":
        raise RuntimeError(
            "The configured legal-source provider is not available. Check backend/.env "
            "and the provider account's authorization before evaluating."
        )
    return result


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Evaluate retrieval against manually judged authorities from an authorized source."
    )
    parser.add_argument("judgments", type=Path, help="Local JSON Lines file with manually checked relevance labels.")
    parser.add_argument("--api-url", default="http://localhost:8000", help="LexInsight API base URL.")
    parser.add_argument("--k", type=int, default=10, help="Ranking cutoff (default: 10).")
    args = parser.parse_args()

    try:
        judgments = load_judgments(args.judgments)
        report = evaluate_judgments(
            judgments,
            lambda query, limit: _api_search(args.api_url, query, limit),
            k=args.k,
        )
    except (ValueError, RuntimeError) as exc:
        print(f"Evaluation failed: {exc}", file=sys.stderr)
        return 1
    print(json.dumps(report, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
