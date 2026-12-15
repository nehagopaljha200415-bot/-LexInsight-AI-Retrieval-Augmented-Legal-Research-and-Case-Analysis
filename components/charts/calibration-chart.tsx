"use client"

import {
  CartesianGrid,
  Line,
  LineChart,
  XAxis,
  YAxis,
} from "recharts"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart"
import type { CalibrationPoint } from "@/lib/types"

const config = {
  observed: { label: "Model calibration", color: "var(--chart-1)" },
  perfect: { label: "Perfect calibration", color: "var(--chart-5)" },
} satisfies ChartConfig

export function CalibrationChart({
  data,
  score = 0.87,
}: {
  data: CalibrationPoint[]
  score?: number
}) {
  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <div className="flex flex-col gap-1">
            <CardTitle>Prediction Calibration</CardTitle>
            <CardDescription>
              Predicted probability vs. observed outcome frequency
            </CardDescription>
          </div>
          <div className="flex flex-col items-end">
            <span className="font-serif text-xl font-semibold tabular-nums">
              {score.toFixed(2)}
            </span>
            <span className="text-[11px] text-muted-foreground">
              calibration score
            </span>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        <ChartContainer config={config} className="aspect-[16/9] w-full">
          <LineChart data={data} margin={{ left: 4, right: 12, top: 8 }}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis
              dataKey="predicted"
              type="number"
              domain={[0, 1]}
              tickLine={false}
              axisLine={false}
              tickMargin={8}
              tickFormatter={(v) => v.toFixed(1)}
              label={{ value: "Predicted probability", position: "insideBottom", offset: -2, fontSize: 11 }}
            />
            <YAxis
              domain={[0, 1]}
              tickLine={false}
              axisLine={false}
              width={32}
              tickFormatter={(v) => v.toFixed(1)}
            />
            <ChartTooltip content={<ChartTooltipContent />} />
            <ChartLegend content={<ChartLegendContent />} />
            <Line
              dataKey="perfect"
              stroke="var(--color-perfect)"
              strokeWidth={1.5}
              strokeDasharray="5 5"
              dot={false}
            />
            <Line
              dataKey="observed"
              stroke="var(--color-observed)"
              strokeWidth={2.5}
              dot={{ r: 3 }}
            />
          </LineChart>
        </ChartContainer>
        <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
          A well-calibrated model should produce probabilities that correspond
          reasonably closely to observed outcome frequencies.
        </p>
      </CardContent>
    </Card>
  )
}
