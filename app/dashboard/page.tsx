"use client"

import {
  Activity,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Clock3,
  FileCheck2,
  FileText,
  Layers3,
  Quote,
  Search,
  Upload,
} from "lucide-react"
import Link from "next/link"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import { Skeleton } from "@/components/ui/skeleton"
import { useDashboard, useResearchHistory } from "@/lib/hooks"
import type { ResearchHistoryEvent } from "@/lib/types"

function formatTimestamp(value: string) {
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) return value
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(parsed)
}

function ActivityItem({ event }: { event: ResearchHistoryEvent }) {
  const isSearch = event.kind === "search"
  const title = isSearch
    ? event.query || "Untitled search"
    : event.documentName || event.documentId || "Opened source"
  const href = isSearch
    ? `/search?query=${encodeURIComponent(event.query ?? "")}`
    : `/cases/${encodeURIComponent(event.documentId ?? "")}`
  const Icon = isSearch ? Search : BookOpen

  return (
    <li className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
      <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
        <Icon className="size-4" />
      </span>
      <div className="min-w-0 flex-1">
        <Link href={href} className="line-clamp-1 text-sm font-medium hover:underline">
          {title}
        </Link>
        <p className="mt-1 text-xs text-muted-foreground">
          {isSearch
            ? `${event.resultCount ?? 0} results${event.mode ? ` · ${event.mode}` : ""}`
            : [event.sourceProvider, event.documentId].filter(Boolean).join(" · ")}
        </p>
      </div>
      <time className="shrink-0 pt-0.5 text-right text-xs text-muted-foreground">
        {formatTimestamp(event.occurredAt)}
      </time>
    </li>
  )
}

