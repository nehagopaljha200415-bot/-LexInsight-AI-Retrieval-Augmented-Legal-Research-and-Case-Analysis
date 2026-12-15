# CHAPTER 3: SYSTEM DESIGN

## 3.1 System Architecture Diagram

This diagram presents the **proposed target architecture** for LexInsight AI, a legal research and case-analysis system. It shows how a user submits a natural-language legal query through the web interface, how the backend coordinates query processing, retrieval, and analysis, and how citations and evidence are returned with the result.

```mermaid
flowchart LR
    U[User]
    UI[Frontend<br/>Web Interface<br/><br/>Search Interface<br/>View Results<br/>View Evidence and Citations]

    subgraph API[Backend API - FastAPI]
        direction TB
        Q[Query Processing Module<br/><br/>Validate and preprocess query<br/>Identify legal terms and intent<br/>Prepare for retrieval]
        O[Orchestration Module<br/><br/>Coordinate retrieval and analysis<br/>Manage data flow between modules<br/>Format final response]
        Q --> O
    end

    R[Document Retrieval Module<br/><br/>Keyword and semantic search<br/>Retrieve relevant documents<br/>Rank results by relevance<br/>Extract key passages]
    A[RAG Analysis Module<br/><br/>Use retrieved context<br/>Generate structured response<br/>Provide explanation and reasoning<br/>Ensure evidence-based output]
    C[Citation and Evidence Module<br/><br/>Link answers to source documents<br/>Display relevant passages<br/>Provide citations and source links<br/>Verify and present references]

    subgraph SOURCES[Legal Document Sources]
        direction TB
        DB[(Legal Document Database<br/><br/>Judgments<br/>Statutes and Acts<br/>Legal articles and documents)]
        IDX[Indexed Document Store<br/><br/>Text chunks<br/>Embeddings / vector index<br/>Metadata]
        EXT[External Sources - when configured<br/><br/>Authorized government legal portals<br/>Permitted open legal datasets]
    end

    U -->|1. Enter legal query| UI
    UI -->|2. Send query request| Q
    O -->|3. Search relevant documents| R
    R -->|4. Retrieve documents and passages| IDX
    DB --> IDX
    EXT --> R
    IDX --> R
    R <--> A
    O -->|Retrieved context for analysis| A
    R -->|Retrieval results and passages| O
    R -->|5. Relevant results| C
    A -->|6. Proposed generated response with evidence| C
    C -->|7. Formatted results with citations| UI
    UI -->|10. Display results and analysis| U
```

**Figure 3.1: System Architecture Diagram of Retrieval-Augmented Legal Research and Case Analysis**

The diagram describes the intended information flow: the frontend accepts the user's query; the query-processing module validates and prepares it; and the orchestration module coordinates retrieval and analysis. The document-retrieval module searches indexed text and configured legal sources, returning relevant documents and passages. In the proposed RAG flow, the analysis module uses that retrieved context to prepare an evidence-grounded response. The citation-and-evidence module associates the response with source passages, citations, and links before the frontend displays it.

**Implementation status:** This is a proposed target architecture, not a claim that every depicted capability is already available. The current application implements the Next.js interface, FastAPI endpoints, uploaded-document ingestion, BM25 and semantic/hybrid retrieval, and source-passage responses. External search currently depends on a configured, authorized Indian Kanoon API token. Generative RAG answer synthesis, comprehensive citation verification, and access to additional government portals or open datasets are proposed capabilities and are not implemented in the current analysis flow. Any additional source must be integrated only where access and reuse are authorized.

The current implementation uses JSON files by default for local document and activity storage, with optional MongoDB/GridFS persistence. The vector index is separate from document metadata; FAISS is the default backend and Qdrant can be configured as an alternative. Semantic embeddings are created lazily when semantic or hybrid retrieval is requested.

## 3.2 Modular Division

The system is organized into the following functional modules.

### 3.2.1 Research Interface Module

The Research Interface Module provides the browser-based user experience. It includes the dashboard, legal search, research history, AI legal analysis, case explorer, citation verification, outcome analytics, document management, and data-pipeline views. It communicates with the backend through the API client and displays loading, empty, and error states returned by the application.

