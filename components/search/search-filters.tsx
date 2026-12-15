"use client"

import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
import { Slider } from "@/components/ui/slider"

export interface SearchFilterValues {
  court: string
  yearFrom: number | undefined
  yearTo: number | undefined
  minRelevance: number
}

export function SearchFilters({
  values,
  onChange,
}: {
  values: SearchFilterValues
  onChange: (values: SearchFilterValues) => void
}) {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="court-filter" className="text-xs text-muted-foreground">Court</Label>
        <Input id="court-filter" value={values.court} onChange={(event) => onChange({ ...values, court: event.target.value })} placeholder="Any court" />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="year-from" className="text-xs text-muted-foreground">Year From</Label>
          <Input id="year-from" type="number" value={values.yearFrom ?? ""} min={1000} max={3000} onChange={(event) => onChange({ ...values, yearFrom: event.target.value ? Number(event.target.value) : undefined })} />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="year-to" className="text-xs text-muted-foreground">Year To</Label>
          <Input id="year-to" type="number" value={values.yearTo ?? ""} min={1000} max={3000} onChange={(event) => onChange({ ...values, yearTo: event.target.value ? Number(event.target.value) : undefined })} />
        </div>
      </div>
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <Label className="text-xs text-muted-foreground">Local minimum relevance</Label>
          <span className="text-xs font-medium tabular-nums">{Math.round(values.minRelevance * 100)}%</span>
        </div>
        <Slider
          value={[values.minRelevance * 100]}
          onValueChange={(value) => onChange({ ...values, minRelevance: (Array.isArray(value) ? value[0] : value) / 100 })}
          min={0}
          max={100}
          step={5}
        />
      </div>
    </div>
  )
}
