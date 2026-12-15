"use client"

import { Activity, AlertTriangle, Clock3, Server } from "lucide-react"
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"
import { PageHeader } from "@/components/shared/page-header"
import { useMonitoring } from "@/lib/hooks"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"

export default function MonitoringPage(){const {data}=useMonitoring(); return <div className="space-y-6"><PageHeader title="System Monitoring" description="Operational health, latency, and service-level indicators for LexInsight AI."/><div className="grid gap-4 md:grid-cols-4">{[{l:"API uptime",v:"99.98%",i:Server},{l:"P95 API latency",v:"248 ms",i:Clock3},{l:"Active jobs",v:"12",i:Activity},{l:"Open alerts",v:"1",i:AlertTriangle}].map(({l,v,i:Icon})=><Card key={l}><CardContent className="flex items-center gap-3 p-5"><Icon className="text-primary"/><div><p className="text-sm text-muted-foreground">{l}</p><p className="text-2xl font-semibold">{v}</p></div></CardContent></Card>)}</div><Card><CardHeader className="flex flex-row items-center justify-between"><CardTitle>Latency over last 24 hours</CardTitle><Badge variant="secondary">All systems operational</Badge></CardHeader><CardContent><div className="h-[320px] w-full">{data?.series&&<ResponsiveContainer width="100%" height="100%"><AreaChart data={data.series}><CartesianGrid vertical={false} strokeDasharray="3 3"/><XAxis dataKey="hour"/><YAxis/><Tooltip/><Area type="monotone" dataKey="apiLatency" stroke="hsl(var(--chart-1))" fill="hsl(var(--chart-1) / .15)" name="API latency"/><Area type="monotone" dataKey="retrievalLatency" stroke="hsl(var(--chart-2))" fill="transparent" name="Retrieval latency"/></AreaChart></ResponsiveContainer>}</div></CardContent></Card></div>}
