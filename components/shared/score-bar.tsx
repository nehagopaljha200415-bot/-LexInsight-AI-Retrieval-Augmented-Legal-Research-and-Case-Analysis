import { cn } from "@/lib/utils"

export function ScoreBar({
  label,
  value,
  display,
  tone = "primary",
}: {
  label: string
  value: number // 0..1
  display?: string
  tone?: "primary" | "success" | "warning" | "info"
}) {
  const pct = Math.round(value * 100)
  const toneClass = {
    primary: "bg-chart-1",
    success: "bg-success",
    warning: "bg-warning",
    info: "bg-info",
  }[tone]

  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center justify-between text-xs">
        <span className="text-muted-foreground">{label}</span>
        <span className="font-medium tabular-nums">
          {display ?? value.toFixed(2)}
        </span>
      </div>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
        <div
          className={cn("h-full rounded-full", toneClass)}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  )
}