### 3.2.2 Document Ingestion and Corpus Management Module

This module accepts searchable PDF, TXT, and Markdown files up to 25 MB. During upload, it extracts text, normalizes excess blank lines, creates overlapping passages, records page ranges for PDFs and paragraph positions where available, and extracts citation strings matching supported reporter formats. The system stores metadata and the original uploaded file.

The upload interface accepts optional case name, court, citation, date, and recorded outcome fields. Scanned PDFs without embedded text are not OCR-processed; they must be converted to searchable text before upload. A stored outcome is an observed label supplied during ingestion, not a conclusion inferred by the system.

### 3.2.3 Query Understanding and Legal Search Module

This module accepts legal research queries and optional filters such as court, year range, relevance threshold, and result limit. The query-understanding component heuristically extracts explicit legal entities, including a statute or Act, section or article, case name, and topical keywords. It does not resolve ambiguous names through an external knowledge base.

The search service supports three retrieval modes:

1. **Keyword:** BM25 ranks documents using lexical term frequency and inverse document frequency.
2. **Semantic:** FastEmbed creates normalized embeddings and the vector index ranks semantically similar passages.
3. **Hybrid:** combines normalized keyword and semantic scores. The implemented score weights keyword relevance at 0.55 and semantic similarity at 0.45.

Search results include case-shaped metadata, ranking information, a query-matched evidence passage, and source information. External results retain the external provider's ranking; the local relevance score is used for uploaded-corpus results.

### 3.2.4 Case and Citation Module

The Case and Citation Module exposes uploaded documents as case records, presents extracted citation strings, and retrieves related documents. Local citation relationships are inferred from citation or case-name text found in other uploaded documents; they are not a complete, independently verified citation graph.

Citation verification compares a supplied claim with text from a selected source. It returns a text-overlap-based status and evidence passage. This is a lightweight text-matching aid, not independent legal verification or a determination that a citation is legally valid.

### 3.2.5 Legal Analysis and Outcome Analytics Module

Legal analysis retrieves relevant source material and formats returned passages as an extractive answer with source metadata. It does not generate a synthesized legal argument. The reported confidence, where available for uploaded-corpus results, is an uncalibrated retrieval/evidence heuristic; it is not a probability that a legal conclusion is correct. Substantive conflict detection and independent citation verification are not implemented in this analysis flow.

Outcome analytics retrieves similar uploaded judgments with one of the recorded outcome labels: **Allowed**, **Dismissed**, **Partly Allowed**, or **Remanded**. It summarizes the label frequencies among retrieved precedents and provides a Wilson interval. This is descriptive corpus analysis; it is not a calibrated or causal prediction. Documents without one of the recognized labels are excluded.

### 3.2.6 Storage, History, and External Source Module

The storage module provides a common interface for local JSON persistence and optional MongoDB/GridFS persistence. Research activity records searches and opened source documents. The external-source adapter is disabled unless an authorized Indian Kanoon API token is configured. When external results are returned, the application identifies their provider and includes the provider attribution.

The application does not implement user registration or authentication in the described API. A production deployment containing sensitive legal documents should place the service behind appropriate access control and deployment-level security controls.

## 3.3 Data Dictionary

The data model reflects the current implementation. In the local JSON store, fields are serialized in document and activity records. In MongoDB, document metadata is stored in a collection and uploaded originals are stored in GridFS. The following tables describe the logical records rather than implying that every field is a separate relational database column.

### 3.3.1 Legal Document Record

