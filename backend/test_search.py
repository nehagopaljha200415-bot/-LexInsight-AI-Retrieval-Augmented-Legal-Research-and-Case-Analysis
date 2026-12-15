from __future__ import annotations

import io
import json
import os
import tempfile
import unittest
from copy import deepcopy
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

import numpy as np
from fastapi.testclient import TestClient

from config import load_backend_environment
from evaluate_retrieval import evaluate_judgments, load_judgments
import main
from legal_sources import IndianKanoonProvider, LegalSourceError
from query_understanding import understand_legal_query
from retrieval import SearchEngine, bm25_scores, evidence_location, paragraph_offsets, tokenize
from storage import FileDocumentStore

TEST_DOCUMENTS = [
    {
        "id": "DOC-CONTRACT-1",
        "caseName": "Contract Judgment One",
        "court": "Court of Exchequer",
        "date": "1854-02-23",
        "citation": "TEST CONTRACT 1",
        "text": "The court considered breach of contract and damages arising naturally from the breach.",
        "tags": ["contract", "breach", "damages"],
        "citationCount": 0,
        "outcome": "Relevant",
    },
    {
        "id": "DOC-CONTRACT-2",
        "caseName": "Contract Judgment Two",
        "court": "High Court",
        "date": "2003-04-17",
        "citation": "TEST CONTRACT 2",
        "text": "The judgment addresses contractual breach, damages, and arbitration.",
        "tags": ["contract", "breach", "damages", "arbitration"],
        "citationCount": 0,
        "outcome": "Relevant",
    },
    {
        "id": "DOC-PRIVACY-1",
        "caseName": "Privacy Judgment",
        "court": "Supreme Court",
        "date": "2017-08-24",
        "citation": "TEST PRIVACY 1",
        "text": "The Supreme Court recognized privacy as a fundamental right protected by Article 21 and personal liberty.",
        "tags": ["privacy", "article 21", "liberty"],
        "citationCount": 0,
        "outcome": "Relevant",
    },
    {
        "id": "DOC-ARBITRATION-1",
        "caseName": "Arbitration Judgment One",
        "court": "Supreme Court",
        "date": "2014-02-14",
        "citation": "TEST ARBITRATION 1",
        "text": "The court examined whether parties formed a valid arbitration agreement.",
        "tags": ["arbitration", "agreement"],
        "citationCount": 0,
        "outcome": "Relevant",
    },
    {
        "id": "DOC-ARBITRATION-2",
        "caseName": "Arbitration Judgment Two",
        "court": "Supreme Court",
        "date": "2020-12-14",
        "citation": "TEST ARBITRATION 2",
        "text": "The referral court reviews whether a valid arbitration agreement exists.",
        "tags": ["arbitration", "agreement", "referral"],
        "citationCount": 0,
        "outcome": "Relevant",
    },
]


class TopicEncoder:
    topics = (
        {"contract", "breach", "damages"},
        {"privacy", "article", "21", "liberty"},
        {"arbitration", "agreement", "referral"},
    )

    def encode(self, texts: list[str]) -> np.ndarray:
        vectors = []
        for text in texts:
            terms = set(tokenize(text))
            vectors.append([float(bool(terms & topic)) for topic in self.topics])
        return np.asarray(vectors, dtype=np.float32)


class LegalSourceProviderTests(unittest.TestCase):
    def test_search_uses_query_token_and_returns_source_links(self) -> None:
        payload = {
            "docs": [{
                "tid": 12345,
                "title": "Example judgment",
                "docsource": "Supreme Court of India",
                "date": "2024-02-10",
                "cite": "2024 Example 1",
                "headline": "<b>Section 23</b> of the Act was considered.",
            }],
        }
        provider = IndianKanoonProvider(token="test-token")
        with patch("legal_sources.urlopen", return_value=io.BytesIO(json.dumps(payload).encode())) as open_url:
            results = provider.search("Section 23 Indian Contract Act")

        request = open_url.call_args.args[0]
        self.assertIn("Section+23+Indian+Contract+Act", request.full_url)
        self.assertEqual(request.get_header("Authorization"), "Token test-token")
        self.assertEqual(results[0]["sourceUrl"], "https://indiankanoon.org/doc/12345/")
        self.assertIn("Section 23", results[0]["passage"])

    def test_case_record_falls_back_to_source_text_when_summary_is_blank(self) -> None:
        case = main.case_record(
            {
                "id": "DOC-SUMMARY-1",
                "text": "The court considered the appeal. The judgment followed.",
                "summary": "",
            },
            [],
        )

        self.assertEqual(case["summary"], "The court considered the appeal.")

    def test_case_response_parses_source_text_and_citations(self) -> None:
        payload = {
            "tid": 99,
            "title": "Example case",
            "docsource": "High Court",
            "doc": "<p>Facts and <b>holding</b>.</p><script>discard()</script>",
            "citeList": [{"tid": 10}],
            "citedbyList": [{"tid": 20}],
        }
        provider = IndianKanoonProvider(token="test-token")
        with patch("legal_sources.urlopen", return_value=io.BytesIO(json.dumps(payload).encode())):
            case = provider.get_case("99")

        self.assertEqual(case["id"], "99")
        self.assertEqual(case["text"], "Facts and holding.")
        self.assertEqual(case["citations"], [{"tid": 10}])
        self.assertEqual(case["citedBy"], [{"tid": 20}])

    def test_provider_requires_an_authorized_token(self) -> None:
        provider = IndianKanoonProvider(token="")
        with self.assertRaisesRegex(LegalSourceError, "not configured"):
            provider.search("Article 21 right to privacy")

    def test_provider_strips_whitespace_from_environment_values(self) -> None:
        with patch.dict(
            "os.environ",
            {
                "INDIANKANOON_API_TOKEN": "  test-token  ",
                "INDIANKANOON_API_BASE_URL": " https://api.indiankanoon.org/ ",
            },
            clear=False,
        ):
            provider = IndianKanoonProvider()

        self.assertEqual(provider.token, "test-token")
        self.assertEqual(provider.base_url, "https://api.indiankanoon.org")


