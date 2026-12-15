"use client"

import { Check, Loader } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { cn } from "@/lib/utils"

export interface PipelineStep {
  id: string
  label: string
  detail: string
}

export const pipelineSteps: PipelineStep[] = [
  { id: "query", label: "Query Processing", detail: "Question parsed & expanded" },
  { id: "bm25", label: "BM25 Retrieval", detail: "50 documents retrieved" },
  { id: "semantic", label: "Semantic Retrieval", detail: "Dense vector search" },
  { id: "hybrid", label: "Hybrid Ranking", detail: "Score fusion applied" },
  { id: "rerank", label: "Reranking", detail: "10 documents reranked" },
  { id: "select", label: "Top Relevant Cases", detail: "5 evidence passages selected" },
  { id: "rag", label: "LLM / RAG", detail: "Answer generated" },
  { id: "verify", label: "Citation Verification", detail: "Citations verified" },
]

export function PipelinePanel({
  activeIndex,
  running,
}: {
  activeIndex: number
  running: boolean
}) {
  return (
    <Card className="h-fit lg:sticky lg:top-20">
      <CardHeader>
        <CardTitle className="text-sm">Retrieval Pipeline</CardTitle>
        <CardDescription>
          Stage-by-stage status of the RAG workflow.
        </CardDescription>
      </CardHeader>
      <ol className="flex flex-col px-4 pb-2">
        {pipelineSteps.map((step, i) => {
          const done = i < activeIndex || (!running && activeIndex >= pipelineSteps.length)
          const isRunning = running && i === activeIndex
          const isLast = i === pipelineSteps.length - 1
          return (
            <li key={step.id} className="flex gap-3">
              <div className="flex flex-col items-center">
                <span
                  className={cn(
                    "flex size-6 shrink-0 items-center justify-center rounded-full border text-[10px] font-medium transition-colors",
                    done
                      ? "border-success/40 bg-success/15 text-success"
                      : isRunning
                        ? "border-primary/40 bg-primary/15 text-primary"
                        : "border-border bg-muted text-muted-foreground",
                  )}
                >
                  {done ? (
                    <Check className="size-3.5" />
                  ) : isRunning ? (
                    <Loader className="size-3.5 animate-spin" />
                  ) : (
                    i + 1
                  )}
                </span>
                {!isLast && (
                  <span
                    className={cn(
                      "my-1 w-px flex-1",
                      done ? "bg-success/40" : "bg-border",
                    )}
                  />
                )}
              </div>
              <div className={cn("pb-4", isLast && "pb-1")}>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium">{step.label}</span>
                  {done && (
                    <Badge
                      variant="outline"
                      className="border-success/25 bg-success/10 text-success"
                    >
                      done
                    </Badge>
                  )}
                </div>
                <p className="text-xs text-muted-foreground">{step.detail}</p>
              </div>
            </li>
          )
        })}
      </ol>
    </Card>
  )
}