| Field | Logical type | Key / requirement | Description |
| --- | --- | --- | --- |
| `id` | String (UUID) | Primary identifier | Unique ID assigned to an uploaded document |
| `caseName` | String | Required | Case name entered at upload or derived from the file name |
| `court` | String | Required | Court name; defaults to `Unspecified` |
| `date` | String (ISO date) | Required | Judgment/document date; defaults to the upload date |
| `citation` | String | Optional | User-supplied primary citation |
| `text` | String | Required for search | Normalized text extracted from the uploaded source |
| `tags` | Array of strings | Optional | Issue or topic tags; initialized empty by upload |
| `chunks` | Array of strings | Derived | Overlapping passages created for retrieval |
| `chunkCount` | Integer | Derived | Number of stored passages |
| `chunkMetadata` | Array of objects | Derived | Passage start/end offsets and available page/paragraph positions |
| `pageRanges` | Array of objects | Derived | Page number and text offsets for PDF pages; empty for text/Markdown |
| `citations` | Array of strings | Derived | Reporter citations extracted from the document text |
| `citationCount` | Integer | Derived | Count of extracted citations |
| `outcome` | String | Optional | Recorded outcome; recognized labels are used by outcome analytics |
| `processingStatus` | String | Required | Processing state; uploaded documents are marked `processed` after ingestion |
| `sourceFile` / `fileId` | String | Storage-specific | Original-file reference in local storage or MongoDB/GridFS |

The case explorer uses a case-shaped view over the legal document record. Fields such as facts, judges, arguments, or a summary may be returned when present in stored data, but the upload pipeline does not automatically extract or guarantee those fields.

### 3.3.2 Research Activity Record

| Field | Logical type | Key / requirement | Description |
| --- | --- | --- | --- |
| `id` | String (UUID) | Primary identifier | Unique event identifier |
| `kind` | String | Required | `search` or `document` |
| `occurredAt` | String (UTC timestamp) | Required | Time the activity was recorded |
| `query` | String | Optional | Search query for a search event |
| `mode` | String | Optional | Search mode: `keyword`, `semantic`, or `hybrid` |
| `resultCount` | Integer | Optional | Number of results returned for the search |
| `documentId` | String | Optional reference | ID of the opened document, when applicable |
| `documentName` | String | Optional | Display name of the opened document |
| `sourceProvider` | String | Optional | Source identified when the document was opened |

Activity records are persisted separately from legal document records. `documentId` is a logical reference to a document and is not enforced as a relational foreign key.

### 3.3.3 Retrieval and Source Data

| Data item | Logical type | Description |
| --- | --- | --- |
| Query understanding | Object | Parsed `act`, `section`, `article`, `legalTopic`, `caseName`, and `keywords` fields |
| Search result | API response object | Case metadata, source passage, source URL/provider, rank, and available relevance scores |
| Vector | Numeric array | Normalized embedding generated for a query or document passage |
| Vector-index payload | Index-specific record | Vector and document identifier used to map a match back to the stored document |
| External authority | API response object | Provider-returned case metadata, source passage, URL, and provider rank; not stored as an uploaded-corpus document by search |
| Outcome summary | API response object | Frequencies of recognized recorded outcomes among retrieved labeled precedents, plus interval and explanatory factors |

Extracted citations are stored as strings within a legal document record. The system may derive local links between records by comparing citation or case-name text, but those links are not persisted as a normalized citation entity or verified foreign-key relationship.

## 3.4 Entity-Relationship Diagram

The following logical ER diagram represents the persisted data and retrieval relationship. It distinguishes embedded passage and citation data from separately stored activity and indexing data.

```mermaid
erDiagram
    LEGAL_DOCUMENT ||--o{ PASSAGE_CHUNK : "contains (embedded)"
    LEGAL_DOCUMENT ||--o{ EXTRACTED_CITATION : "contains (embedded)"
    LEGAL_DOCUMENT o|--o{ RESEARCH_ACTIVITY : "may be referenced by"
    LEGAL_DOCUMENT ||--o{ VECTOR_ENTRY : "indexed as"

    LEGAL_DOCUMENT {
        string id PK
        string caseName
        string court
        string date
        string citation
        string text
        string outcome
        string processingStatus
        string sourceFile
    }
    PASSAGE_CHUNK {
        int chunkNumber
        string text
        int startOffset
        int endOffset
        int page
        int paragraph
    }
    EXTRACTED_CITATION {
        string citationText
    }
    RESEARCH_ACTIVITY {
        string id PK
        string kind
        string occurredAt
        string query
        string mode
        int resultCount
        string documentId FK
        string sourceProvider
    }
    VECTOR_ENTRY {
        string documentId FK
        int chunkNumber
        float embedding
    }
```

