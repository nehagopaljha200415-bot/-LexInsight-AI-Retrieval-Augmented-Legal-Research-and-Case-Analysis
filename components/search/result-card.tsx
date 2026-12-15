import { ExternalLink, FileText } from "lucide-react"
import Link from "next/link"
import { OutcomeBadge } from "@/components/shared/status-badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { formatDate, formatPercent } from "@/lib/format"
import type { LegalSearchHit } from "@/lib/types"

export function ResultCard({ result }: { result: LegalSearchHit }) {
  const isUploaded = result.resultType === "uploaded_document"
  const detailHref = `/cases/${result.caseId}`
  const sourceHref = isUploaded ? detailHref : result.sourceUrl
  const resultDate = /^\d{4}$/.test(result.date)
    ? result.date
    : result.date
      ? formatDate(result.date)
      : ""

  return (
    <Card>
      <CardHeader className="gap-2">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 flex-col gap-1">
            <CardTitle className="font-serif text-lg">
              <Link
                href={detailHref}
                className="hover:underline"
              >
                {result.caseName}
              </Link>
            </CardTitle>
            <p className="text-xs text-muted-foreground">
              {[result.court, resultDate, result.citation]
                .filter(Boolean)
                .join(" · ") || "Source metadata not supplied"}
            </p>
          </div>
          <div className="flex flex-col items-end gap-1">
            {result.relevanceScore === null ? (
              <span className="text-sm font-medium tabular-nums">Source rank {result.rank}</span>
            ) : (
              <span className="font-serif text-2xl font-semibold tabular-nums text-primary">
                {formatPercent(result.relevanceScore, 0)}
              </span>
            )}
            <span className="text-[11px] text-muted-foreground">
              {result.relevanceScore === null ? "provider order" : "retrieval relevance"}
            </span>
          </div>
        </div>
        {result.outcome !== "Unlabeled" && <OutcomeBadge outcome={result.outcome} />}
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {result.passage ? (
          <blockquote className="border-l-2 border-primary/40 bg-muted/40 px-3 py-2 text-sm leading-relaxed text-foreground/80">
            {result.passage}
          </blockquote>
        ) : (
          <p className="text-sm text-muted-foreground">The source did not provide a searchable passage.</p>
        )}
        <p className="text-xs text-muted-foreground">
          Source: <a href={sourceHref} target={isUploaded ? undefined : "_blank"} rel={isUploaded ? undefined : "noreferrer"} className="underline underline-offset-2">{result.sourceProvider}</a>
        </p>
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="outline"
            nativeButton={false}
            render={<Link href={detailHref} />}
          >
            <FileText data-icon="inline-start" />
            View case
          </Button>
          {!isUploaded && <Button size="sm" variant="ghost" nativeButton={false} render={<a href={result.sourceUrl} target="_blank" rel="noreferrer" />}><ExternalLink data-icon="inline-start" />Open source</Button>}
        </div>
      </CardContent>
    </Card>
  )
}