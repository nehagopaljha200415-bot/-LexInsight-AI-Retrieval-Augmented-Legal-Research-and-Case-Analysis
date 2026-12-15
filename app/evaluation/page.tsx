"use client"

import { useState } from "react"
import { BarChart3, CheckCircle2, Download, Info, TrendingUp } from "lucide-react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { PageHeader } from "@/components/shared/page-header"
import { useEvaluation } from "@/lib/hooks"
import { formatPercent } from "@/lib/format"
import { Skeleton } from "@/components/ui/skeleton"

export default function EvaluationPage() {
  const { data, isLoading } = useEvaluation()
  const [split, setSplit] = useState("retrieval")
  const metrics = data?.metrics?.[split] ?? []
  return <div className="space-y-6">
    <PageHeader title="Evaluation" description="Benchmark retrieval, generation, calibration, and citation quality across controlled test sets." actions={<Button variant="outline"><Download data-icon="inline-start" />Export report</Button>} />
    <div className="grid gap-4 md:grid-cols-3">
      {[{label:"Recall@10", value:"86.4%", delta:"+16.4 pts", icon:TrendingUp}, {label:"Citation accuracy", value:"90.0%", delta:"+15.6 pts", icon:CheckCircle2}, {label:"Calibration error", value:"0.087", delta:"-0.061", icon:BarChart3}].map(({label,value,delta,icon:Icon})=><Card key={label}><CardContent className="flex items-center justify-between p-5"><div><p className="text-sm text-muted-foreground">{label}</p><p className="mt-1 text-2xl font-semibold tracking-tight">{value}</p><p className="mt-1 text-xs text-emerald-600">{delta} vs baseline</p></div><div className="rounded-lg bg-primary/10 p-2.5 text-primary"><Icon data-icon="inline-start" /></div></CardContent></Card>)}
    </div>
    <Card><CardHeader className="flex flex-row items-center justify-between"><div><CardTitle>Benchmark breakdown</CardTitle><CardDescription>Proposed system compared with the lexical baseline.</CardDescription></div><Select value={split} onValueChange={(value) => value && setSplit(value)}><SelectTrigger className="w-[180px]"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="retrieval">Retrieval</SelectItem><SelectItem value="generation">Generation</SelectItem><SelectItem value="citation">Citation</SelectItem></SelectContent></Select></CardHeader><CardContent>{isLoading?<div className="space-y-3"><Skeleton className="h-10 w-full"/><Skeleton className="h-10 w-full"/></div>:<div className="space-y-5">{metrics.map((m:any)=><div key={m.metric} className="space-y-2"><div className="flex items-center justify-between text-sm"><span className="font-medium">{m.metric}</span><span className="text-muted-foreground">{formatPercent(m.proposed)}</span></div><div className="grid grid-cols-[1fr_1fr] gap-2"><div className="h-2 rounded-full bg-muted"><div className="h-2 rounded-full bg-muted-foreground/50" style={{width:`${m.baseline*100}%`}}/></div><div className="h-2 rounded-full bg-muted"><div className="h-2 rounded-full bg-primary" style={{width:`${m.proposed*100}%`}}/></div></div><div className="flex justify-between text-[11px] text-muted-foreground"><span>Baseline {formatPercent(m.baseline)}</span><Badge variant="secondary">Proposed {formatPercent(m.proposed)}</Badge></div></div>)}</div>}</CardContent></Card>
    <Card><CardContent className="flex gap-3 p-5 text-sm text-muted-foreground"><Info className="mt-0.5 shrink-0 text-primary" data-icon="inline-start"/><p>Evaluation results are based on synthetic benchmark data for demonstration. Validate on your own jurisdiction-specific gold set before relying on production decisions.</p></CardContent></Card>
  </div>
}
