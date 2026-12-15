"use client"

import { BookOpen, Quote } from "lucide-react"
import Link from "next/link"
import { ResultCard } from "@/components/search/result-card"
import { CitationStatusBadge, ConfidenceBadge } from "@/components/shared/status-badge"
import { Badge } from "@/components/ui/badge"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { formatPercent } from "@/lib/format"
import type { RagAnalysis } from "@/lib/types"

function ReasoningWithCitations({
  text,
  analysis,
}: {
  text: string
  analysis: RagAnalysis
}) {
  const parts = text.split(/(\[\d+\])/g)
  return (
    <p className="text-sm leading-7 text-foreground/85">
      {parts.map((part, i) => {
        const match = part.match(/^\[(\d+)\]$/)
        if (match) {
          const idx = Number(match[1])
          const cite = analysis.citations.find((c) => c.index === idx)
          if (cite) {
            return (
              <Link
                key={i}
                href={`/cases/${cite.caseId}`}
                className="mx-0.5 inline-flex items-center rounded bg-primary/12 px-1 align-super text-[10px] font-semibold text-primary hover:bg-primary/20"
              >
                {idx}
              </Link>
            )
          }
        }
        return <span key={i}>{part}</span>
      })}
    </p>
  )
}

export function AnalysisResult({ analysis }: { analysis: RagAnalysis }) {
  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2 font-serif text-lg">
              AI Analysis
            </CardTitle>
            <ConfidenceBadge level={analysis.confidence} />
          </div>
          <CardDescription>
            Evidence-grounded response to: “{analysis.query}”
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-2">
          <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Summary
          </span>
          <p className="text-sm leading-7 text-foreground/85">
            {analysis.summary}
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Legal Reasoning</CardTitle>
          <CardDescription>
            Grounded in retrieved evidence. Superscript numbers link to sources.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ReasoningWithCitations text={analysis.reasoning} analysis={analysis} />
        </CardContent>
      </Card>

      <div className="flex flex-col gap-2">
        <h3 className="font-serif text-base font-semibold">Relevant Precedents</h3>
        {analysis.precedents.map((p, index) => (
          <ResultCard
            key={p.caseId}
            result={{
              ...p,
              sourceProvider: "Uploaded corpus",
              sourceUrl: `/api/cases/${p.caseId}`,
              resultType: "uploaded_document",
              rank: index + 1,
            }}
          />
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Evidence</CardTitle>
          <CardDescription>Source passages used to ground the answer.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          {analysis.evidence.map((e, i) => (
            <div
              key={i}
              className="flex flex-col gap-2 rounded-lg border border-border bg-muted/30 p-3"
            >
              <div className="flex items-start gap-2">
                <Quote className="mt-0.5 size-4 shrink-0 text-primary" />
                <p className="text-sm leading-relaxed text-foreground/85">
                  {e.text}
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 pl-6 text-xs text-muted-foreground">
                <Link
                  href={`/cases/${e.caseId}`}
                  className="font-medium text-foreground hover:underline"
                >
                  {e.caseName}
                </Link>
                <span className="tabular-nums">
                  Page {e.page}, ¶{e.paragraph} · similarity{" "}
                  {e.similarity.toFixed(2)}
                </span>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Citations</CardTitle>
          <CardDescription>
            Each claim citation is automatically checked against its source.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-2">
          {analysis.citations.map((c) => (
            <div
              key={c.index}
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border px-3 py-2"
            >
              <Link
                href={`/cases/${c.caseId}`}
                className="flex items-center gap-2 text-sm hover:underline"
              >
                <Badge variant="secondary">[{c.index}]</Badge>
                <span className="font-medium">
                  {c.caseName}, {c.year}
                </span>
              </Link>
              <div className="flex items-center gap-2">
                <CitationStatusBadge status={c.status} />
                <Link
                  href={`/cases/${c.caseId}`}
                  className="text-muted-foreground hover:text-foreground"
                  aria-label="Open source judgment"
                >
                  <BookOpen className="size-4" />
                </Link>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  )
}
