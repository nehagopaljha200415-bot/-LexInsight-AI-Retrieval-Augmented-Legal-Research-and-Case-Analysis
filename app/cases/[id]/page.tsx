"use client"

import {
  ArrowLeft,
  Calendar,
  Gavel,
  Scale,
  Users,
} from "lucide-react"
import Link from "next/link"
import { useParams } from "next/navigation"
import { OutcomeBadge } from "@/components/shared/status-badge"
import { PageHeader } from "@/components/shared/page-header"
import { SimilarCasesTable } from "@/components/legal/similar-cases-table"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import { Separator } from "@/components/ui/separator"
import { Skeleton } from "@/components/ui/skeleton"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { formatDate } from "@/lib/format"
import { useCase, useCases } from "@/lib/hooks"

const HIGHLIGHT_TERMS = [
  "notice",
  "mandatory",
  "proximate cause",
  "inventive step",
  "waiver",
  "consent",
  "reasons",
  "procedural fairness",
  "dominant position",
]
const HIGHLIGHT = new RegExp(`(${HIGHLIGHT_TERMS.join("|")})`, "gi")
const isHighlightTerm = (s: string) =>
  HIGHLIGHT_TERMS.includes(s.toLowerCase())

function Highlighted({ text }: { text: string }) {
  const parts = text.split(HIGHLIGHT)
  return (
    <>
      {parts.map((part, i) =>
        isHighlightTerm(part) ? (
          <mark
            key={i}
            className="rounded bg-warning/25 px-0.5 text-foreground"
          >
            {part}
          </mark>
        ) : (
          <span key={i}>{part}</span>
        ),
      )}
    </>
  )
}

function SourceTextFallback({
  title,
  text,
}: {
  title: string
  text: string
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-sm">{title}</CardTitle>
        <CardDescription>
          This information was not extracted separately. Review the original judgment text below.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {text ? (
          <p className="whitespace-pre-wrap text-sm leading-7 text-foreground/85">
            {text.slice(0, 2000)}
            {text.length > 2000 ? "…" : ""}
          </p>
        ) : (
          <p className="text-sm text-muted-foreground">
            No source text is available for this case.
          </p>
        )}
      </CardContent>
    </Card>
  )
}

