"use client"

import { Search, SlidersHorizontal } from "lucide-react"
import Link from "next/link"
import { useEffect, useState, type KeyboardEvent } from "react"
import { ResultCard } from "@/components/search/result-card"
import { SearchFilters } from "@/components/search/search-filters"
import { PageHeader } from "@/components/shared/page-header"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group"
import { Skeleton } from "@/components/ui/skeleton"
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@/components/ui/toggle-group"
import { searchLegalAuthorities, searchLegalSection } from "@/lib/api/legal"
import { useDocuments } from "@/lib/hooks"
import type { SearchFilterValues } from "@/components/search/search-filters"
import type { LegalSearchResponse, SearchMode } from "@/lib/types"

const modeCopy: Record<SearchMode, string> = {
  keyword: "Fast uploaded-corpus matching without initializing embeddings. External providers return their own ranked results.",
  semantic: "Uploaded documents use chunk embeddings and may take longer on first use. External providers return their own ranked results.",
  hybrid: "Uploaded-document results combine BM25 and vector scores; external results retain provider ranking.",
}

export default function SearchPage() {
  const { data: documents } = useDocuments()
  const [query, setQuery] = useState("")
  const [mode, setMode] = useState<SearchMode>("keyword")
  const [filters, setFilters] = useState<SearchFilterValues>({ court: "", yearFrom: undefined, yearTo: undefined, minRelevance: 0 })
  const [results, setResults] = useState<LegalSearchResponse | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function runSearch(queryOverride = query) {
    if (!queryOverride.trim() || loading) return
    setLoading(true)
    setError(null)
    try {
      const queryText = queryOverride.trim()
      const isSectionQuery = /^(?:section|sec\.?|article)\s+[0-9a-z-]+/i.test(queryText)
      const res = isSectionQuery
        ? await searchLegalSection(queryText)
        : await searchLegalAuthorities({
            query: queryText,
            mode,
            court: filters.court.trim() || undefined,
            yearFrom: filters.yearFrom,
            yearTo: filters.yearTo,
            minRelevance: filters.minRelevance,
          })
      setResults({
        query: res.query ?? queryText,
        queryUnderstanding: res.queryUnderstanding,
        results: Array.isArray(res.results) ? res.results : [],
        message: res.message ?? (Array.isArray(res.results) && res.results.length === 0 ? "No relevant legal authority found." : null),
        providerStatus: res.providerStatus ?? "not_configured",
        providerMessage: res.providerMessage ?? null,
        attribution: res.attribution ?? null,
      })
    } catch (err) {
      setResults(null)
      setError(err instanceof Error ? err.message : "Search failed. Check the API connection and try again.")
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    const savedQuery = new URLSearchParams(window.location.search).get("query")
    if (savedQuery) {
      setQuery(savedQuery)
      void runSearch(savedQuery)
    }
  }, [])

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (
      e.key === "Enter" &&
      !e.nativeEvent.isComposing &&
      e.keyCode !== 229
    ) {
      e.preventDefault()
      runSearch()
    }
  }

  return (
    <>
      <PageHeader
        title="Legal Case Search"
        subtitle="Search uploaded judgments and connected legal sources with traceable source links."
      />

      <Card>
        <CardContent className="flex flex-col gap-4">
          <InputGroup className="h-11">
            <InputGroupAddon>
              <Search />
            </InputGroupAddon>
            <InputGroupInput
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={onKeyDown}
              placeholder="Search legal questions, cases, statutes, or legal concepts..."
              aria-label="Legal search query"
            />
            <InputGroupAddon align="inline-end">
              <InputGroupButton
                variant="default"
                size="sm"
                onClick={() => void runSearch()}
                disabled={loading}
              >
                Search
              </InputGroupButton>
            </InputGroupAddon>
          </InputGroup>

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-col gap-2">
              <span className="text-xs font-medium text-muted-foreground">
                Search Mode
              </span>
              <ToggleGroup
                value={[mode]}
                onValueChange={(v) => {
                  const next = (v as string[])[0]
                  if (next) setMode(next as SearchMode)
                }}
                className="w-fit"
              >
                <ToggleGroupItem value="keyword">Keyword</ToggleGroupItem>
                <ToggleGroupItem value="semantic">Semantic</ToggleGroupItem>
                <ToggleGroupItem value="hybrid">Hybrid</ToggleGroupItem>
              </ToggleGroup>
            </div>
            <p className="max-w-sm text-xs text-muted-foreground text-pretty">
              {modeCopy[mode]}
            </p>
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[260px_1fr]">
        <Card className="h-fit lg:sticky lg:top-20">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-sm">
              <SlidersHorizontal className="size-4" />
              Filters
            </CardTitle>
          </CardHeader>
          <CardContent>
            <SearchFilters
              values={filters}
              onChange={setFilters}
            />
          </CardContent>
        </Card>

        <div className="flex flex-col gap-4">
          {loading ? (
            <>
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <span className="size-2 animate-pulse rounded-full bg-primary" />
                Retrieving relevant judgments...
              </div>
              {[0, 1, 2].map((i) => (
                <Card key={i}>
                  <CardContent className="flex flex-col gap-3 py-2">
                    <Skeleton className="h-5 w-2/3" />
                    <Skeleton className="h-3 w-1/3" />
                    <Skeleton className="h-16 w-full" />
                    <Skeleton className="h-8 w-1/2" />
                  </CardContent>
                </Card>
              ))}
            </>
          ) : error ? (
            <Empty className="rounded-xl border border-dashed border-destructive/40">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <Search />
                </EmptyMedia>
                <EmptyTitle>Search unavailable</EmptyTitle>
                <EmptyDescription>{error}</EmptyDescription>
              </EmptyHeader>
              <Button variant="outline" onClick={() => void runSearch()}>Try again</Button>
            </Empty>
          ) : results === null ? (
            <Empty className="rounded-xl border border-dashed border-border">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <Search />
                </EmptyMedia>
                <EmptyTitle>Start a legal search</EmptyTitle>
                <EmptyDescription>
                  Enter a legal question or concept above and choose a retrieval
                  mode to surface relevant precedents.
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : results.results.length === 0 ? (
            <Empty className="rounded-xl border border-dashed border-border">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <Search />
                </EmptyMedia>
                <EmptyTitle>{results.message ?? "No relevant legal authority found."}</EmptyTitle>
                <EmptyDescription>
                  {results.providerMessage ?? "Try another query or broaden the legal issue."}
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : (
            <>
              {results.providerMessage && results.providerStatus !== "available" && (
                <p role="status" className="rounded-md border border-warning/30 bg-warning/10 p-3 text-sm text-warning-foreground">{results.providerMessage}</p>
              )}
              {results.attribution && (
                <a href={results.attribution.url} target="_blank" rel="noreferrer" aria-label={results.attribution.label} className="w-fit">
                  <img src={results.attribution.imageUrl} alt={results.attribution.label} className="h-8 max-w-full object-contain" />
                </a>
              )}
              {results.requestedProvision && (
                <p className="text-sm font-medium">
                  {`Provision ${results.requestedProvision}${results.actQuery ? ` · ${results.actQuery}` : ""}`}
                </p>
              )}
              <p className="text-sm text-muted-foreground">
                {results.results.length} source-backed results · {results.requestedProvision ? "section search" : `${mode} retrieval`}
              </p>
              {results.results.map((r) => (
                <ResultCard key={r.caseId} result={r} />
              ))}
            </>
          )}
        </div>
      </div>
    </>
  )
}
