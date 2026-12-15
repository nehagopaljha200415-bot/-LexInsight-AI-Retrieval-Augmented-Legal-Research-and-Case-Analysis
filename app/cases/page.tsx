"use client"

import { ArrowUpRight, BookOpen, Search } from "lucide-react"
import Link from "next/link"
import { useMemo, useState } from "react"
import { PageHeader } from "@/components/shared/page-header"
import { OutcomeBadge } from "@/components/shared/status-badge"
import { TableSkeleton } from "@/components/shared/loading"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group"
import { formatDate } from "@/lib/format"
import { useCases } from "@/lib/hooks"

export default function CasesPage() {
  const { data, error, isLoading } = useCases()
  const [q, setQ] = useState("")

  const filtered = useMemo(() => {
    if (!data) return []
    const term = q.trim().toLowerCase()
    if (!term) return data
    return data.filter(
      (c) =>
        c.caseName.toLowerCase().includes(term) ||
        c.court.toLowerCase().includes(term) ||
        c.legalDomain.toLowerCase().includes(term),
    )
  }, [data, q])

  return (
    <>
      <PageHeader
        title="Case Explorer"
        subtitle="Browse the indexed corpus of legal judgments with metadata, issues, and outcomes."
      />

      <InputGroup className="h-10 max-w-md">
        <InputGroupAddon>
          <Search />
        </InputGroupAddon>
        <InputGroupInput
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Filter by case name, court, or domain..."
          aria-label="Filter cases"
        />
      </InputGroup>

      {isLoading ? (
        <TableSkeleton rows={6} />
      ) : error ? (
        <Empty className="border border-dashed border-destructive/40"><EmptyHeader><EmptyMedia variant="icon"><Search /></EmptyMedia><EmptyTitle>Case Explorer unavailable</EmptyTitle><EmptyDescription>{error.message}</EmptyDescription></EmptyHeader></Empty>
      ) : !data?.length ? (
        <Empty className="border border-dashed"><EmptyHeader><EmptyMedia variant="icon"><BookOpen /></EmptyMedia><EmptyTitle>No legal documents available. Upload a document to begin.</EmptyTitle><EmptyDescription>Uploaded judgments appear here with their stored metadata and source text.</EmptyDescription></EmptyHeader><Button nativeButton={false} render={<Link href="/documents" />}>Open documents</Button></Empty>
      ) : filtered.length === 0 ? (
        <Empty className="border border-dashed"><EmptyHeader><EmptyMedia variant="icon"><Search /></EmptyMedia><EmptyTitle>No matching documents</EmptyTitle><EmptyDescription>Change the filter to search the indexed corpus.</EmptyDescription></EmptyHeader></Empty>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {filtered.map((c) => (
            <Card key={c.id} className="justify-between">
              <CardContent className="flex flex-col gap-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex flex-col gap-1">
                    <Link
                      href={`/cases/${c.id}`}
                      className="font-serif text-base font-medium hover:underline"
                    >
                      {c.caseName}
                    </Link>
                    <p className="text-xs text-muted-foreground">
                      {c.court} · {formatDate(c.date)} · {c.id}
                    </p>
                  </div>
                  <OutcomeBadge outcome={c.outcome} />
                </div>
                <p className="line-clamp-2 text-sm text-muted-foreground">
                  {c.summary}
                </p>
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge variant="secondary">{c.legalDomain}</Badge>
                  <Badge variant="outline">{c.caseType}</Badge>
                  <Badge variant="ghost">Cited {c.citationCount}×</Badge>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  className="w-fit"
                  nativeButton={false}
                  render={<Link href={`/cases/${c.id}`} />}
                >
                  <BookOpen data-icon="inline-start" />
                  Open case
                  <ArrowUpRight data-icon="inline-end" />
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </>
  )
}
