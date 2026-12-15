"use client"

import { BookOpen } from "lucide-react"
import Link from "next/link"
import { OutcomeBadge } from "@/components/shared/status-badge"
import { Badge } from "@/components/ui/badge"
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { formatPercent } from "@/lib/format"
import { useSimilarCases } from "@/lib/hooks"

export function SimilarCasesTable({ caseId }: { caseId: string }) {
  const { data, error, isLoading } = useSimilarCases(caseId)

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader>
          <CardTitle>Similar Cases</CardTitle>
          <CardDescription>
            Uploaded cases use corpus similarity; external cases keep their legal provider's ranking.
          </CardDescription>
        </CardHeader>
        <div className="overflow-x-auto">
          {error ? (
            <p role="alert" className="p-4 text-sm text-destructive">{error.message}</p>
          ) : isLoading || !data ? (
            <div className="flex flex-col gap-2 p-4">
              {[0, 1, 2].map((i) => (
                <Skeleton key={i} className="h-9 w-full" />
              ))}
            </div>
          ) : data.length === 0 ? (
            <Empty className="border-0"><EmptyHeader><EmptyMedia variant="icon"><BookOpen /></EmptyMedia><EmptyTitle>No similar indexed judgments</EmptyTitle><EmptyDescription>Upload more documents to compare this judgment with other sources.</EmptyDescription></EmptyHeader></Empty>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Case</TableHead>
                  <TableHead className="text-right">Similarity</TableHead>
                  <TableHead>Shared Issues</TableHead>
                  <TableHead>Outcome</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.map((s) => (
                  <TableRow key={s.caseId}>
                    <TableCell className="font-medium">
                      <Link
                        href={`/cases/${s.caseId}`}
                        className="hover:underline"
                      >
                        {s.caseName}
                      </Link>
                      <span className="block text-xs text-muted-foreground">
                        {s.court}
                      </span>
                    </TableCell>
                    <TableCell className="text-right tabular-nums font-medium">
                      {s.similarity === null ? `Provider rank ${s.rank ?? "—"}` : formatPercent(s.similarity, 0)}
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1">
                        {s.sharedIssues.map((issue) => (
                          <Badge key={issue} variant="secondary">
                            {issue}
                          </Badge>
                        ))}
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-col items-start gap-1">
                        <OutcomeBadge outcome={s.outcome} />
                        <span className="text-[11px] text-muted-foreground">{s.sourceProvider}</span>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </div>
      </Card>

    </div>
  )
}
