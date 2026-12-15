"use client"

import { AlertCircle, Sparkles, TrendingUp } from "lucide-react"
import Link from "next/link"
import { useState } from "react"
import { PredictionPanel } from "@/components/outcomes/prediction-panel"
import { PageHeader } from "@/components/shared/page-header"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { Textarea } from "@/components/ui/textarea"
import { predictOutcome } from "@/lib/api/legal"
import { useDocuments } from "@/lib/hooks"
import type { OutcomePrediction } from "@/lib/types"

export default function OutcomesPage() {
  const { data: documents, isLoading: documentsLoading, error: documentsError } = useDocuments()
  const [court, setCourt] = useState("")
  const [facts, setFacts] = useState("")
  const [legalIssue, setLegalIssue] = useState("")
  const [asOf, setAsOf] = useState("")
  const [precedentCount, setPrecedentCount] = useState(10)
  const [prediction, setPrediction] = useState<OutcomePrediction | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const documentList = Array.isArray(documents) ? documents : []
  const labeledCount = documentList.filter((document: { outcome?: string }) =>
    ["Allowed", "Dismissed", "Partly Allowed", "Remanded"].includes(document.outcome ?? ""),
  ).length

  async function analyze() {
    setLoading(true)
    setPrediction(null)
    setError(null)
    try {
      const result = await predictOutcome({
        facts,
        legalIssue,
        court: court.trim() || undefined,
        asOf: asOf || undefined,
        limit: precedentCount,
      })
      setPrediction(result)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Outcome analysis failed.")
    } finally {
      setLoading(false)
    }
  }

  return (
    <>
      <PageHeader
        title="Outcome Analytics"
        subtitle="Retrieved labeled judgments provide descriptive outcome frequencies and sampling uncertainty."
      />

      <div className="grid gap-3 sm:grid-cols-2">
        <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Source judgments</p><p className="mt-1 text-2xl font-semibold tabular-nums">{documentsLoading ? "—" : documentList.length}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">With recorded outcomes</p><p className="mt-1 text-2xl font-semibold tabular-nums">{documentsLoading ? "—" : labeledCount}</p></CardContent></Card>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[380px_1fr]">
        <Card className="h-fit">
          <CardHeader>
            <CardTitle className="text-sm">Case Input</CardTitle>
          </CardHeader>
          <CardContent>
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor="facts">Case facts</FieldLabel>
                <Textarea
                  id="facts"
                  rows={4}
                  value={facts}
                  placeholder="Describe relevant case facts"
                  onChange={(event) => setFacts(event.target.value)}
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="issue">Legal issue</FieldLabel>
                <Input
                  id="issue"
                  value={legalIssue}
                  placeholder="Enter the legal issue"
                  onChange={(event) => setLegalIssue(event.target.value)}
                />
              </Field>
              <Field>
                <FieldLabel>Court</FieldLabel>
                  <Input id="court" value={court} onChange={(event) => setCourt(event.target.value)} placeholder="Optional court filter" />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field>
                  <FieldLabel htmlFor="date">Date</FieldLabel>
                  <Input id="date" type="date" value={asOf} onChange={(event) => setAsOf(event.target.value)} />
                </Field>
                <Field>
                  <FieldLabel htmlFor="precedents">Retrieved precedents</FieldLabel>
                  <Input id="precedents" type="number" min={1} max={20} value={precedentCount} onChange={(event) => setPrecedentCount(Number(event.target.value))} />
                </Field>
              </div>
              <Button onClick={analyze} disabled={loading || documentsLoading || labeledCount === 0 || !facts.trim() || !legalIssue.trim() || precedentCount < 1 || precedentCount > 20}>
                <TrendingUp data-icon="inline-start" />
                Analyze Outcome
              </Button>
            </FieldGroup>
          </CardContent>
        </Card>

        <div className="flex flex-col gap-4">
          {documentsLoading ? (
            <Skeleton className="h-52 w-full" />
          ) : documentsError ? (
            <Empty className="border border-dashed border-destructive/40">
              <EmptyHeader><EmptyMedia variant="icon"><AlertCircle /></EmptyMedia><EmptyTitle>Document service unavailable</EmptyTitle><EmptyDescription>{documentsError.message}</EmptyDescription></EmptyHeader>
            </Empty>
          ) : labeledCount === 0 ? (
            <Empty className="min-h-52 border border-dashed">
              <EmptyHeader>
                <EmptyMedia variant="icon"><TrendingUp /></EmptyMedia>
                <EmptyTitle>No judgments have recorded outcomes</EmptyTitle>
                <EmptyDescription>
                  {documentList.length
                    ? `${documentList.length} source document${documentList.length === 1 ? " is" : "s are"} available, but none has a verified outcome label. Add labeled judgments before estimating outcome frequencies.`
                    : "Outcome analytics needs uploaded judgments with verified outcome labels. Upload judgments and label each outcome during upload."}
                </EmptyDescription>
              </EmptyHeader>
              <Button nativeButton={false} render={<Link href="/documents" />}>Manage documents</Button>
            </Empty>
          ) : null}
          {error && <div role="alert" className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive"><AlertCircle className="mt-0.5 size-4 shrink-0" />{error}</div>}
          {loading ? (
            <>
              <Skeleton className="h-40 w-full rounded-xl" />
              <Skeleton className="h-52 w-full rounded-xl" />
            </>
          ) : prediction ? (
            <PredictionPanel prediction={prediction} />
          ) : labeledCount > 0 ? (
            <Card className="border-dashed">
              <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
                <div className="flex size-11 items-center justify-center rounded-full bg-muted text-muted-foreground">
                  <Sparkles className="size-5" />
                </div>
                <p className="max-w-sm text-sm text-muted-foreground text-pretty">
                  Add case facts and a legal issue, then analyze to see descriptive frequencies from matching labeled judgments.
                </p>
              </CardContent>
            </Card>
          ) : null}
        </div>
      </div>
    </>
  )
}