class SearchEngineTests(unittest.TestCase):
    def setUp(self) -> None:
        self.documents = deepcopy(TEST_DOCUMENTS)
        self.engine = SearchEngine(embedder=TopicEncoder())

    def test_keyword_queries_return_distinct_case_groups(self) -> None:
        contract = self.engine.search("breach of contract", "keyword", self.documents)
        privacy = self.engine.search("Article 21 privacy", "keyword", self.documents)
        arbitration = self.engine.search("arbitration agreement", "keyword", self.documents)

        self.assertEqual(contract[0]["caseId"], "DOC-CONTRACT-1")
        self.assertEqual(privacy[0]["caseId"], "DOC-PRIVACY-1")
        arbitration_ids = {result["caseId"] for result in arbitration}
        self.assertIn("DOC-ARBITRATION-1", arbitration_ids)
        self.assertIn("DOC-ARBITRATION-2", arbitration_ids)
        self.assertNotIn("DOC-PRIVACY-1", arbitration_ids)
        self.assertNotEqual(
            {result["caseId"] for result in contract},
            {result["caseId"] for result in privacy},
        )

    def test_semantic_hybrid_and_cached_searches_return_scores_and_evidence(self) -> None:
        contract = self.engine.search("breach of contract", "hybrid", self.documents)
        privacy = self.engine.search("Article 21 privacy", "semantic", self.documents)

        self.assertEqual(contract[0]["caseId"], "DOC-CONTRACT-1")
        self.assertEqual(privacy[0]["caseId"], "DOC-PRIVACY-1")
        self.assertIn("breach of contract", contract[0]["passage"])
        self.assertIn("relevanceScore", contract[0])
        self.assertIn("semanticSimilarity", contract[0]["explanation"])

    def test_keyword_mode_does_not_initialize_embedding_model(self) -> None:
        class UnavailableEncoder:
            def encode(self, _: list[str]) -> np.ndarray:
                raise AssertionError("Keyword search must not request embeddings.")

        engine = SearchEngine(embedder=UnavailableEncoder())
        results = engine.search("breach of contract", "keyword", self.documents)

        self.assertEqual(results[0]["caseId"], "DOC-CONTRACT-1")

    def test_semantic_index_matches_stored_chunks(self) -> None:
        documents = [{
            "id": "DOC-CHUNKED",
            "caseName": "Chunked judgment",
            "text": "General judgment text.",
            "chunks": ["A passage about procedure.", "Privacy is protected by Article 21."],
        }]

        results = self.engine.search("privacy", "semantic", documents)

        self.assertEqual([result["caseId"] for result in results], ["DOC-CHUNKED"])

    def test_evidence_location_uses_exact_paragraph_and_page_offsets(self) -> None:
        text = "First paragraph.\n\nSecond paragraph about privacy."
        passage = "Second paragraph about privacy."
        metadata = [{"start": 0, "end": len(text), "page": 1, "paragraph": 1}]
        second_page_start = text.index("Second")

        location = evidence_location(
            text,
            passage,
            metadata,
            [
                {"page": 1, "start": 0, "end": second_page_start},
                {"page": 2, "start": second_page_start, "end": len(text)},
            ],
        )

        self.assertEqual(location, {"page": 2, "paragraph": 2})

    def test_markdown_heading_is_not_counted_as_an_evidence_paragraph(self) -> None:
        text = "# Overview\n\nIntroductory material.\ncontinued on the next line.\n\n# Holding\n\nRelevant passage."

        self.assertEqual(
            paragraph_offsets(text),
            [text.index("Introductory"), text.index("Relevant passage")],
        )
        self.assertEqual(
            evidence_location(text, "Relevant passage.", [], [])["paragraph"],
            2,
        )


