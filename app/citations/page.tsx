"use client"

import { AlertCircle, FileCheck2, ShieldCheck } from "lucide-react"
import Link from "next/link"
import { useEffect, useState } from "react"
import { VerificationTable } from "@/components/citations/verification-table"
import { PageHeader } from "@/components/shared/page-header"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { useDocuments } from "@/lib/hooks"
import { verifyLegalCitation } from "@/lib/api/legal"
import type { LegalCitationVerification } from "@/lib/types"

export default function CitationsPage() {
  const { data: documents, isLoading, error: documentsError } = useDocuments()
  const [claim, setClaim] = useState("")
  const [caseId, setCaseId] = useState("")
  const [result, setResult] = useState<LegalCitationVerification | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!caseId && documents?.length) setCaseId(documents[0].id)
  }, [caseId, documents])

  async function verify() {
    setLoading(true)
    setError(null)
    setResult(null)
    try {
      setResult(await verifyLegalCitation({ claim, caseId }))
    } catch (err) {
      setError(err instanceof Error ? err.message : "Citation verification failed.")
    } finally {
      setLoading(false)
    }
  }

  if (!isLoading && (documentsError || !documents?.length)) {
    return (
      <>
        <PageHeader title="Citation Verification" subtitle="Compare a claim with the text of its selected source judgment." />
        <Empty className="border border-dashed">
          <EmptyHeader>
            <EmptyMedia variant="icon"><ShieldCheck /></EmptyMedia>
            <EmptyTitle>{documentsError ? "Document service unavailable" : "No legal documents available. Upload a document to begin."}</EmptyTitle>
            <EmptyDescription>{documentsError?.message ?? "Citation checks require an indexed source judgment."}</EmptyDescription>
          </EmptyHeader>
          {!documentsError && <Button nativeButton={false} render={<Link href="/documents" />}>Open documents</Button>}
        </Empty>
      </>
    )
  }

  return (
    <>
      <PageHeader
        title="Citation Verification"
        subtitle="Compare a claim with the text of its selected source judgment."
      />

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-sm"><ShieldCheck className="size-4" />Claim under review</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <FieldGroup className="grid gap-4 md:grid-cols-[1fr_320px]">
            <Field>
              <FieldLabel htmlFor="claim">Claim text</FieldLabel>
              <Textarea id="claim" rows={4} value={claim} onChange={(event) => setClaim(event.target.value)} placeholder="Enter a factual statement to check against the judgment." />
            </Field>
            <Field>
              <FieldLabel>Cited judgment</FieldLabel>
              <Select value={caseId} onValueChange={(value) => setCaseId(value as string)}>
                <SelectTrigger className="w-full" disabled={isLoading || !documents?.length}>
                  <SelectValue placeholder={isLoading ? "Loading judgments…" : "Select a judgment"} />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {documents?.map((document) => (
                      <SelectItem key={document.id} value={document.id}>
                        {[document.citation || document.fileName, document.court].filter(Boolean).join(" · ")}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </Field>
          </FieldGroup>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="max-w-2xl text-xs leading-relaxed text-muted-foreground">
              Only an exact normalized text match is marked supported. Other statuses use content-word overlap and do not establish semantic entailment.
            </p>
            <Button onClick={verify} disabled={loading || !claim.trim() || !caseId}>
              <ShieldCheck data-icon="inline-start" />{loading ? "Checking…" : "Check claim"}
            </Button>
          </div>
        </CardContent>
      </Card>

      {error && <div role="alert" className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive"><AlertCircle className="mt-0.5 size-4 shrink-0" />{error}</div>}
      {result && <VerificationTable rows={[result]} />}
      {!result && !error && (
        <Empty className="min-h-40 border border-dashed">
          <EmptyHeader>
            <EmptyMedia variant="icon"><FileCheck2 /></EmptyMedia>
            <EmptyTitle>{loading ? "Checking claim against source" : "Ready to verify a claim"}</EmptyTitle>
            <EmptyDescription>
              {loading
                ? "Comparing the claim with the selected judgment and retrieving its matching passage."
                : "Enter a claim and select its cited judgment, then choose Check claim. Exact text matches and partial word overlap are reported separately."}
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      )}
    </>
  )
}
