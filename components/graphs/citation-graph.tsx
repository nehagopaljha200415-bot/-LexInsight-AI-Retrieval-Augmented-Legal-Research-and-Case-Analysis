"use client"

import { useState } from "react"
import Link from "next/link"
import { OutcomeBadge } from "@/components/shared/status-badge"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { formatDate } from "@/lib/format"
import { cn } from "@/lib/utils"
import type { GraphEdge, GraphNode } from "@/lib/types"

const outcomeColor: Record<string, string> = {
  Allowed: "bg-success text-success-foreground",
  Dismissed: "bg-destructive text-destructive-foreground",
  "Partly Allowed": "bg-warning text-warning-foreground",
  Remanded: "bg-info text-info-foreground",
}

export function CitationGraph({
  nodes,
  edges,
}: {
  nodes: GraphNode[]
  edges: GraphEdge[]
}) {
  const [selectedId, setSelectedId] = useState(nodes[0]?.id ?? "")
  const selected = nodes.find((n) => n.id === selectedId)

  const nodeMap = new Map(nodes.map((n) => [n.id, n]))
  const connectedIds = new Set<string>()
  edges.forEach((e) => {
    if (e.source === selectedId) connectedIds.add(e.target)
    if (e.target === selectedId) connectedIds.add(e.source)
  })

  const citedBySelected = edges
    .filter((e) => e.source === selectedId)
    .map((e) => nodeMap.get(e.target))
    .filter(Boolean) as GraphNode[]

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_320px]">
      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Citation Network</CardTitle>
          <CardDescription>
            Nodes are cases; edges are citation relationships. Select a node to
            inspect it.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="relative aspect-square w-full overflow-hidden rounded-lg border border-border bg-muted/20 sm:aspect-[4/3]">
            <svg
              className="absolute inset-0 h-full w-full"
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              aria-hidden
            >
              {edges.map((e, i) => {
                const s = nodeMap.get(e.source)
                const t = nodeMap.get(e.target)
                if (!s || !t) return null
                const active = e.source === selectedId || e.target === selectedId
                return (
                  <line
                    key={i}
                    x1={s.x}
                    y1={s.y}
                    x2={t.x}
                    y2={t.y}
                    className={cn(
                      active ? "stroke-primary" : "stroke-border",
                    )}
                    strokeWidth={active ? 0.5 : 0.3}
                    vectorEffect="non-scaling-stroke"
                  />
                )
              })}
            </svg>

            {nodes.map((n) => {
              const isSelected = n.id === selectedId
              const isConnected = connectedIds.has(n.id)
              const size = 30 + Math.min(n.citationCount, 40)
              return (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => setSelectedId(n.id)}
                  aria-pressed={isSelected}
                  className="group absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-1 focus:outline-none"
                  style={{ left: `${n.x}%`, top: `${n.y}%` }}
                >
                  <span
                    style={{ width: size, height: size }}
                    className={cn(
                      "flex items-center justify-center rounded-full text-[10px] font-semibold ring-2 transition-all",
                      outcomeColor[n.outcome],
                      isSelected
                        ? "ring-primary ring-offset-2 ring-offset-background scale-110"
                        : isConnected
                          ? "ring-primary/40"
                          : "ring-transparent opacity-70 group-hover:opacity-100",
                    )}
                  >
                    {n.citationCount}
                  </span>
                  <span
                    className={cn(
                      "max-w-[92px] truncate rounded bg-background/85 px-1 text-[10px] font-medium backdrop-blur-sm",
                      isSelected ? "text-foreground" : "text-muted-foreground",
                    )}
                  >
                    {n.caseName.split(" vs ")[0]}
                  </span>
                </button>
              )
            })}
          </div>
          <div className="mt-3 flex flex-wrap gap-3 text-xs text-muted-foreground">
            {(["Allowed", "Dismissed", "Partly Allowed"] as const).map((o) => (
              <span key={o} className="flex items-center gap-1.5">
                <span
                  className={cn("size-2.5 rounded-full", outcomeColor[o])}
                />
                {o}
              </span>
            ))}
            <span>Node size ∝ citation count</span>
          </div>
        </CardContent>
      </Card>

      <Card className="h-fit">
        <CardHeader>
          <CardTitle className="text-sm">Selected Case</CardTitle>
        </CardHeader>
        {selected ? (
          <CardContent className="flex flex-col gap-3">
            <div className="flex flex-col gap-1">
              <Link
                href={`/cases/${selected.id}`}
                className="font-serif text-base font-medium hover:underline"
              >
                {selected.caseName}
              </Link>
              <p className="text-xs text-muted-foreground">
                {selected.court} · {formatDate(selected.date)}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <OutcomeBadge outcome={selected.outcome} />
              <Badge variant="ghost">Cited {selected.citationCount}×</Badge>
            </div>
            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-muted-foreground">
                Cites ({citedBySelected.length})
              </span>
              {citedBySelected.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  No outgoing citations in this view.
                </p>
              ) : (
                citedBySelected.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setSelectedId(c.id)}
                    className="flex items-center justify-between rounded-md border border-border px-2.5 py-1.5 text-left text-xs transition-colors hover:bg-muted/50"
                  >
                    <span className="truncate font-medium">{c.caseName}</span>
                    <span className="ml-2 shrink-0 text-muted-foreground">
                      {c.citationCount}×
                    </span>
                  </button>
                ))
              )}
            </div>
            <Button
              variant="outline"
              size="sm"
              nativeButton={false}
              render={<Link href={`/cases/${selected.id}`} />}
            >
              Open full case
            </Button>
          </CardContent>
        ) : null}
      </Card>
    </div>
  )
}
