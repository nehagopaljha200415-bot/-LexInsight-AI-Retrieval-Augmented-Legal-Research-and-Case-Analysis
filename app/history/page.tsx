"use client"

import { BookOpen, Clock3, Search } from "lucide-react"
import Link from "next/link"
import { PageHeader } from "@/components/shared/page-header"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import { Skeleton } from "@/components/ui/skeleton"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { useResearchHistory } from "@/lib/hooks"

function formatTimestamp(value: string) {
  const parsed = new Date(value)
  return Number.isNaN(parsed.getTime())
    ? value
    : new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(parsed)
}

export default function HistoryPage() {
  const { data, error, isLoading } = useResearchHistory()
  const events = Array.isArray(data) ? data : []

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Research History"
        subtitle="Searches and source documents opened from this workspace, saved by the backend."
      />
      {isLoading ? (
        <Card><CardContent className="flex flex-col gap-3 p-5">{[0, 1, 2].map((item) => <Skeleton key={item} className="h-10 w-full" />)}</CardContent></Card>
      ) : error ? (
        <Empty className="border border-dashed border-destructive/40">
          <EmptyHeader><EmptyMedia variant="icon"><Clock3 /></EmptyMedia><EmptyTitle>History unavailable</EmptyTitle><EmptyDescription>{error.message}</EmptyDescription></EmptyHeader>
        </Empty>
      ) : events.length === 0 ? (
        <Empty className="min-h-52 border border-dashed">
          <EmptyHeader><EmptyMedia variant="icon"><Clock3 /></EmptyMedia><EmptyTitle>No research history yet</EmptyTitle><EmptyDescription>Run a search or open a source document. Both will appear here.</EmptyDescription></EmptyHeader>
          <Button nativeButton={false} render={<Link href="/search" />}>Start a search</Button>
        </Empty>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>Recent activity</CardTitle>
            <CardDescription>{events.length} latest searches and opened documents</CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Activity</TableHead>
                    <TableHead>Details</TableHead>
                    <TableHead className="text-right">Time</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {events.map((event) => {
                    const isSearch = event.kind === "search"
                    const label = isSearch ? event.query || "Untitled search" : event.documentName || event.documentId || "Untitled document"
                    const href = isSearch
                      ? `/search?query=${encodeURIComponent(event.query ?? "")}`
                      : `/cases/${encodeURIComponent(event.documentId ?? "")}`
                    return (
                      <TableRow key={event.id}>
                        <TableCell>
                          <span className="flex items-center gap-2 text-xs text-muted-foreground">
                            {isSearch ? <Search className="size-3.5" /> : <BookOpen className="size-3.5" />}
                            {isSearch ? "Search" : "Opened document"}
                          </span>
                        </TableCell>
                        <TableCell className="min-w-[240px]">
                          <Link href={href} className="font-medium hover:underline">{label}</Link>
                          <span className="mt-1 block text-xs text-muted-foreground">
                            {isSearch
                              ? `${event.resultCount ?? 0} results${event.mode ? ` · ${event.mode}` : ""}`
                              : [event.sourceProvider, event.documentId].filter(Boolean).join(" · ")}
                          </span>
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-right text-xs text-muted-foreground">{formatTimestamp(event.occurredAt)}</TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  )
}