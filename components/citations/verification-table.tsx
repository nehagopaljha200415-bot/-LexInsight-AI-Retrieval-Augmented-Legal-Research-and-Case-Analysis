"use client"

import { FileSearch, Quote } from "lucide-react"
import { useState } from "react"
import { CitationStatusBadge } from "@/components/shared/status-badge"
import { ScoreBar } from "@/components/shared/score-bar"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Separator } from "@/components/ui/separator"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { cn } from "@/lib/utils"
import type { CitationVerification, LegalCitationVerification } from "@/lib/types"

type VerificationRow = CitationVerification | LegalCitationVerification

const finalResult: Record<VerificationRow["status"], { label: string; className: string }> = {
  verified: { label: "Verified", className: "text-success" },
  Verified: { label: "Verified", className: "text-success" },
  partial: { label: "Partially Supported", className: "text-warning-foreground" },
  "Partially Supported": { label: "Partially Supported", className: "text-warning-foreground" },
  unsupported: { label: "Unsupported", className: "text-destructive" },
  Unsupported: { label: "Unsupported", className: "text-destructive" },
  "Source Not Found": { label: "Source Not Found", className: "text-muted-foreground" },
}

export function VerificationTable({ rows }: { rows: VerificationRow[] }) {
  const [selected, setSelected] = useState<VerificationRow | null>(null)

  return (
    <>
      <Card>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="min-w-[240px]">Claim</TableHead>
                <TableHead>Citation</TableHead>
                <TableHead>Source</TableHead>
                <TableHead className="w-[150px]">Claim coverage</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Evidence</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row) => (
                <TableRow key={row.id}>
                  <TableCell className="max-w-[280px] text-sm font-medium">
                    {row.claim}
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {row.citation}
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {row.source}
                  </TableCell>
                  <TableCell>
                    <ScoreBar
                      label=""
                      value={row.similarity}
                      tone={
                        row.status === "verified" || row.status === "Verified"
                          ? "success"
                          : row.status === "partial" || row.status === "Partially Supported"
                            ? "warning"
                            : "primary"
                      }
                    />
                  </TableCell>
                  <TableCell>
                    <CitationStatusBadge status={row.status} />
                  </TableCell>
                  <TableCell className="text-right">
                    <Button
                      variant="outline"
                      size="xs"
                      onClick={() => setSelected(row)}
                    >
                      <FileSearch data-icon="inline-start" />
                      View
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </Card>

      <Dialog
        open={selected !== null}
        onOpenChange={(open) => {
          if (!open) setSelected(null)
        }}
      >
        <DialogContent className="max-w-lg">
          {selected && (
            <>
              <DialogHeader>
                <DialogTitle>Citation Evidence</DialogTitle>
                <DialogDescription>
                  Text comparison of a claim with its selected source judgment.
                </DialogDescription>
              </DialogHeader>
              <div className="flex flex-col gap-4">
                <div className="flex flex-col gap-1">
                  <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Generated Claim
                  </span>
                  <p className="text-sm text-foreground/85">“{selected.claim}”</p>
                </div>
                <div className="flex flex-col gap-1">
                  <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Cited Judgment
                  </span>
                  {(() => {
                    const sourceUrl = "sourceUrl" in selected
                      ? selected.sourceProvider === "Uploaded corpus" && selected.caseId
                        ? `/cases/${selected.caseId}`
                        : selected.sourceUrl
                      : `/cases/${selected.caseId}`
                    return sourceUrl ? (
                      <a href={sourceUrl} target={sourceUrl.startsWith("http") ? "_blank" : undefined} rel={sourceUrl.startsWith("http") ? "noreferrer" : undefined} className="text-sm font-medium hover:underline">
                        {selected.citation || selected.source || "Open source"}
                      </a>
                    ) : <span className="text-sm text-muted-foreground">{selected.citation || "Source not resolved"}</span>
                  })()}
                </div>
                <div className="flex flex-col gap-1">
                  <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Relevant Passage
                  </span>
                  <div className="flex items-start gap-2 rounded-lg border border-border bg-muted/40 p-3">
                    <Quote className="mt-0.5 size-4 shrink-0 text-primary" />
                    <p className="text-sm leading-relaxed text-foreground/85">
                      {selected.evidence}
                    </p>
                  </div>
                  <span className="text-xs text-muted-foreground">
                    {selected.source}
                  </span>
                </div>
                <Separator />
                <div className="flex flex-col gap-3">
                  <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Verification Analysis
                  </span>
                  <ScoreBar
                    label="Claim-term coverage"
                    value={selected.similarity}
                    tone="info"
                  />
                  <ScoreBar
                    label="Exact-text match"
                    value={selected.supportScore}
                    tone="success"
                  />
                </div>
                <div className="flex items-center justify-between rounded-lg border border-border bg-muted/30 px-3 py-2.5">
                  <span className="text-sm text-muted-foreground">
                    Final result
                  </span>
                  <span
                    className={cn(
                      "font-serif text-sm font-semibold tracking-wide",
                      finalResult[selected.status].className,
                    )}
                  >
                    {finalResult[selected.status].label}
                  </span>
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}