class QueryUnderstandingTests(unittest.TestCase):
    def test_detects_act_and_section(self) -> None:
        understood = understand_legal_query("Section 23 Indian Contract Act")

        self.assertEqual(understood["act"], "Indian Contract Act")
        self.assertEqual(understood["section"], "23")
        self.assertIsNone(understood["article"])
        self.assertIn("contract", understood["keywords"])
        self.assertNotIn("of", understood["keywords"])

    def test_recognizes_common_provision_and_instrument_spellings(self) -> None:
        cases = (
            ("Sec. 23 of the Indian Contract Act, 1872", "23", None, "Indian Contract Act"),
            ("s. 138 Negotiable Instruments Act 1881", "138", None, "Negotiable Instruments Act"),
            ("Article 21 of the Constitution of India - right to privacy", None, "21", "Constitution of India"),
            ("Section 10(2) Code of Civil Procedure", "10(2)", None, "Code of Civil Procedure"),
        )
        for query, section, article, act in cases:
            with self.subTest(query=query):
                understood = understand_legal_query(query)
                self.assertEqual(understood["section"], section)
                self.assertEqual(understood["article"], article)
                self.assertEqual(understood["act"], act)

    def test_detects_article_and_topic(self) -> None:
        understood = understand_legal_query("Article 21 right to privacy")

        self.assertEqual(understood["article"], "21")
        self.assertEqual(understood["legalTopic"], "right to privacy")

    def test_detects_case_name_and_keeps_query_keywords(self) -> None:
        understood = understand_legal_query("Kesavananda Bharati v State of Kerala basic structure")

        self.assertEqual(understood["caseName"], "Kesavananda Bharati v State of Kerala")
        self.assertEqual(understood["legalTopic"], "basic structure")
        self.assertIn("kerala", understood["keywords"])

    def test_topic_queries_without_provisions_are_kept(self) -> None:
        for query in ("bail economic offences", "breach of contract", "specific performance"):
            with self.subTest(query=query):
                understood = understand_legal_query(query)
                self.assertEqual(understood["legalTopic"], query)
                self.assertIsNone(understood["act"])
                self.assertIsNone(understood["section"])

    def test_pdf_text_extraction_preserves_page_ranges(self) -> None:
        fake_reader = SimpleNamespace(
            pages=[
                SimpleNamespace(extract_text=lambda: "First page authority."),
                SimpleNamespace(extract_text=lambda: "Second page holding."),
            ],
        )
        with patch("main.PdfReader", return_value=fake_reader):
            text, page_ranges = main.extract_text_with_pages("judgment.pdf", b"not-read-by-mock")

        self.assertEqual(text, "First page authority.\n\nSecond page holding.")
        self.assertEqual(page_ranges, [
            {"page": 1, "start": 0, "end": 21},
            {"page": 2, "start": 23, "end": 43},
        ])

    def test_markdown_extraction_keeps_paragraph_breaks_without_claiming_pages(self) -> None:
        text, page_ranges = main.extract_text_with_pages(
            "judgment.md",
            b"# Background\n\nFirst paragraph.\ncontinued line.\n\n## Decision\n\nSecond paragraph.",
        )
        chunks, metadata = main.chunk_text_with_metadata(text, page_ranges)

        self.assertEqual(page_ranges, [])
        self.assertEqual(len(chunks), 1)
        self.assertEqual(metadata[0]["paragraph"], 1)
        self.assertIsNone(metadata[0]["page"])
        self.assertEqual(paragraph_offsets(text), [text.index("First paragraph"), text.index("Second paragraph")])


class RetrievalEvaluationTests(unittest.TestCase):
    def test_load_judgments_requires_manually_labeled_authorities(self) -> None:
        with tempfile.TemporaryDirectory() as temp_dir:
            judgments_path = Path(temp_dir) / "judgments.jsonl"
            judgments_path.write_text(
                json.dumps({"query": "Article 21 privacy", "relevant_case_ids": ["source-id"]}) + "\n",
                encoding="utf-8",
            )

            judgments = load_judgments(judgments_path)

        self.assertEqual(judgments[0]["relevant_case_ids"], {"source-id"})

    def test_load_judgments_rejects_missing_relevance_labels(self) -> None:
        with tempfile.TemporaryDirectory() as temp_dir:
            judgments_path = Path(temp_dir) / "judgments.jsonl"
            judgments_path.write_text(
                json.dumps({"query": "Article 21 privacy", "relevant_case_ids": []}) + "\n",
                encoding="utf-8",
            )

            with self.assertRaisesRegex(ValueError, "manually verified"):
                load_judgments(judgments_path)

    def test_load_judgments_rejects_empty_template(self) -> None:
        with tempfile.TemporaryDirectory() as temp_dir:
            judgments_path = Path(temp_dir) / "judgments.jsonl"
            judgments_path.write_text("", encoding="utf-8")

            with self.assertRaisesRegex(ValueError, "no evaluation queries"):
                load_judgments(judgments_path)

    def test_evaluation_reports_recall_rank_entity_and_location_accuracy(self) -> None:
        judgments = [{
            "query": "Section 23 Indian Contract Act",
            "relevant_case_ids": {"authority-1", "authority-2"},
            "expected_query_understanding": {"section": "23", "act": "Indian Contract Act"},
            "expected_evidence": [
                {"case_id": "authority-1", "page": 3, "paragraph": 8},
            ],
        }]

        report = evaluate_judgments(
            judgments,
            lambda _query, _limit: {
                "queryUnderstanding": {"section": "23", "act": "Indian Contract Act"},
                "results": [
                    {"caseId": "corpus-case", "sourceProvider": "Uploaded corpus"},
                    {
                        "caseId": "authority-1",
                        "sourceProvider": "Indian Kanoon API",
                        "page": 3,
                        "paragraph": 8,
                    },
                ],
            },
            k=5,
        )

        self.assertEqual(report["recallAtK"], 0.5)
        self.assertEqual(report["meanReciprocalRankAtK"], 1.0)
        self.assertEqual(report["queryUnderstandingAccuracy"], 1.0)
        self.assertEqual(report["evidenceLocationAccuracy"], 1.0)
        self.assertEqual(report["evidenceLocationChecks"], 2)

    def test_api_search_rejects_an_unconfigured_source(self) -> None:
        with patch(
            "evaluate_retrieval.urlopen",
            return_value=io.BytesIO(json.dumps({
                "results": [],
                "providerStatus": "not_configured",
            }).encode()),
        ):
            with self.assertRaisesRegex(RuntimeError, "provider is not available"):
                from evaluate_retrieval import _api_search

                _api_search("http://localhost:8000", "privacy", 10)


