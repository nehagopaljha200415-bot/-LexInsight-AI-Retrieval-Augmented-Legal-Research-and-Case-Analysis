import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react"
import { Card, CardContent } from "@/components/ui/card"
import { cn } from "@/lib/utils"
import type { KpiTrend } from "@/lib/types"

export function KpiCard({ kpi }: { kpi: KpiTrend }) {
  const Icon =
    kpi.direction === "up"
      ? ArrowUpRight
      : kpi.direction === "down"
        ? ArrowDownRight
        : Minus
  return (
    <Card size="sm" className="justify-between">
      <CardContent className="flex flex-col gap-2">
        <p className="text-xs font-medium text-muted-foreground">{kpi.label}</p>
        <p className="font-serif text-2xl font-semibold tracking-tight tabular-nums">
          {kpi.value}
        </p>
        <div className="flex items-center gap-1.5 text-xs">
          <span
            className={cn(
              "inline-flex items-center gap-0.5 font-medium",
              kpi.direction === "up" && "text-success",
              kpi.direction === "down" && "text-destructive",
              kpi.direction === "neutral" && "text-muted-foreground",
            )}
          >
            <Icon className="size-3.5" />
            {kpi.delta}
          </span>
          <span className="text-muted-foreground">{kpi.hint}</span>
        </div>
      </CardContent>
    </Card>
  )
}
