// Core domain types for LexInsight AI.
// These mirror the payloads that the future Python/FastAPI backend will return.

export type CaseOutcome = "Allowed" | "Dismissed" | "Partly Allowed" | "Remanded" | "Unlabeled" | "Inconclusive"

export type SearchMode = "keyword" | "semantic" | "hybrid"

export type CitationStatus = "verified" | "partial" | "unsupported"

export type DocumentStatus = "uploaded" | "processing" | "processed" | "indexed" | "failed"

export type ConfidenceLevel = "High" | "Moderate" | "Low"

export interface LegalCase {
  id: string
  caseName: string
  court: string
  date: string // ISO date
  judges: string[]
  caseType: string
  legalDomain: string
  legalIssues: string[]
  facts: string
  summary: string
  judgment: string
  arguments: { party: string; text: string }[]
  decision: string
  decisionExcerpt: string
  outcome: CaseOutcome
  citationCount: number
  citations: string[]
  citedCaseIds: string[]
  documentId: string
  documentUrl: string
}

export interface RetrievalExplanation {
  semanticSimilarity: number
  keywordRelevance: number
  courtMatch: "High" | "Medium" | "Low"
  temporalRelevance: "High" | "Medium" | "Low"
}

export interface SearchResult {
  caseId: string
  caseName: string
  court: string
  date: string
  citation: string
  outcome: string
  relevanceScore: number
  semanticScore: number
  keywordScore: number
  citationCount: number
  passage: string
  badges: string[]
  explanation: RetrievalExplanation
}

export interface LegalSearchHit {
  caseId: string
  caseName: string
  court: string
  date: string
  citation: string
  outcome: string
  passage: string
  sourceProvider: string
  sourceUrl: string
  resultType: "case" | "uploaded_document"
  relevanceScore: number | null
  page?: number | null
  paragraph?: number | null
  rank: number
}

export interface LegalQueryUnderstanding {
  act: string | null
  section: string | null
  article: string | null
  legalTopic: string | null
  caseName: string | null
  keywords: string[]
}

export interface LegalSearchResponse {
  query: string
  queryUnderstanding: LegalQueryUnderstanding
  results: LegalSearchHit[]
  requestedProvision?: string | null
  actQuery?: string | null
  message: string | null
  providerStatus: "available" | "not_configured" | "unavailable"
  providerMessage: string | null
  attribution: { label: string; url: string; imageUrl: string } | null
}

export interface LegalSectionResponse {
  query: string
  queryUnderstanding: LegalQueryUnderstanding
  requestedProvision: string | null
  actQuery: string | null
  authorities: LegalSearchHit[]
  message: string | null
  providerStatus: LegalSearchResponse["providerStatus"]
  providerMessage: string | null
  attribution: LegalSearchResponse["attribution"]
}

export interface EvidencePassage {
  caseId: string
  caseName: string
  page: number
  paragraph: number
  text: string
  similarity: number
}

export interface AnalysisCitation {
  index: number
  caseId: string
  caseName: string
  year: number
  status: CitationStatus
}

export interface RagAnalysis {
  query: string
  summary: string
  reasoning: string
  precedents: SearchResult[]
  evidence: EvidencePassage[]
  citations: AnalysisCitation[]
  confidence: ConfidenceLevel
}

export interface LegalAnalysis {
  query: string
  queryUnderstanding: LegalQueryUnderstanding
  answer: string | null
  answerMode: "extractive"
  excerpts: {
    text: string
    documentId: string
    page: number | null
    paragraph: number | null
    sourceUrl: string
    authority: LegalSearchHit
  }[]
  citations: {
    index: number
    caseId: string
    caseName: string
    court: string
    date: string
    citation: string
    sourceProvider: string
    sourceUrl: string
  }[]
  uncertainty: {
    confidence: number | null
    uncertainty: number | null
    retrievalConfidence: number | null
    evidenceStrength: number
    supportingAuthorities: number
    conflictingAuthorities: { status: "NOT_IMPLEMENTED"; count: null }
    citationVerification: { status: "NOT_IMPLEMENTED" }
    explanation: string[]
  }
  message: string | null
  providerStatus: LegalSearchResponse["providerStatus"]
  providerMessage: string | null
  attribution: LegalSearchResponse["attribution"]
}

export interface PipelineStage {
  id: string
  label: string
  detail: string
  status: "pending" | "running" | "done"
}

export interface OutcomePrediction {
  outcome: CaseOutcome
  label: string
  probability: number
  confidence: ConfidenceLevel
  uncertainty: ConfidenceLevel
  confidenceInterval: [number, number]
  distribution: { outcome: string; probability: number }[]
  factors: string[]
  precedents?: SearchResult[]
}

export interface CalibrationPoint {
  predicted: number
  observed: number
  perfect: number
}

export interface CitationVerification {
  id: string
  claim: string
  citation: string
  caseId: string
  source: string
  similarity: number
  supportScore: number
  status: CitationStatus
  evidence: string
}

export type LegalCitationVerificationStatus =
  | "Verified"
  | "Partially Supported"
  | "Unsupported"
  | "Source Not Found"

export interface LegalCitationVerification {
  id: string
  claim: string
  citation: string
  caseId: string | null
  source: string
  sourceProvider: string
  sourceUrl: string
  similarity: number
  supportScore: number
  status: LegalCitationVerificationStatus
  evidence: string
}

export interface EvaluationMetric {
  metric: string
  value: number
  baseline: number
  proposed: number
  unit?: string
}

export interface Experiment {
  id: string
  model: string
  retrievalMethod: string
  datasetVersion: string
  date: string
  recallAt10: number
  ndcgAt10: number
  calibration: number
  citationAccuracy: number
  status: "completed" | "running" | "failed" | "queued"
}

export interface LegalDocument {
  id: string
  fileName: string
  court: string
  citation?: string
  outcome?: string
  year: number
  pages: number
  status: DocumentStatus
  chunks: number
  citations: number
  embedded: boolean
  uploadedAt: string
}

export interface KpiTrend {
  label: string
  value: string
  delta: string
  direction: "up" | "down" | "neutral"
  hint: string
}

export interface DashboardSummary {
  documentsTotal: number
  processedDocuments: number
  totalCitations: number
  searchQueries: number
  systemStatus: string
  storage: string
  retrieval: string
}

export interface ActivityRow {
  id: string
  query: string
  user: string
  retrievedCases: number
  confidence: ConfidenceLevel
  citationStatus: CitationStatus
  date: string
}

export interface ResearchHistoryEvent {
  id: string
  kind: "search" | "document"
  occurredAt: string
  query?: string | null
  mode?: SearchMode | null
  resultCount?: number | null
  documentId?: string | null
  documentName?: string | null
  sourceProvider?: string | null
}

export interface GraphNode {
  id: string
  caseName: string
  court: string
  date: string
  outcome: CaseOutcome
  citationCount: number
  x: number
  y: number
  group: number
}

export interface GraphEdge {
  source: string
  target: string
}

export interface SimilarCase {
  caseId: string
  caseName: string
  court: string
  similarity: number | null
  rank: number | null
  sharedIssues: string[]
  outcome: CaseOutcome
  sourceProvider: string
  sourceUrl: string
}
