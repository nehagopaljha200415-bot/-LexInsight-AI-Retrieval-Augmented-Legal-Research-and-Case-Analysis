import { apiFetch } from "./client"
import type {
  LegalCase,
  CitationVerification,
  DashboardSummary,
  LegalAnalysis,
  RagAnalysis,
  OutcomePrediction,
  LegalSearchResponse,
  LegalSectionResponse,
  LegalCitationVerification,
  ResearchHistoryEvent,
  SimilarCase,
  SearchMode,
  SearchResult,
} from "@/lib/types"

export interface UploadResponse {
  id: string
  fileName: string
  status: "queued" | "processing" | "processed" | "indexed" | "failed"
  message?: string
}

export interface OutcomeRequest {
  facts: string
  legalIssue: string
  court?: string
  asOf?: string
  limit: number
}

export interface CitationVerificationRequest {
  claim: string
  caseId: string
}

const LEGAL_RESEARCH_TIMEOUT_MS = 30_000

async function fetchLegalResearch<T>(
  path: string,
  init: RequestInit,
): Promise<T> {
  try {
    return await apiFetch<T>(path, {
      ...init,
      signal: AbortSignal.timeout(LEGAL_RESEARCH_TIMEOUT_MS),
    })
  } catch (error) {
    if (error instanceof DOMException && error.name === "TimeoutError") {
      throw new Error(
        "Legal research timed out after 30 seconds. Try keyword retrieval or check the backend and legal-source connection.",
      )
    }
    throw error
  }
}

export async function verifyCitation(request: CitationVerificationRequest): Promise<CitationVerification> {
  return apiFetch<CitationVerification>("/api/citation/verify", {
    method: "POST",
    body: JSON.stringify(request),
  })
}

export async function verifyLegalCitation(
  request: CitationVerificationRequest,
): Promise<LegalCitationVerification> {
  return apiFetch<LegalCitationVerification>("/api/legal/verify-citation", {
    method: "POST",
    body: JSON.stringify(request),
  })
}

export interface SearchParams {
  query: string
  mode: SearchMode
  court?: string
  yearFrom?: number
  yearTo?: number
  minRelevance?: number
  limit?: number
}

export async function searchCases(params: SearchParams): Promise<SearchResult[]> {
  return apiFetch<SearchResult[]>("/api/search", {
    method: "POST",
    body: JSON.stringify({
      query: params.query,
      searchType: params.mode,
      court: params.court,
      yearFrom: params.yearFrom,
      yearTo: params.yearTo,
      minRelevance: params.minRelevance,
      limit: params.limit,
    }),
  })
}

export async function searchLegalAuthorities(
  params: SearchParams,
): Promise<LegalSearchResponse> {
  return fetchLegalResearch<LegalSearchResponse>("/api/legal/search", {
    method: "POST",
    body: JSON.stringify({
      query: params.query,
      mode: params.mode,
      court: params.court,
      yearFrom: params.yearFrom,
      yearTo: params.yearTo,
      minRelevance: params.minRelevance,
      limit: params.limit,
    }),
  })
}

export async function searchLegalSection(
  query: string,
  limit = 10,
): Promise<LegalSearchResponse> {
  const section = await fetchLegalResearch<LegalSectionResponse>(
    `/api/legal/section?query=${encodeURIComponent(query)}&limit=${limit}`,
    { method: "GET" },
  )
  return {
    query: section.query,
    queryUnderstanding: section.queryUnderstanding,
    results: section.authorities,
    requestedProvision: section.requestedProvision,
    actQuery: section.actQuery,
    message: section.message,
    providerStatus: section.providerStatus,
    providerMessage: section.providerMessage,
    attribution: section.attribution,
  }
}

export async function analyzeQuestion(
  question: string,
  mode: SearchMode = "keyword",
): Promise<LegalAnalysis> {
  return fetchLegalResearch<LegalAnalysis>("/api/legal/analyze", {
    method: "POST",
    body: JSON.stringify({ query: question, mode }),
  })
}

export async function predictOutcome(request: OutcomeRequest): Promise<OutcomePrediction> {
  return apiFetch<OutcomePrediction>("/api/outcome/predict", {
    method: "POST",
    body: JSON.stringify(request),
  })
}

export async function listCases(): Promise<LegalCase[]> {
  return apiFetch<LegalCase[]>("/api/cases")
}

export async function getCase(id: string): Promise<LegalCase> {
  return apiFetch<LegalCase>(`/api/legal/case/${id}`)
}

export async function getSimilarCases(id: string) {
  return apiFetch<SimilarCase[]>(`/api/cases/${encodeURIComponent(id)}/similar`)
}

export async function getResearchHistory(limit = 100): Promise<ResearchHistoryEvent[]> {
  return apiFetch<ResearchHistoryEvent[]>(`/api/history?limit=${limit}`)
}

// GET /api/evaluation
export async function getEvaluation() {
  return apiFetch("/api/evaluation")
}

// GET /api/experiments
export async function listExperiments() {
  return apiFetch("/api/experiments")
}

// POST /api/documents/upload
export interface DocumentUploadMetadata {
  caseName?: string
  court?: string
  citation?: string
  date?: string
  outcome?: string
}

export async function uploadDocument(file: File, metadata: DocumentUploadMetadata = {}): Promise<UploadResponse> {
  const body = new FormData()
  body.append("file", file)
  for (const [key, value] of Object.entries(metadata)) {
    if (value) body.append(key, value)
  }
  return apiFetch<UploadResponse>("/api/documents/upload", { method: "POST", body })
}

export async function deleteDocument(id: string): Promise<void> {
  await apiFetch(`/api/documents/${id}`, { method: "DELETE" })
}

// GET /api/documents
export async function listDocuments() {
  const records = await apiFetch<{
    id: string
    caseName: string
    court: string
    date: string
    citationCount: number
    citation: string
    outcome: string
    chunkCount: number
    processingStatus: string
  }[]>("/api/documents")
  return records.map((record) => ({
    id: record.id,
    fileName: record.caseName,
    court: record.court,
    citation: record.citation,
    outcome: record.outcome,
    year: Number(record.date.slice(0, 4)),
    citations: record.citationCount,
    chunks: record.chunkCount,
    status: record.processingStatus as "uploaded" | "processing" | "processed" | "indexed" | "failed",
    uploadedAt: record.date,
  }))
}

// GET /api/dashboard
export async function getDashboard(): Promise<DashboardSummary> {
  return apiFetch<DashboardSummary>("/api/dashboard")
}

export async function getCitationGraph() {
  return apiFetch("/api/citation-graph")
}

export async function getMonitoring() {
  return apiFetch("/api/monitoring")
}

export async function getPipeline() {
  return apiFetch("/api/pipeline")
}

export async function getCalibration() {
  return apiFetch("/api/calibration")
}