class BackendConfigTests(unittest.TestCase):
    def test_backend_env_file_loads_without_overriding_host_environment(self) -> None:
        variable = "LEXINSIGHT_TEST_ENV_SETTING"
        with tempfile.TemporaryDirectory() as temp_dir:
            directory = Path(temp_dir)
            (directory / ".env").write_text(f"{variable}=from-file\n", encoding="utf-8")
            with (
                patch("config.BACKEND_DIRECTORY", directory),
                patch.dict(os.environ, {variable: "from-host"}),
            ):
                load_backend_environment()
                self.assertEqual(os.environ[variable], "from-host")

            with (
                patch("config.BACKEND_DIRECTORY", directory),
                patch.dict(os.environ, {variable: "host-placeholder"}),
            ):
                os.environ.pop(variable)
                load_backend_environment()
                self.assertEqual(os.environ[variable], "from-file")


class FileDocumentStoreTests(unittest.TestCase):
    def test_new_store_starts_empty_and_preserves_empty_corpus(self) -> None:
        with tempfile.TemporaryDirectory() as temp_dir:
            store = FileDocumentStore(Path(temp_dir))

            self.assertEqual(store.list_documents(), [])
            reopened_store = FileDocumentStore(Path(temp_dir))

            self.assertEqual(reopened_store.list_documents(), [])

    def test_activity_history_survives_store_reopen(self) -> None:
        with tempfile.TemporaryDirectory() as temp_dir:
            store = FileDocumentStore(Path(temp_dir))
            event = {"id": "event-1", "kind": "search", "query": "privacy", "occurredAt": "2026-09-29T00:00:00+00:00"}
            store.record_activity(event)

            reopened_store = FileDocumentStore(Path(temp_dir))

            self.assertEqual(reopened_store.list_activity(), [event])


