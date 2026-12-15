"use client"

import { Plus, Play, FlaskConical } from "lucide-react"
import { PageHeader } from "@/components/shared/page-header"
import { useExperiments } from "@/lib/hooks"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { StatusBadge } from "@/components/shared/status-badge"

export default function ExperimentsPage(){const {data,isLoading}=useExperiments(); return <div className="space-y-6"><PageHeader title="Research Experiments" description="Track retrieval, reranking, RAG, and uncertainty configurations across benchmark runs." actions={<><Button variant="outline"><Play data-icon="inline-start"/>Run experiment</Button><Button><Plus data-icon="inline-start"/>New experiment</Button></>}/><Card><CardHeader><CardTitle className="flex items-center gap-2"><FlaskConical className="text-primary"/>Experiment registry</CardTitle></CardHeader><CardContent className="p-0"><Table><TableHeader><TableRow><TableHead>ID</TableHead><TableHead>Model</TableHead><TableHead>Retrieval method</TableHead><TableHead>Dataset</TableHead><TableHead>Recall@10</TableHead><TableHead>Citation accuracy</TableHead><TableHead>Status</TableHead></TableRow></TableHeader><TableBody>{isLoading?Array.from({length:5}).map((_,i)=><TableRow key={i}><TableCell colSpan={7}>Loading experiment...</TableCell></TableRow>):data?.map((e:any)=><TableRow key={e.id}><TableCell className="font-mono text-xs">{e.id}</TableCell><TableCell className="font-medium">{e.model}</TableCell><TableCell>{e.retrievalMethod}</TableCell><TableCell>{e.datasetVersion}</TableCell><TableCell>{(e.recallAt10*100).toFixed(1)}%</TableCell><TableCell>{(e.citationAccuracy*100).toFixed(1)}%</TableCell><TableCell><StatusBadge status={e.status}/></TableCell></TableRow>)}</TableBody></Table></CardContent></Card></div>}
