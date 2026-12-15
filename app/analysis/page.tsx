"use client"

import { AlertCircle, Search, Sparkles } from "lucide-react"
import { useState, type KeyboardEvent } from "react"
import { ResultCard } from "@/components/search/result-card"
import { PageHeader } from "@/components/shared/page-header"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "@/components/ui/input-group"
import { Skeleton } from "@/components/ui/skeleton"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { analyzeQuestion } from "@/lib/api/legal"
import type { LegalAnalysis, SearchMode } from "@/lib/types"

export default function AnalysisPage() {
  const [query, setQuery] = useState("")
  const [mode, setMode] = useState<SearchMode>("keyword")
  const [analysis, setAnalysis] = useState<LegalAnalysis | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function runAnalysis() {
    if (!query.trim() || loading) return
    setLoading(true)
    setError(null)
    setAnalysis(null)
    try {
      const response = await analyzeQuestion(query.trim(), mode)
      setAnalysis(response)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Evidence retrieval failed. Check the API connection and try again.")
    } finally {
      setLoading(false)
    }
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter" && !event.nativeEvent.isComposing && event.keyCode !== 229) {
      event.preventDefault()
      runAnalysis()
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="AI Legal Analysis"
        subtitle="Review verbatim source passages relevant to a legal question. No unsourced legal conclusions are generated."
      />
      <Card>
        <CardContent className="flex flex-col gap-4">
          <InputGroup className="h-11">
            <InputGroupAddon><Search /></InputGroupAddon>
            <InputGroupInput
              aria-label="Legal analysis question"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={onKeyDown}
              placeholder="Ask a legal question to retrieve relevant source passages"
            />
            <InputGroupAddon align="inline-end">
              <InputGroupButton onClick={runAnalysis} disabled={loading || !query.trim()}>
                {loading ? "Searching…" : "Retrieve evidence"}
              </InputGroupButton>
            </InputGroupAddon>
          </InputGroup>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-col gap-2">
              <span className="text-xs font-medium text-muted-foreground">Retrieval mode</span>
              <ToggleGroup
                value={[mode]}
                onValueChange={(value) => {
                  const next = (value as string[])[0]
                  if (next) setMode(next as SearchMode)
                }}
                className="w-fit"
              >
                <ToggleGroupItem value="keyword">Keyword</ToggleGroupItem>
                <ToggleGroupItem value="semantic">Semantic</ToggleGroupItem>
                <ToggleGroupItem value="hybrid">Hybrid</ToggleGroupItem>
              </ToggleGroup>
            </div>
            <p className="max-w-lg text-xs text-muted-foreground">
              Keyword retrieval avoids initializing embeddings and is faster on first use. Semantic and hybrid modes remain available and may take longer on their first request. Review each source before relying on it.
            </p>
          </div>
        </CardContent>
      </Card>

      {loading ? (
        <div className="flex flex-col gap-3" aria-live="polite">
          <p className="text-sm text-muted-foreground">Retrieving source evidence…</p>
          {[0, 1, 2].map((item) => (
            <Card key={item}><CardContent className="flex flex-col gap-3 py-5"><Skeleton className="h-5 w-2/3" /><Skeleton className="h-3 w-1/3" /><Skeleton className="h-16 w-full" /></CardContent></Card>
          ))}
        </div>
      ) : error ? (
        <Empty className="border border-dashed border-destructive/40">
          <EmptyHeader>
            <EmptyMedia variant="icon"><AlertCircle /></EmptyMedia>
            <EmptyTitle>Evidence retrieval unavailable</EmptyTitle>
            <EmptyDescription>{error}</EmptyDescription>
          </EmptyHeader>
          <Button variant="outline" onClick={runAnalysis} disabled={!query.trim()}>Try again</Button>
        </Empty>
      ) : analysis ? (
        <section className="flex flex-col gap-3" aria-label="Retrieved legal sources">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold">Extractive answer and evidence</h2>
              <p className="text-xs text-muted-foreground">{analysis.excerpts.length} source passage{analysis.excerpts.length === 1 ? "" : "s"} · {mode} retrieval</p>
            </div>
            {analysis.providerMessage && analysis.providerStatus !== "available" && (
              <p role="status" className="rounded-md border border-warning/30 bg-warning/10 p-3 text-sm text-warning-foreground">{analysis.providerMessage}</p>
            )}
            {analysis.attribution && (
              <a href={analysis.attribution.url} target="_blank" rel="noreferrer" aria-label={analysis.attribution.label} className="w-fit">
                <img src={analysis.attribution.imageUrl} alt={analysis.attribution.label} className="h-8 max-w-full object-contain" />
              </a>
            )}
            <Card>
              <CardContent className="flex flex-col gap-2">
                <h3 className="text-sm font-semibold">Answer (verbatim excerpts only)</h3>
                {analysis.answer
                  ? <p className="whitespace-pre-wrap text-sm leading-relaxed">{analysis.answer}</p>
                  : <p className="text-sm text-muted-foreground">No answer was produced because no source passage was retrieved.</p>}
              </CardContent>
            </Card>
            <Card>
              <CardContent className="flex flex-col gap-2">
                <h3 className="text-sm font-semibold">Query understanding</h3>
                <p className="text-sm text-muted-foreground">
                  {[
                    analysis.queryUnderstanding.act,
                    analysis.queryUnderstanding.section && `Section ${analysis.queryUnderstanding.section}`,
                    analysis.queryUnderstanding.article && `Article ${analysis.queryUnderstanding.article}`,
                    analysis.queryUnderstanding.caseName,
                    analysis.queryUnderstanding.legalTopic,
                  ].filter(Boolean).join(" · ") || "No specific act, provision, case name, or topic detected."}
                </p>
                <p className="text-xs text-muted-foreground">
                  Keywords: {analysis.queryUnderstanding.keywords.join(", ") || "None"}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="flex flex-col gap-2">
                <h3 className="text-sm font-semibold">Uncertainty</h3>
                <p className="text-sm">
                  {analysis.uncertainty.confidence === null
                    ? "Confidence unavailable for provider-ranked results."
                    : `Heuristic confidence: ${(analysis.uncertainty.confidence * 100).toFixed(0)}%`}
                  {" · "}Supporting authorities: {analysis.uncertainty.supportingAuthorities}
                </p>
                <ul className="list-disc pl-5 text-xs text-muted-foreground">
                  {analysis.uncertainty.explanation.map((reason) => <li key={reason}>{reason}</li>)}
                </ul>
              </CardContent>
            </Card>
            {analysis.excerpts.length ? (
              analysis.excerpts.map(({ authority, page, paragraph }, index) => (
                <div key={`${authority.sourceProvider}-${authority.caseId}-${index}`} className="flex flex-col gap-2">
                  <ResultCard result={authority} />
                  <p className="text-xs text-muted-foreground">
                    Evidence location: {page !== null ? `page ${page}` : "page unavailable"}
                    {paragraph !== null ? `, paragraph ${paragraph}` : ""}
                  </p>
                </div>
              ))
            ) : (
              <Empty className="border border-dashed">
                <EmptyHeader>
                  <EmptyMedia variant="icon"><Sparkles /></EmptyMedia>
                  <EmptyTitle>No matching source passages</EmptyTitle>
                  <EmptyDescription>{analysis.providerMessage ?? analysis.message ?? "Try a broader question, or add searchable source documents to the corpus."}</EmptyDescription>
                </EmptyHeader>
              </Empty>
            )}
          </section>
      ) : (
        <Empty className="border border-dashed">
          <EmptyHeader>
            <EmptyMedia variant="icon"><Sparkles /></EmptyMedia>
            <EmptyTitle>Start an evidence review</EmptyTitle>
            <EmptyDescription>Enter a legal question above to retrieve relevant passages with their source and ranking.</EmptyDescription>
          </EmptyHeader>
        </Empty>
      )}
    </div>
  )
}