class SearchApiTests(unittest.TestCase):
    def setUp(self) -> None:
        self.temporary_directory = tempfile.TemporaryDirectory()
        self.original_store = main.store
        self.original_engine = main.search_engine
        self.original_search_query_count = main.search_query_count
        self.original_legal_provider = main.legal_source_provider
        main.store = FileDocumentStore(Path(self.temporary_directory.name))
        main.store._write_documents(deepcopy(TEST_DOCUMENTS))
        main.search_engine = SearchEngine(embedder=TopicEncoder())
        main.search_query_count = 0
        main.legal_source_provider = IndianKanoonProvider(token="")
        self.client = TestClient(main.app)

    def tearDown(self) -> None:
        self.client.close()
        main.store = self.original_store
        main.search_engine = self.original_engine
        main.search_query_count = self.original_search_query_count
        main.legal_source_provider = self.original_legal_provider
        self.temporary_directory.cleanup()

    def test_legal_search_without_source_matches_returns_required_empty_message(self) -> None:
        main.store._write_documents([])

        response = self.client.post(
            "/api/legal/search",
            json={"query": "Section 23 Indian Contract Act", "mode": "hybrid"},
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["results"], [])
        self.assertEqual(response.json()["message"], "No relevant legal authority found.")
        self.assertEqual(response.json()["providerStatus"], "not_configured")
        self.assertEqual(response.json()["queryUnderstanding"]["section"], "23")
        self.assertEqual(response.json()["queryUnderstanding"]["act"], "Indian Contract Act")

    def test_legal_search_defaults_to_keyword_retrieval(self) -> None:
        with patch.object(main.search_engine, "search", wraps=main.search_engine.search) as search:
            response = self.client.post(
                "/api/legal/search",
                json={"query": "breach of contract"},
            )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(search.call_args.args[1], "keyword")

    def test_health_reports_provider_configuration_without_exposing_credentials(self) -> None:
        response = self.client.get("/api/health")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["legalSource"], "not_configured")
        self.assertNotIn("test-token", response.text)

    def test_legal_search_sends_the_actual_query_to_the_authorized_provider(self) -> None:
        main.legal_source_provider = IndianKanoonProvider(token="test-token")
        expected = [{
            "id": "provider-case-id",
            "caseName": "Provider result",
            "court": "Source court",
            "date": "2024-01-01",
            "citation": "Source citation",
            "passage": "Evidence returned by the provider.",
            "source": "Indian Kanoon API",
            "sourceUrl": "https://indiankanoon.org/doc/provider-case-id/",
            "providerRank": 1,
        }]
        with patch.object(main.legal_source_provider, "search", return_value=expected) as provider_search:
            response = self.client.post(
                "/api/legal/search",
                json={"query": "Section 138 Negotiable Instruments Act", "mode": "keyword"},
            )

        self.assertEqual(response.status_code, 200)
        provider_search.assert_called_once_with("Section 138 Negotiable Instruments Act", 10)
        self.assertEqual(response.json()["results"][0]["sourceUrl"], expected[0]["sourceUrl"])
        self.assertEqual(response.json()["results"][0]["sourceProvider"], "Indian Kanoon API")

    def test_legal_search_applies_year_filter_to_external_metadata(self) -> None:
        main.legal_source_provider = IndianKanoonProvider(token="test-token")
        source_hits = [
            {"id": "in-range", "caseName": "In range", "court": "High Court", "date": "2021-01-01", "citation": "", "passage": "Evidence", "source": "Indian Kanoon API", "sourceUrl": "https://indiankanoon.org/doc/1/", "providerRank": 1},
            {"id": "unknown-date", "caseName": "Unknown date", "court": "High Court", "date": "", "citation": "", "passage": "Evidence", "source": "Indian Kanoon API", "sourceUrl": "https://indiankanoon.org/doc/2/", "providerRank": 2},
        ]
        with patch.object(main.legal_source_provider, "search", return_value=source_hits):
            response = self.client.post(
                "/api/legal/search",
                json={"query": "breach of contract", "yearFrom": 2020},
            )

        self.assertEqual([item["caseId"] for item in response.json()["results"]], ["in-range"])

    def test_section_search_returns_parsed_request_without_inventing_section_text(self) -> None:
        main.store._write_documents([])

        response = self.client.get(
            "/api/legal/section",
            params={"query": "Section 23 Indian Contract Act"},
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["requestedProvision"], "23")
        self.assertEqual(response.json()["actQuery"], "Indian Contract Act")
        self.assertEqual(response.json()["queryUnderstanding"]["section"], "23")
        self.assertEqual(response.json()["authorities"], [])
        self.assertEqual(response.json()["message"], "No relevant legal authority found.")

    def test_legal_case_route_returns_uploaded_source_text(self) -> None:
        response = self.client.get("/api/legal/case/DOC-PRIVACY-1")

        self.assertEqual(response.status_code, 200)
        self.assertIn("Article 21", response.json()["judgment"])
        self.assertEqual(response.json()["sourceProvider"], "Uploaded corpus")

    def test_external_legal_case_route_normalizes_only_source_fields(self) -> None:
        main.legal_source_provider = IndianKanoonProvider(token="test-token")
        source_case = {
            "id": "external-42",
            "caseName": "Source case",
            "court": "High Court",
            "date": "2020-01-10",
            "citation": "2020 Source 1",
            "text": "The source judgment states the court's holding.",
            "citations": [{"tid": "external-2", "title": "Earlier case"}],
            "citedBy": [],
            "source": "Indian Kanoon API",
            "sourceUrl": "https://indiankanoon.org/doc/external-42/",
        }
        with patch.object(main.legal_source_provider, "get_case", return_value=source_case):
            response = self.client.get("/api/legal/case/external-42")

        self.assertEqual(response.status_code, 200)
        case = response.json()
        self.assertEqual(case["judgment"], source_case["text"])
        self.assertEqual(case["citations"], ["Earlier case"])
        self.assertEqual(case["facts"], "")
        self.assertEqual(case["outcome"], "Unlabeled")
        self.assertEqual(case["sourceUrl"], source_case["sourceUrl"])

    def test_legal_citation_verification_returns_source_and_evidence(self) -> None:
        response = self.client.post(
            "/api/legal/verify-citation",
            json={
                "claim": "The Supreme Court recognized privacy as a fundamental right",
                "caseId": "DOC-PRIVACY-1",
            },
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["status"], "Verified")
        self.assertEqual(response.json()["sourceProvider"], "Uploaded corpus")
        self.assertIn("fundamental right", response.json()["evidence"])

    def test_legal_citation_verification_returns_source_not_found(self) -> None:
        response = self.client.post(
            "/api/legal/verify-citation",
            json={"claim": "A statement with searchable terms", "citation": "Unknown citation"},
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["status"], "Source Not Found")
        self.assertEqual(response.json()["evidence"], "")

    def test_legal_citation_verification_distinguishes_partial_overlap(self) -> None:
        response = self.client.post(
            "/api/legal/verify-citation",
            json={"claim": "Privacy is protected", "caseId": "DOC-PRIVACY-1"},
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["status"], "Partially Supported")
        self.assertEqual(response.json()["supportScore"], 0)

    def test_legal_analyze_returns_only_retrieved_passages_with_citations(self) -> None:
        response = self.client.post(
            "/api/legal/analyze",
            json={"query": "Article 21 privacy"},
        )

        self.assertEqual(response.status_code, 200)
        analysis = response.json()
        self.assertEqual(analysis["answerMode"], "extractive")
        self.assertEqual(len(analysis["excerpts"]), 1)
        excerpt = analysis["excerpts"][0]
        self.assertEqual(excerpt["text"], excerpt["authority"]["passage"])
        self.assertEqual(excerpt["documentId"], excerpt["authority"]["caseId"])
        self.assertEqual(excerpt["sourceUrl"], excerpt["authority"]["sourceUrl"])
        self.assertIsNone(excerpt["page"])
        self.assertIn(excerpt["text"], analysis["answer"])
        self.assertEqual(analysis["citations"][0]["caseId"], "DOC-PRIVACY-1")
        self.assertEqual(analysis["uncertainty"]["conflictingAuthorities"]["status"], "NOT_IMPLEMENTED")
        self.assertIsInstance(analysis["uncertainty"]["confidence"], float)

    def test_legal_analyze_does_not_create_an_answer_without_sources(self) -> None:
        main.store._write_documents([])

        response = self.client.post(
            "/api/legal/analyze",
            json={"query": "Article 21 privacy"},
        )

        self.assertEqual(response.status_code, 200)
        analysis = response.json()
        self.assertIsNone(analysis["answer"])
        self.assertEqual(analysis["excerpts"], [])
        self.assertEqual(analysis["uncertainty"]["confidence"], 0)
        self.assertIn("No source passage was found", " ".join(analysis["uncertainty"]["explanation"]))

    def test_legal_analyze_does_not_treat_provider_order_as_confidence(self) -> None:
        main.legal_source_provider = IndianKanoonProvider(token="test-token")
        source_hit = {
            "id": "provider-case-id",
            "caseName": "Provider result",
            "court": "Source court",
            "date": "2024-01-01",
            "citation": "Source citation",
            "passage": "Exact passage returned by the authorized provider.",
            "source": "Indian Kanoon API",
            "sourceUrl": "https://indiankanoon.org/doc/provider-case-id/",
            "providerRank": 1,
        }
        with patch.object(main.legal_source_provider, "search", return_value=[source_hit]):
            response = self.client.post(
                "/api/legal/analyze",
                json={"query": "query without local matches"},
            )

        self.assertEqual(response.status_code, 200)
        analysis = response.json()
        self.assertEqual(analysis["excerpts"][0]["text"], source_hit["passage"])
        self.assertIsNone(analysis["uncertainty"]["retrievalConfidence"])
        self.assertIsNone(analysis["uncertainty"]["confidence"])

    def test_dashboard_aggregates_live_corpus_and_queries(self) -> None:
        self.client.post("/api/search", json={"query": "privacy", "searchType": "keyword"})

        dashboard = self.client.get("/api/dashboard").json()

        self.assertEqual(dashboard["documentsTotal"], len(TEST_DOCUMENTS))
        self.assertEqual(dashboard["processedDocuments"], len(TEST_DOCUMENTS))
        self.assertEqual(dashboard["searchQueries"], 1)
        self.assertEqual(dashboard["systemStatus"], "Online")

    def test_empty_corpus_has_zero_metrics_and_no_search_results(self) -> None:
        main.store._write_documents([])

        search = self.client.post(
            "/api/search",
            json={"query": "privacy rights", "searchType": "keyword"},
        )
        dashboard = self.client.get("/api/dashboard").json()

        self.assertEqual(search.status_code, 200)
        self.assertEqual(search.json(), [])
        self.assertEqual(dashboard["documentsTotal"], 0)
        self.assertEqual(dashboard["totalCitations"], 0)

    def test_document_and_case_detail_and_delete_routes(self) -> None:
        document = self.client.get("/api/documents/DOC-PRIVACY-1")
        case = self.client.get("/api/cases/DOC-PRIVACY-1")

        self.assertEqual(document.status_code, 200)
        self.assertIn("Article 21", document.json()["text"])
        self.assertEqual(case.status_code, 200)
        self.assertEqual(case.json()["outcome"], "Unlabeled")
        self.assertEqual(case.json()["judgment"], document.json()["text"])
        self.assertEqual(
            case.json()["decisionExcerpt"],
            "The Supreme Court recognized privacy as a fundamental right protected by Article 21 and personal liberty.",
        )
        self.assertEqual(self.client.delete("/api/documents/DOC-PRIVACY-1").status_code, 200)
        self.assertEqual(self.client.get("/api/cases/DOC-PRIVACY-1").status_code, 404)

    def test_decision_excerpt_uses_verbatim_disposition_passage(self) -> None:
        text = (
            "The parties presented their arguments.\n\n"
            "The court considered the evidence.\n\n"
            "Accordingly, the appeal is dismissed."
        )

        self.assertEqual(main.decision_excerpt(text), "Accordingly, the appeal is dismissed.")

    def test_decision_excerpt_falls_back_to_verbatim_closing_text(self) -> None:
        text = "Opening facts.\n\nThe court reviewed the record.\n\nFinal paragraph."

        self.assertEqual(main.decision_excerpt(text), "Opening facts.\n\nThe court reviewed the record.\n\nFinal paragraph.")

    def test_similar_cases_are_retrieved_from_other_corpus_documents(self) -> None:
        response = self.client.get("/api/cases/DOC-CONTRACT-1/similar")

        self.assertEqual(response.status_code, 200)
        results = response.json()
        result_ids = {item["caseId"] for item in results}
        self.assertIn("DOC-CONTRACT-2", result_ids)
        self.assertNotIn("DOC-CONTRACT-1", result_ids)

    def test_external_case_similar_search_uses_provider_instead_of_returning_404(self) -> None:
        main.legal_source_provider = IndianKanoonProvider(token="test-token")
        source_case = {
            "id": "1897611",
            "caseName": "Source judgment",
            "citation": "2024 Source 1",
        }
        related_cases = [
            {"id": "1897611", "caseName": "Source judgment", "providerRank": 1},
            {
                "id": "related-2",
                "caseName": "Related judgment",
                "court": "High Court",
                "source": "Indian Kanoon API",
                "sourceUrl": "https://indiankanoon.org/doc/related-2/",
                "providerRank": 2,
            },
        ]
        with (
            patch.object(main.legal_source_provider, "get_case", return_value=source_case),
            patch.object(main.legal_source_provider, "search", return_value=related_cases) as provider_search,
        ):
            response = self.client.get("/api/cases/1897611/similar")

        self.assertEqual(response.status_code, 200)
        self.assertEqual([item["caseId"] for item in response.json()], ["related-2"])
        self.assertIsNone(response.json()[0]["similarity"])
        self.assertEqual(response.json()[0]["rank"], 2)
        provider_search.assert_called_once_with("Source judgment 2024 Source 1", limit=20)

    def test_search_and_opened_document_appear_in_persistent_history(self) -> None:
        search = self.client.post(
            "/api/legal/search",
            json={"query": "privacy", "mode": "keyword"},
        )
        opened = self.client.get("/api/legal/case/DOC-PRIVACY-1")

        self.assertEqual(search.status_code, 200)
        self.assertEqual(opened.status_code, 200)
        history = self.client.get("/api/history").json()
        self.assertEqual(history[0]["kind"], "document")
        self.assertEqual(history[0]["documentId"], "DOC-PRIVACY-1")
        self.assertEqual(history[1]["kind"], "search")
        self.assertEqual(history[1]["query"], "privacy")
        self.assertGreater(history[1]["resultCount"], 0)

    def test_search_endpoint_returns_query_specific_case_and_citation(self) -> None:
        response = self.client.post(
            "/api/search",
            json={"query": "Article 21 privacy", "searchType": "hybrid"},
        )

        self.assertEqual(response.status_code, 200)
        results = response.json()
        self.assertEqual(results[0]["caseId"], "DOC-PRIVACY-1")
        self.assertEqual(results[0]["citation"], "TEST PRIVACY 1")
        self.assertTrue(results[0]["passage"])

    def test_search_endpoint_applies_court_and_year_filters(self) -> None:
        documents = main.store.list_documents()
        for document in documents:
            if document["id"] == "DOC-ARBITRATION-1":
                document["court"] = "High Court"
            elif document["id"] == "DOC-CONTRACT-2":
                document["court"] = "Supreme Court"
        main.store._write_documents(documents)

        response = self.client.post(
            "/api/search",
            json={
                "query": "arbitration agreement",
                "searchType": "keyword",
                "court": "High Court",
                "yearFrom": 2000,
                "yearTo": 2018,
            },
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual([item["caseId"] for item in response.json()], ["DOC-ARBITRATION-1"])

    def test_outcome_prediction_uses_only_retrieved_labeled_cases(self) -> None:
        documents = main.store.list_documents()
        for document in documents:
            if document["id"] == "DOC-CONTRACT-1":
                document["outcome"] = "Allowed"
            elif document["id"] == "DOC-CONTRACT-2":
                document["outcome"] = "Dismissed"
        main.store._write_documents(documents)

        response = self.client.post(
            "/api/outcome/predict",
            json={
                "facts": "Buyer claims damages after breach of contract.",
                "legalIssue": "breach of contract damages",
                "limit": 10,
            },
        )

        self.assertEqual(response.status_code, 200)
        prediction = response.json()
        self.assertEqual(prediction["outcome"], "Inconclusive")
        self.assertEqual(prediction["probability"], 0.5)
        self.assertLess(prediction["confidenceInterval"][0], 0.5)
        self.assertGreater(prediction["confidenceInterval"][1], 0.5)
        self.assertEqual(len(prediction["precedents"]), 2)
        self.assertEqual(sum(item["probability"] for item in prediction["distribution"]), 1)

    def test_outcome_prediction_requires_recorded_outcomes(self) -> None:
        response = self.client.post(
            "/api/outcome/predict",
            json={
                "facts": "Privacy rights challenge.",
                "legalIssue": "Article 21 privacy",
            },
        )

        self.assertEqual(response.status_code, 422)
        self.assertIn("recorded outcomes", response.json()["detail"])

    def test_outcome_prediction_applies_court_and_date_filters(self) -> None:
        documents = main.store.list_documents()
        for document in documents:
            if document["id"] in {"DOC-CONTRACT-1", "DOC-CONTRACT-2"}:
                document["outcome"] = "Allowed"
        main.store._write_documents(documents)

        response = self.client.post(
            "/api/outcome/predict",
            json={
                "facts": "Claim for damages after breach of contract.",
                "legalIssue": "breach of contract damages",
                "court": "Exchequer",
                "asOf": "1900-01-01",
            },
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual([item["caseId"] for item in response.json()["precedents"]], ["DOC-CONTRACT-1"])

    def test_citation_verification_reports_exact_source_match(self) -> None:
        response = self.client.post(
            "/api/citation/verify",
            json={
                "claim": "The Supreme Court recognized privacy as a fundamental right",
                "caseId": "DOC-PRIVACY-1",
            },
        )

        self.assertEqual(response.status_code, 200)
        verification = response.json()
        self.assertEqual(verification["status"], "verified")
        self.assertEqual(verification["similarity"], 1)
        self.assertIn("fundamental right", verification["evidence"])

    def test_citation_verification_keeps_overlap_separate_from_exact_match(self) -> None:
        response = self.client.post(
            "/api/citation/verify",
            json={"claim": "Privacy is protected", "caseId": "DOC-PRIVACY-1"},
        )

        self.assertEqual(response.status_code, 200)
        verification = response.json()
        self.assertEqual(verification["status"], "partial")
        self.assertEqual(verification["similarity"], 1)
        self.assertEqual(verification["supportScore"], 0)

    def test_citation_verification_marks_unmatched_claim_unsupported(self) -> None:
        response = self.client.post(
            "/api/citation/verify",
            json={
                "claim": "Arbitration damages were awarded for breach.",
                "caseId": "DOC-PRIVACY-1",
            },
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["status"], "unsupported")
        self.assertEqual(response.json()["supportScore"], 0)

    def test_uploaded_text_is_persisted_and_searchable(self) -> None:
        response = self.client.post(
            "/api/documents/upload",
            files={"file": ("uploaded-contract.txt", b"Breach of contract and damages are disputed. (2024) 2 SCC 8.", "text/plain")},
            data={"caseName": "Uploaded Contract Case", "court": "Test Court", "citation": "2025 Test 1", "date": "2019-01-02", "outcome": "Allowed"},
        )

        self.assertEqual(response.status_code, 201)
        listed = self.client.get("/api/documents").json()
        uploaded = next(document for document in listed if document["id"] == response.json()["id"])
        self.assertEqual(uploaded["caseName"], "Uploaded Contract Case")
        self.assertEqual(uploaded["outcome"], "Allowed")
        self.assertEqual(uploaded["date"], "2019-01-02")
        self.assertGreater(uploaded["chunkCount"], 0)
        self.assertEqual(uploaded["citations"], ["(2024) 2 SCC 8"])
        self.assertIn("Breach of contract", uploaded["text"])
        search = self.client.post(
            "/api/search",
            json={"query": "breach of contract", "searchType": "keyword"},
        )
        self.assertIn(response.json()["id"], {item["caseId"] for item in search.json()})

    def test_uploaded_text_search_includes_exact_paragraph_metadata(self) -> None:
        response = self.client.post(
            "/api/documents/upload",
            files={
                "file": (
                    "paragraphs.txt",
                    b"Opening paragraph about procedure.\n\nPrivacy is a protected right under Article 21.",
                    "text/plain",
                ),
            },
        )
        self.assertEqual(response.status_code, 201)

        search = self.client.post(
            "/api/legal/search",
            json={"query": "privacy protected Article 21", "mode": "keyword"},
        )

        self.assertEqual(search.status_code, 200)
        result = next(
            item for item in search.json()["results"]
            if item["caseId"] == response.json()["id"]
        )
        self.assertIsNone(result["page"])
        self.assertEqual(result["paragraph"], 2)
        stored = main.store.get_document(response.json()["id"])
        self.assertEqual(stored["chunkMetadata"][0]["paragraph"], 1)

        analysis = self.client.post(
            "/api/legal/analyze",
            json={"query": "privacy protected Article 21", "mode": "keyword"},
        )
        excerpt = next(
            item for item in analysis.json()["excerpts"]
            if item["documentId"] == response.json()["id"]
        )
        self.assertEqual(excerpt["paragraph"], 2)
        self.assertIsNone(excerpt["page"])
        self.assertEqual(excerpt["sourceUrl"], result["sourceUrl"])

    def test_pdf_upload_search_returns_page_and_paragraph_for_matching_passage(self) -> None:
        fake_reader = SimpleNamespace(
            pages=[
                SimpleNamespace(extract_text=lambda: "Opening procedural history."),
                SimpleNamespace(extract_text=lambda: "Privacy is protected under Article 21."),
            ],
        )
        with patch("main.PdfReader", return_value=fake_reader):
            uploaded = self.client.post(
                "/api/documents/upload",
                files={"file": ("source-judgment.pdf", b"mock pdf bytes", "application/pdf")},
            )

        self.assertEqual(uploaded.status_code, 201)
        response = self.client.post(
            "/api/legal/search",
            json={"query": "privacy protected Article 21", "mode": "keyword"},
        )
        result = next(
            item for item in response.json()["results"]
            if item["caseId"] == uploaded.json()["id"]
        )

        self.assertEqual(result["passage"], "Privacy is protected under Article 21.")
        self.assertEqual(result["page"], 2)
        self.assertEqual(result["paragraph"], 2)

    def test_new_store_starts_empty_and_preserves_uploaded_records(self) -> None:
        directory = Path(self.temporary_directory.name) / "empty"
        store = FileDocumentStore(directory)
        self.assertEqual(store.list_documents(), [])
        store._write_documents([{"id": "uploaded-id", "caseName": "Uploaded case", "text": "Custom text"}])

        reopened_store = FileDocumentStore(directory)
        self.assertEqual(reopened_store.list_documents()[0]["id"], "uploaded-id")


if __name__ == "__main__":
    unittest.main()