export default function CaseDetailPage() {
  const params = useParams<{ id: string }>()
  const { data: legalCase, isLoading, error } = useCase(params.id)
  const { data: allCases } = useCases()

  if (isLoading) {
    return (
      <div className="flex flex-col gap-4">
        <Skeleton className="h-8 w-2/3" />
        <Skeleton className="h-40 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    )
  }

  if (!legalCase) {
    return (
      <Empty className="rounded-xl border border-dashed border-border">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <Scale />
          </EmptyMedia>
          <EmptyTitle>{error ? "Case unavailable" : "Case not found"}</EmptyTitle>
          {error && <p className="text-sm text-muted-foreground">{error.message}</p>}
        </EmptyHeader>
        <Button variant="outline" nativeButton={false} render={<Link href="/cases" />}>
          Back to Case Explorer
        </Button>
      </Empty>
    )
  }

  const citedCases =
    allCases?.filter((c) => legalCase.citedCaseIds.includes(c.id)) ?? []
  const citedBy =
    allCases?.filter((c) => c.citedCaseIds.includes(legalCase.id)) ?? []

  const meta = [
    { icon: Gavel, label: "Court", value: legalCase.court },
    { icon: Calendar, label: "Judgment date", value: formatDate(legalCase.date) },
    { icon: Users, label: "Judges", value: legalCase.judges.join(", ") },
    { icon: Scale, label: "Case type", value: legalCase.caseType },
  ]

  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        className="w-fit -ml-1.5"
        nativeButton={false}
        render={<Link href="/cases" />}
      >
        <ArrowLeft data-icon="inline-start" />
        Case Explorer
      </Button>

      <PageHeader
        title={legalCase.caseName}
        subtitle={legalCase.summary}
        actions={<OutcomeBadge outcome={legalCase.outcome} />}
      />

      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        {meta.map((m) => (
          <Card key={m.label} size="sm">
            <CardContent className="flex flex-col gap-1.5">
              <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <m.icon className="size-3.5" />
                {m.label}
              </span>
              <span className="text-sm font-medium">{m.value}</span>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="flex flex-wrap gap-2 text-xs text-muted-foreground">
        <Badge variant="secondary">{legalCase.legalDomain}</Badge>
        <Badge variant="outline">Document {legalCase.documentId}</Badge>
        <Badge variant="ghost">Cited {legalCase.citationCount}×</Badge>
      </div>

      <Tabs defaultValue="overview">
        <TabsList className="flex h-auto w-full flex-wrap justify-start">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="judgment">Judgment</TabsTrigger>
          <TabsTrigger value="issues">Legal Issues</TabsTrigger>
          <TabsTrigger value="arguments">Arguments</TabsTrigger>
          <TabsTrigger value="decision">Decision</TabsTrigger>
          <TabsTrigger value="citations">Citations</TabsTrigger>
          <TabsTrigger value="citedby">Cited By</TabsTrigger>
          <TabsTrigger value="similar">Similar</TabsTrigger>
          <TabsTrigger value="ai">Analysis</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="pt-4">
          <Card>
            <CardHeader>
              <CardTitle>Facts</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-4 text-sm leading-relaxed">
              {legalCase.facts ? (
                <p className="whitespace-pre-wrap text-foreground/85">{legalCase.facts}</p>
              ) : legalCase.judgment ? (
                <div className="flex flex-col gap-2">
                  <span className="text-xs font-medium text-muted-foreground">Source text preview</span>
                  <p className="whitespace-pre-wrap text-foreground/85">
                    {legalCase.judgment.slice(0, 1200)}
                    {legalCase.judgment.length > 1200 ? "…" : ""}
                  </p>
                  {legalCase.judgment.length > 1200 && (
                    <p className="text-xs text-muted-foreground">
                      Open the Judgment tab to read the full source text.
                    </p>
                  )}
                </div>
              ) : (
                <p className="text-muted-foreground">No facts or source text are available for this document.</p>
              )}
              <Separator />
              <div className="flex flex-col gap-1">
                <span className="text-xs font-medium text-muted-foreground">
                  Summary
                </span>
                <p className="whitespace-pre-wrap text-foreground/85">
                  {legalCase.summary || legalCase.judgment.slice(0, 600) || "No summary or source text is available for this document."}
                </p>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="judgment" className="pt-4" id="evidence">
          <Card>
            <CardHeader>
              <CardTitle>Judgment Text</CardTitle>
              <CardDescription>
                Legal entities and key passages are highlighted for review.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <p className="text-sm leading-7 text-foreground/85">
                <Highlighted text={legalCase.judgment} />
              </p>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="issues" className="pt-4">
          {legalCase.legalIssues.length ? (
            <Card>
              <CardHeader>
                <CardTitle>Legal Issues</CardTitle>
              </CardHeader>
              <CardContent>
              <ul className="flex flex-col gap-2">
                {legalCase.legalIssues.map((issue, i) => (
                  <li key={i} className="flex gap-2 text-sm">
                    <span className="font-serif font-semibold text-primary">
                      {i + 1}.
                    </span>
                    <span className="text-foreground/85">{issue}</span>
                  </li>
                ))}
              </ul>
              </CardContent>
            </Card>
          ) : (
            <SourceTextFallback
              title="Legal issues not separately extracted"
              text={legalCase.judgment}
            />
          )}
        </TabsContent>

        <TabsContent value="arguments" className="pt-4">
          {legalCase.arguments.length ? (
            <div className="grid gap-4 md:grid-cols-2">
              {legalCase.arguments.map((arg, i) => (
                <Card key={i}>
                  <CardHeader>
                    <CardTitle className="text-sm">{arg.party}</CardTitle>
                  </CardHeader>
                  <CardContent className="whitespace-pre-wrap text-sm leading-relaxed text-foreground/85">
                    {arg.text}
                  </CardContent>
                </Card>
              ))}
            </div>
          ) : (
            <SourceTextFallback
              title="Arguments not separately extracted"
              text={legalCase.judgment}
            />
          )}
        </TabsContent>

        <TabsContent value="decision" className="pt-4">
          <Card>
            <CardHeader>
              <CardTitle>Decision</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-3 text-sm leading-relaxed">
              <div className="flex items-center gap-2">
                <span className="text-muted-foreground">Recorded outcome:</span>
                {legalCase.outcome === "Unlabeled" ? (
                  <span className="text-muted-foreground">Not provided</span>
                ) : (
                  <OutcomeBadge outcome={legalCase.outcome} />
                )}
              </div>
              {legalCase.decision ? (
                <p className="whitespace-pre-wrap text-foreground/85">{legalCase.decision}</p>
              ) : (
                <div className="flex flex-col gap-2">
                  <p className="font-medium">Closing text from the judgment (verbatim)</p>
                  {legalCase.decisionExcerpt ? (
                    <p className="whitespace-pre-wrap text-foreground/85">{legalCase.decisionExcerpt}</p>
                  ) : (
                    <p className="text-muted-foreground">
                      No decision text or source judgment is available for this case.
                    </p>
                  )}
                  {legalCase.decisionExcerpt && (
                    <p className="text-xs text-muted-foreground">
                      This source excerpt has not been classified as a legal outcome.
                    </p>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="citations" className="pt-4">
          <div className="flex flex-col gap-4">
            <Card>
              <CardHeader><CardTitle className="text-sm">Extracted citations</CardTitle></CardHeader>
              <CardContent>
                {legalCase.citations.length ? (
                  <ul className="flex flex-col gap-2">{legalCase.citations.map((citation) => <li key={citation} className="font-mono text-sm">{citation}</li>)}</ul>
                ) : (
                  <p className="text-sm text-muted-foreground">No reporter citations were extracted from this document.</p>
                )}
              </CardContent>
            </Card>
            <CaseLinkList
              title="Cited authorities in this corpus"
              emptyLabel="No cited documents were resolved within the uploaded corpus."
              cases={citedCases}
            />
          </div>
        </TabsContent>

        <TabsContent value="citedby" className="pt-4">
          <CaseLinkList
            title="Cited by"
            emptyLabel="No other indexed judgments were found citing this case."
            cases={citedBy}
          />
        </TabsContent>

        <TabsContent value="similar" className="pt-4">
          <SimilarCasesTable caseId={legalCase.id} />
        </TabsContent>

        <TabsContent value="ai" className="pt-4">
          <div className="flex flex-col gap-4">
            <Card>
              <CardHeader>
                <CardTitle>Case analysis</CardTitle>
                <CardDescription>
                  This evidence-based view uses recorded case details and source text; it does not generate legal conclusions.
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-3 text-sm">
                <p>
                  <span className="font-medium">Recorded outcome: </span>
                  {legalCase.outcome}
                </p>
                <p className="whitespace-pre-wrap text-foreground/85">
                  {legalCase.summary || legalCase.judgment.slice(0, 600) || "No summary or source text is available for this case."}
                </p>
                {legalCase.legalIssues.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {legalCase.legalIssues.map((issue) => (
                      <Badge key={issue} variant="secondary">{issue}</Badge>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
            <SourceTextFallback
              title="Judgment evidence"
              text={legalCase.judgment}
            />
          </div>
        </TabsContent>
      </Tabs>
    </>
  )
}

function CaseLinkList({
  title,
  emptyLabel,
  cases,
}: {
  title: string
  emptyLabel: string
  cases: { id: string; caseName: string; court: string; date: string; citationCount: number }[]
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-sm">{title}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-2">
        {cases.length === 0 ? (
          <p className="text-sm text-muted-foreground">{emptyLabel}</p>
        ) : (
          cases.map((c) => (
            <Link
              key={c.id}
              href={`/cases/${c.id}`}
              className="flex items-center justify-between rounded-lg border border-border px-3 py-2.5 text-sm transition-colors hover:bg-muted/50"
            >
              <div className="flex flex-col">
                <span className="font-medium">{c.caseName}</span>
                <span className="text-xs text-muted-foreground">
                  {c.court} · {formatDate(c.date)}
                </span>
              </div>
              <Badge variant="ghost">Cited {c.citationCount}×</Badge>
            </Link>
          ))
        )}
      </CardContent>
    </Card>
  )
}
