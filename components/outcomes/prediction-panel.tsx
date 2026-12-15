"use client"

import { Info, TrendingUp } from "lucide-react"
import { ConfidenceBadge } from "@/components/shared/status-badge"
import { Badge } from "@/components/ui/badge"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { formatPercent } from "@/lib/format"
import { cn } from "@/lib/utils"
import type { OutcomePrediction } from "@/lib/types"

const distTone: Record<string, string> = {
  Allowed: "bg-success",
  Dismissed: "bg-destructive",
  Other: "bg-chart-5",
}

export function PredictionPanel({ prediction }: { prediction: OutcomePrediction }) {
  const [lo, hi] = prediction.confidenceInterval
  return (
    <div className="flex flex-col gap-4">
      <Card className="overflow-hidden">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-sm text-muted-foreground">
            <TrendingUp className="size-4" />
            Outcome Estimate
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-3">
          <div className="flex flex-col gap-1">
            <span className="text-xs text-muted-foreground">Most frequent outcome</span>
            <span className="font-serif text-xl font-semibold text-balance">
              {prediction.outcome}
            </span>
          </div>
          <div className="flex flex-col gap-1">
            <span className="text-xs text-muted-foreground">Observed share</span>
            <span className="font-serif text-3xl font-semibold tabular-nums text-primary">
              {formatPercent(prediction.probability, 0)}
            </span>
          </div>
          <div className="flex flex-col items-start gap-2">
            <span className="text-xs text-muted-foreground">Evidence coverage</span>
            <ConfidenceBadge level={prediction.confidence} />
            <Badge
              variant="outline"
              className="border-warning/30 bg-warning/10 text-warning-foreground"
            >
              {prediction.uncertainty} uncertainty
            </Badge>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
            <CardTitle className="text-sm">Observed Outcome Distribution</CardTitle>
          <CardDescription>
              Frequency among retrieved judgments with recorded outcomes.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          {prediction.distribution.map((d) => (
            <div key={d.outcome} className="flex flex-col gap-1">
              <div className="flex items-center justify-between text-sm">
                <span className="font-medium">{d.outcome}</span>
                <span className="tabular-nums text-muted-foreground">
                  {formatPercent(d.probability, 0)}
                </span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-muted">
                <div
                  className={cn("h-full rounded-full", distTone[d.outcome])}
                  style={{ width: `${d.probability * 100}%` }}
                />
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-sm">
            Why is the prediction uncertain?
            <Tooltip>
              <TooltipTrigger
                render={
                  <button
                    type="button"
                    aria-label="About uncertainty"
                    className="text-muted-foreground"
                  />
                }
              >
                <Info className="size-3.5" />
              </TooltipTrigger>
              <TooltipContent className="max-w-xs">
                Uncertainty represents model uncertainty and historical
                variability, not a guaranteed legal result.
              </TooltipContent>
            </Tooltip>
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <ul className="flex flex-col gap-2">
            {prediction.factors.map((f) => (
              <li key={f} className="flex gap-2 text-sm text-foreground/85">
                <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-warning" />
                {f}
              </li>
            ))}
          </ul>
          <div className="flex flex-col gap-2 rounded-lg border border-border bg-muted/30 p-3">
            <div className="flex items-center justify-between text-sm">
              <span className="font-medium">95% Wilson interval</span>
              <span className="font-mono tabular-nums">
                {formatPercent(lo, 0)} — {formatPercent(hi, 0)}
              </span>
            </div>
            <div className="relative h-2 w-full rounded-full bg-muted">
              <div
                className="absolute h-full rounded-full bg-primary/40"
                style={{ left: `${lo * 100}%`, width: `${(hi - lo) * 100}%` }}
              />
              <div
                className="absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-background bg-primary"
                style={{ left: `${prediction.probability * 100}%` }}
              />
            </div>
          </div>
        </CardContent>
      </Card>
      {prediction.precedents && prediction.precedents.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Retrieved labeled precedents</CardTitle>
            <CardDescription>
              Outcome proportions are calculated from these matching judgments.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col divide-y">
            {prediction.precedents.map((precedent) => (
              <article key={precedent.caseId} className="flex flex-col gap-1 py-3 first:pt-0 last:pb-0">
                <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                  <span className="text-sm font-medium">{precedent.caseName}</span>
                  <span className="text-xs text-muted-foreground">{precedent.outcome}</span>
                </div>
                <p className="text-xs text-muted-foreground">
                  {[precedent.citation, precedent.court, precedent.date].filter(Boolean).join(" · ")}
                </p>
                <p className="text-sm leading-relaxed">{precedent.passage}</p>
              </article>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  )
}