`PASSAGE_CHUNK` and `EXTRACTED_CITATION` are logical elements stored inside a legal document record rather than independent relational tables. `VECTOR_ENTRY` represents the retrieval index and is maintained separately from the canonical document store. An external authority returned by the optional provider is a transient search result, not a persisted `LEGAL_DOCUMENT` record.

## 3.5 Data Flow and Interaction Diagrams

### 3.5.1 System Flow Diagram

The principal flow begins when a researcher searches the corpus or uploads a document. A search query is validated and routed to local retrieval and, when configured, the authorized external provider. Results are returned with source metadata so the researcher can inspect the original authority and evidence passage.

```mermaid
flowchart TD
    A[Researcher opens workspace] --> B{Select task}
    B -->|Search authorities| C[Enter query and filters]
    C --> D[Validate request]
    D --> E[Parse explicit legal entities]
    E --> F[Search uploaded corpus]
    E --> G{External API configured?}
    G -->|Yes| H[Search authorized provider]
    G -->|No| I[Return provider-not-configured status]
    F --> J[Combine sourced results]
    H --> J
    I --> J
    J --> K[Display ranked results and evidence]
    K --> L[Open source case or document]
    L --> M[Record research activity]
    B -->|Upload document| N[Validate file type and size]
    N --> O[Extract searchable text]
    O --> P[Chunk text and extract citations]
    P --> Q[Persist metadata and original file]
    Q --> R[Make passages available to retrieval]
    B -->|Analyze query| S[Retrieve authorities]
    S --> T[Return verbatim passages with source details]
```

For semantic and hybrid searches, passage embeddings and the vector index are built when needed. Keyword-only searches use BM25 and do not require embedding-model initialization. If a PDF contains no extractable text, ingestion returns an error rather than silently creating an empty searchable record.

### 3.5.2 Component/Class Diagram

The diagram below shows the principal software components and their responsibilities. It is a component-oriented view of the implementation rather than a claim that each box is a database table or a separately deployed service.

```mermaid
classDiagram
    class Researcher {
        +usesBrowser()
    }
    class NextJSApplication {
        +searchPages
        +caseExplorer
        +documentManager
        +analysisAndAnalyticsViews
    }
    class FastAPIApplication {
        +validateRequests()
        +exposeRESTEndpoints()
    }
    class QueryUnderstanding {
        +parseLegalEntities()
    }
    class SearchEngine {
        +rankDocuments()
        +combineBM25AndSemanticScores()
    }
    class DocumentStore {
        list_documents()
        get_document()
        save_upload()
        delete_document()
        record_activity()
    }
    class FileDocumentStore {
        +persistJSONAndUploads()
    }
    class MongoDocumentStore {
        +persistMetadataAndGridFSOriginals()
    }
    class FastEmbedEncoder {
        +encodePassagesAndQueries()
    }
    class VectorBackend {
        +FAISSDefault
        +QdrantOptional
    }
    class IndianKanoonProvider {
        +searchAuthorizedAPI()
        +retrieveSourceCase()
    }

    Researcher --> NextJSApplication
    NextJSApplication --> FastAPIApplication
    FastAPIApplication --> QueryUnderstanding
    FastAPIApplication --> SearchEngine
    FastAPIApplication --> DocumentStore
    FastAPIApplication --> IndianKanoonProvider
    SearchEngine --> DocumentStore
    SearchEngine --> FastEmbedEncoder
    FastEmbedEncoder --> VectorBackend
    DocumentStore <|.. FileDocumentStore
    DocumentStore <|.. MongoDocumentStore
```

The application selects the file-backed document store when `MONGODB_URI` is not configured and MongoDB/GridFS when it is configured. The vector backend is selected independently using `VECTOR_BACKEND`.

### 3.5.3 Search Sequence Diagram

This sequence describes a hybrid legal-authority search. The external provider interaction is conditional on configuration; local uploaded-corpus retrieval remains a separate source.