export default function DashboardPage() {
  const { data, error, isLoading } = useDashboard()
  const {
    data: historyData,
    error: historyError,
    isLoading: historyLoading,
  } = useResearchHistory()
  const recentEvents = Array.isArray(historyData) ? historyData.slice(0, 5) : []

  if (isLoading) {
    return (
      <div className="flex flex-col gap-6" aria-label="Loading dashboard">
        <div className="flex flex-col gap-2">
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-9 w-52" />
          <Skeleton className="h-4 w-96 max-w-full" />
        </div>
        <Skeleton className="h-48 w-full rounded-2xl" />
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          {Array.from({ length: 4 }, (_, index) => (
            <Skeleton key={index} className="h-28" />
          ))}
        </div>
      </div>
    )
  }

  if (error || !data) {
    return (
      <Empty className="min-h-64 border border-dashed border-destructive/40">
        <EmptyHeader>
          <EmptyMedia variant="icon"><Activity /></EmptyMedia>
          <EmptyTitle>Dashboard unavailable</EmptyTitle>
          <EmptyDescription>{error?.message ?? "Dashboard data could not be loaded."}</EmptyDescription>
        </EmptyHeader>
      </Empty>
    )
  }

  const metrics = [
    {
      label: "Authorities in corpus",
      value: data.documentsTotal,
      detail: "source documents",
      icon: FileText,
    },
    {
      label: "Processed",
      value: data.processedDocuments,
      detail: "searchable documents",
      icon: FileCheck2,
    },
    {
      label: "Extracted citations",
      value: data.totalCitations,
      detail: "from indexed sources",
      icon: Quote,
    },
    {
      label: "Research searches",
      value: data.searchQueries,
      detail: "this session",
      icon: Search,
    },
  ]

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-col gap-1.5">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">
            Research workspace
          </p>
          <h1 className="font-serif text-3xl font-semibold tracking-tight text-balance">
            Dashboard
          </h1>
          <p className="max-w-2xl text-sm text-muted-foreground text-pretty">
            Search legal authorities, review source evidence, and keep your research grounded.
          </p>
        </div>
        <Badge
          variant="outline"
          className="w-fit gap-1.5 border-success/30 bg-success/5 px-2.5 py-1 text-success"
        >
          <span className="size-1.5 rounded-full bg-success" />
          {data.systemStatus}
        </Badge>
      </header>

      <Card className="relative overflow-hidden rounded-2xl border-primary/15 bg-gradient-to-br from-primary/10 via-card to-card">
        <div aria-hidden="true" className="absolute -right-16 -top-24 size-72 rounded-full bg-primary/5 blur-3xl" />
        <CardContent className="relative flex flex-col gap-6 p-5 sm:p-7 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex max-w-2xl flex-col gap-3">
            <div className="flex size-10 items-center justify-center rounded-xl bg-primary text-primary-foreground">
              <Layers3 className="size-5" />
            </div>
            <div className="flex flex-col gap-1.5">
              <h2 className="font-serif text-xl font-semibold tracking-tight sm:text-2xl">
                Find the authority. Follow the evidence.
              </h2>
              <p className="text-sm leading-relaxed text-muted-foreground">
                Combine keyword and semantic retrieval, then inspect the passages and sources behind every result.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button nativeButton={false} render={<Link href="/search" />}>
              <Search data-icon="inline-start" />
              Search authorities
              <ArrowRight data-icon="inline-end" />
            </Button>
            <Button variant="outline" nativeButton={false} render={<Link href="/documents" />}>
              <Upload data-icon="inline-start" />
              Add documents
            </Button>
          </div>
        </CardContent>
      </Card>

      <section aria-label="Corpus overview" className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {metrics.map(({ label, value, detail, icon: Icon }) => (
          <Card key={label} className="min-h-28">
            <CardContent className="flex h-full flex-col justify-between gap-4 p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-muted-foreground sm:text-sm">{label}</span>
                <Icon className="size-4 shrink-0 text-primary/70" />
              </div>
              <div className="flex items-end justify-between gap-2">
                <span className="font-serif text-3xl font-semibold tabular-nums tracking-tight">
                  {value.toLocaleString()}
                </span>
                <span className="pb-1 text-right text-[11px] text-muted-foreground">{detail}</span>
              </div>
            </CardContent>
          </Card>
        ))}
      </section>

      <div className="grid gap-4 lg:grid-cols-[1.2fr_0.8fr]">
        {data.documentsTotal === 0 ? (
          <Card className="rounded-2xl border-dashed">
            <CardContent className="flex h-full flex-col justify-between gap-6 p-5 sm:p-6">
              <div className="flex flex-col gap-3">
                <span className="flex size-10 items-center justify-center rounded-xl bg-muted text-muted-foreground">
                  <FileText className="size-5" />
                </span>
                <div className="flex flex-col gap-1.5">
                  <h2 className="font-serif text-lg font-semibold">Your source corpus is empty</h2>
                  <p className="max-w-xl text-sm leading-relaxed text-muted-foreground">
                    Add permitted judgments to create a searchable workspace. LexInsight will extract text, citations, and passages for evidence-led research.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <Button nativeButton={false} render={<Link href="/documents" />}>
                  <Upload data-icon="inline-start" />
                  Upload a source
                </Button>
                <Button variant="link" nativeButton={false} render={<Link href="/search" />}>
                  Try legal search
                  <ArrowRight data-icon="inline-end" />
                </Button>
              </div>
              <div className="grid gap-3 border-t pt-4 sm:grid-cols-3">
                {[
                  ["01", "Add source documents"],
                  ["02", "Index searchable passages"],
                  ["03", "Review cited evidence"],
                ].map(([number, label]) => (
                  <div key={number} className="flex items-center gap-2 text-xs text-muted-foreground">
                    <span className="font-mono text-[10px] text-primary">{number}</span>
                    <span>{label}</span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        ) : (
          <Card className="rounded-2xl">
            <CardHeader className="flex flex-row items-start justify-between gap-3">
              <div className="flex flex-col gap-1">
                <CardTitle className="font-serif text-lg">Corpus health</CardTitle>
                <p className="text-sm text-muted-foreground">Current indexing and retrieval configuration.</p>
              </div>
              <CheckCircle2 className="size-5 text-success" />
            </CardHeader>
            <CardContent className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl bg-muted/50 p-3">
                <p className="text-xs text-muted-foreground">Storage</p>
                <p className="mt-1 break-all text-sm font-medium">{data.storage}</p>
              </div>
              <div className="rounded-xl bg-muted/50 p-3">
                <p className="text-xs text-muted-foreground">Retrieval</p>
                <p className="mt-1 break-all text-sm font-medium">{data.retrieval}</p>
              </div>
              <div className="flex items-start gap-2 rounded-xl border p-3 sm:col-span-2">
                <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" />
                <p className="text-xs leading-relaxed text-muted-foreground">
                  {data.processedDocuments} of {data.documentsTotal} documents contain searchable text. Review retrieved passages at their source before relying on them.
                </p>
              </div>
            </CardContent>
          </Card>
        )}

        <Card className="rounded-2xl">
          <CardHeader className="flex flex-row items-center justify-between gap-3">
            <div className="flex flex-col gap-1">
              <CardTitle className="font-serif text-lg">Recent activity</CardTitle>
              <p className="text-sm text-muted-foreground">Searches and sources opened in this workspace.</p>
            </div>
            <Button
              variant="ghost"
              size="sm"
              nativeButton={false}
              render={<Link href="/history" />}
              className="shrink-0"
            >
              View history
              <ArrowRight data-icon="inline-end" />
            </Button>
          </CardHeader>
          <CardContent>
            {historyLoading ? (
              <div className="flex flex-col gap-3">
                {[0, 1, 2].map((item) => <Skeleton key={item} className="h-12 w-full" />)}
              </div>
            ) : historyError ? (
              <div role="alert" className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
                <Activity className="mt-0.5 size-4 shrink-0" />
                <span>Recent activity is unavailable: {historyError.message}</span>
              </div>
            ) : recentEvents.length ? (
              <ul className="divide-y">
                {recentEvents.map((event) => <ActivityItem key={event.id} event={event} />)}
              </ul>
            ) : (
              <Empty className="min-h-40 border-0 bg-muted/30">
                <EmptyHeader>
                  <EmptyMedia variant="icon"><Clock3 /></EmptyMedia>
                  <EmptyTitle>No research activity yet</EmptyTitle>
                  <EmptyDescription>Your recent searches and opened sources will appear here.</EmptyDescription>
                </EmptyHeader>
              </Empty>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
