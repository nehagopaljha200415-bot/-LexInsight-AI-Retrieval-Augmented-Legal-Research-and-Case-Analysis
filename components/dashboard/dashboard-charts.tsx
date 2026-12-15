"use client"

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Label,
  Line,
  LineChart,
  Pie,
  PieChart,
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

const retrievalConfig = {
  recall5: { label: "Recall@5", color: "var(--chart-1)" },
  recall10: { label: "Recall@10", color: "var(--chart-2)" },
  recall20: { label: "Recall@20", color: "var(--chart-3)" },
} satisfies ChartConfig

export function RetrievalPerformanceChart({
  data,
}: {
  data: { month: string; recall5: number; recall10: number; recall20: number }[]
}) {
  return (
    <Card className="col-span-full lg:col-span-2">
      <CardHeader>
        <CardTitle>Retrieval Performance</CardTitle>
        <CardDescription>Recall@k across the last six months</CardDescription>
      </CardHeader>
      <CardContent>
        <ChartContainer config={retrievalConfig} className="aspect-[16/7] w-full">
          <LineChart data={data} margin={{ left: 4, right: 12, top: 8 }}>
            <CartesianGrid vertical={false} strokeDasharray="3 3" />
            <XAxis dataKey="month" tickLine={false} axisLine={false} tickMargin={8} />
            <YAxis
              domain={[60, 100]}
              tickLine={false}
              axisLine={false}
              tickMargin={8}
              width={32}
              tickFormatter={(v) => `${v}%`}
            />
            <ChartTooltip content={<ChartTooltipContent />} />
            <ChartLegend content={<ChartLegendContent />} />
            <Line dataKey="recall5" stroke="var(--color-recall5)" strokeWidth={2} dot={false} />
            <Line dataKey="recall10" stroke="var(--color-recall10)" strokeWidth={2} dot={false} />
            <Line dataKey="recall20" stroke="var(--color-recall20)" strokeWidth={2} dot={false} />
          </LineChart>
        </ChartContainer>
      </CardContent>
    </Card>
  )
}

const citationConfig = {
  verified: { label: "Verified", color: "var(--chart-3)" },
  partial: { label: "Partially Supported", color: "var(--chart-4)" },
  unsupported: { label: "Unsupported", color: "var(--destructive)" },
} satisfies ChartConfig

export function CitationDonutChart({
  data,
}: {
  data: { name: string; value: number; key: string }[]
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Citation Verification</CardTitle>
        <CardDescription>Share of generated claims by support level</CardDescription>
      </CardHeader>
      <CardContent>
        <ChartContainer
          config={citationConfig}
          className="mx-auto aspect-square max-h-[240px]"
        >
          <PieChart>
            <ChartTooltip content={<ChartTooltipContent nameKey="key" hideLabel />} />
            <Pie
              data={data}
              dataKey="value"
              nameKey="key"
              innerRadius={58}
              outerRadius={90}
              strokeWidth={2}
            >
              {data.map((entry) => (
                <Cell key={entry.key} fill={`var(--color-${entry.key})`} />
              ))}
              <Label
                content={({ viewBox }) => {
                  if (viewBox && "cx" in viewBox && "cy" in viewBox) {
                    return (
                      <text x={viewBox.cx} y={viewBox.cy} textAnchor="middle">
                        <tspan
                          x={viewBox.cx}
                          y={viewBox.cy}
                          className="fill-foreground font-serif text-2xl font-semibold"
                        >
                          91.8%
                        </tspan>
                        <tspan
                          x={viewBox.cx}
                          y={(viewBox.cy ?? 0) + 20}
                          className="fill-muted-foreground text-xs"
                        >
                          Verified
                        </tspan>
                      </text>
                    )
                  }
                }}
              />
            </Pie>
            <ChartLegend content={<ChartLegendContent nameKey="key" />} />
          </PieChart>
        </ChartContainer>
      </CardContent>
    </Card>
  )
}

const outcomeConfig = {
  count: { label: "Cases", color: "var(--chart-1)" },
} satisfies ChartConfig

export function OutcomeConfidenceChart({
  data,
}: {
  data: { level: string; count: number }[]
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Outcome Confidence</CardTitle>
        <CardDescription>Predicted case outcomes by confidence band</CardDescription>
      </CardHeader>
      <CardContent>
        <ChartContainer config={outcomeConfig} className="aspect-[4/3] w-full">
          <BarChart data={data} margin={{ left: 4, right: 8, top: 8 }}>
            <CartesianGrid vertical={false} strokeDasharray="3 3" />
            <XAxis dataKey="level" tickLine={false} axisLine={false} tickMargin={8} />
            <YAxis tickLine={false} axisLine={false} width={40} tickMargin={8} />
            <ChartTooltip content={<ChartTooltipContent />} />
            <Bar dataKey="count" fill="var(--color-count)" radius={[6, 6, 0, 0]} />
          </BarChart>
        </ChartContainer>
      </CardContent>
    </Card>
  )
}

const yearConfig = {
  count: { label: "Documents", color: "var(--chart-2)" },
} satisfies ChartConfig

export function DocumentsByYearChart({
  data,
}: {
  data: { year: string; count: number }[]
}) {
  return (
    <Card className="col-span-full lg:col-span-2">
      <CardHeader>
        <CardTitle>Legal Documents by Year</CardTitle>
        <CardDescription>Corpus growth across the indexed period</CardDescription>
      </CardHeader>
      <CardContent>
        <ChartContainer config={yearConfig} className="aspect-[16/6] w-full">
          <BarChart data={data} margin={{ left: 4, right: 8, top: 8 }}>
            <CartesianGrid vertical={false} strokeDasharray="3 3" />
            <XAxis dataKey="year" tickLine={false} axisLine={false} tickMargin={8} />
            <YAxis tickLine={false} axisLine={false} width={44} tickMargin={8} />
            <ChartTooltip content={<ChartTooltipContent />} />
            <Bar dataKey="count" fill="var(--color-count)" radius={[6, 6, 0, 0]} />
          </BarChart>
        </ChartContainer>
      </CardContent>
    </Card>
  )
}