```mermaid
sequenceDiagram
    actor Researcher
    participant UI as Next.js UI
    participant API as FastAPI API
    participant Parser as Query understanding
    participant Search as Search engine
    participant Store as Document store
    participant Embed as FastEmbed
    participant Index as FAISS or Qdrant
    participant Provider as Optional legal source

    Researcher->>UI: Submit query and search filters
    UI->>API: POST /api/legal/search
    API->>Parser: Parse query entities
    API->>Store: Load eligible uploaded documents
    API->>Search: Rank local documents (hybrid)
    Search->>Embed: Encode passages/query if index needs build
    Embed->>Index: Build or query vector index
    Index-->>Search: Semantic similarities
    Search-->>API: Ranked local results and evidence
    alt Authorized provider is configured
        API->>Provider: Search query using configured token
        Provider-->>API: Ranked authorities and attribution
    else Provider is not configured
        API->>API: Set provider status to not_configured
    end
    API->>Store: Record search activity
    API-->>UI: Results, sources, parser output, provider status
    UI-->>Researcher: Display results and source evidence
```

### 3.5.4 Document Processing State Diagram

The document lifecycle below represents the current upload and retrieval behavior. There is no background queue in the upload path: extraction and passage creation happen during the upload request, while embeddings are generated lazily on a later semantic or hybrid search.

```mermaid
stateDiagram-v2
    [*] --> Selected
    Selected --> Validating: submit upload
    Validating --> Rejected: unsupported type, too large, or invalid outcome
    Validating --> Extracting: accepted searchable PDF/TXT/Markdown
    Extracting --> Rejected: no searchable text or extraction failure
    Extracting --> Chunking: text extracted
    Chunking --> Persisted: passages and citations prepared
    Persisted --> AvailableForKeywordSearch: stored
    AvailableForKeywordSearch --> EmbeddingOnDemand: semantic or hybrid search
    EmbeddingOnDemand --> AvailableForSemanticSearch: index built successfully
    AvailableForKeywordSearch --> Deleted: document removed
    AvailableForSemanticSearch --> Deleted: document removed
    Rejected --> [*]
    Deleted --> [*]
```

### 3.5.5 Use-Case Diagram

The primary actor is a researcher. A separate administrative actor is not modeled because the current application does not implement an administrator account or role system.

```mermaid
flowchart LR
    Researcher[Researcher]
    subgraph LexInsight[LexInsight AI]
        UC1((Search legal authorities))
        UC2((Filter search results))
        UC3((Inspect evidence and source))
        UC4((Upload and manage documents))
        UC5((Browse cases and citations))
        UC6((Analyze query using retrieved passages))
        UC7((Compare labeled outcomes))
        UC8((Review research history))
        UC9((View corpus and pipeline status))
    end
    Provider[Optional authorized Indian Kanoon API]

    Researcher --> UC1
    Researcher --> UC2
    Researcher --> UC3
    Researcher --> UC4
    Researcher --> UC5
    Researcher --> UC6
    Researcher --> UC7
    Researcher --> UC8
    Researcher --> UC9
    UC1 -. optional external search .-> Provider
    UC3 -. source retrieval when available .-> Provider
```

## 3.6 Design Considerations and Limitations

1. **Evidence traceability:** Search and analysis results identify their source and include retrieved passages so the researcher can verify material against the source document.
2. **Optional external access:** External legal search depends on an authorized provider token and its service availability. If it is not configured, the application reports that state and can still search uploaded documents.
3. **No unsupported synthesis:** Legal analysis is extractive. It does not claim to generate a complete legal opinion, detect all conflicting authorities, or independently validate every citation.
4. **Outcome-data dependency:** Outcome analytics require a sufficiently relevant corpus of judgments with correctly recorded labels. Their frequencies and intervals describe that retrieved sample and should not be treated as calibrated advice.
5. **Document quality:** PDF page and paragraph positions depend on available extracted text. Scanned image-only PDFs require OCR outside the current upload pipeline.
6. **Prototype access control:** The current API does not provide user authentication or per-user authorization. Deployment controls must protect uploaded legal documents and restrict access as appropriate.
7. **Storage and indexing:** Document metadata and vector indexes are separate. A deployment should configure persistent storage appropriate to its environment and monitor index/model availability.

## 3.7 Chapter Summary

This chapter presented the architecture, functional modules, logical data dictionary, entity relationships, system flow, component structure, search sequence, document lifecycle, and researcher use cases of LexInsight AI. The design reflects the application's current implementation and explicitly distinguishes implemented retrieval and evidence features from optional external access and heuristic analytics.
