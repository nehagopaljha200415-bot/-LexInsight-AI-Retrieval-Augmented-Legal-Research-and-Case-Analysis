"use client"

import useSWR from "swr"
import type { SimilarCase } from "@/lib/types"
import {
  getCalibration,
  getCase,
  getCitationGraph,
  getDashboard,
  getEvaluation,
  getMonitoring,
  getPipeline,
  getResearchHistory,
  getSimilarCases,
  listCases,
  listDocuments,
  listExperiments,
  uploadDocument,
} from "@/lib/api/legal"

export function useDashboard() {
  return useSWR<any>("dashboard", getDashboard)
}

export function useCases() {
  return useSWR<any>("cases", listCases)
}

export function useCase(id: string) {
  return useSWR<any>(id ? ["case", id] : null, () => getCase(id))
}

export function useSimilarCases(id: string) {
  return useSWR<SimilarCase[]>(id ? ["similar", id] : null, () => getSimilarCases(id))
}

export function useResearchHistory() {
  return useSWR("research-history", () => getResearchHistory())
}

export function useEvaluation() {
  return useSWR<any>("evaluation", getEvaluation)
}

export function useExperiments() {
  return useSWR<any>("experiments", listExperiments)
}

export function useDocuments() {
  return useSWR<any>("documents", listDocuments)
}

export function useCitationGraph() {
  return useSWR<any>("citation-graph", getCitationGraph)
}

export function useMonitoring() {
  return useSWR<any>("monitoring", getMonitoring)
}

export function usePipeline() {
  return useSWR<any>("pipeline", getPipeline)
}

export function useCalibration() {
  return useSWR<any>("calibration", getCalibration)
}

