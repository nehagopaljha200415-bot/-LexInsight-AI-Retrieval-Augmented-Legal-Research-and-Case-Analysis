"use client"

import { CheckCircle2, Circle, Database, Loader2, RefreshCw } from "lucide-react"
import { PageHeader } from "@/components/shared/page-header"
import { usePipeline } from "@/lib/hooks"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"

export default function PipelinePage() {
	const { data, error, isLoading, mutate } = usePipeline()

	return (
		<div className="space-y-6">
			<PageHeader
				title="Data Pipeline"
				description="Document extraction, cleaning, chunking, metadata, citation, embedding, and indexing status."
				actions={<Button variant="outline" onClick={() => mutate()}><RefreshCw data-icon="inline-start" />Refresh pipeline</Button>}
			/>
			{error ? (
				<p role="alert" className="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{error.message}</p>
			) : isLoading ? (
				<Skeleton className="h-72 w-full" />
			) : (
				<Card>
					<CardHeader><CardTitle className="flex items-center gap-2"><Database className="text-primary" />Processing pipeline</CardTitle></CardHeader>
					<CardContent className="space-y-5">
						{data?.map((stage: { id: string; label: string; detail: string; status: string }) => (
							<div key={stage.id} className="flex items-start gap-3 border-b border-border pb-4 last:border-0 last:pb-0">
								{stage.status === "done" ? <CheckCircle2 className="mt-0.5 size-4 text-success" /> : stage.status === "running" ? <Loader2 className="mt-0.5 size-4 animate-spin text-primary" /> : <Circle className="mt-0.5 size-4 text-muted-foreground" />}
								<div className="flex flex-1 flex-wrap items-start justify-between gap-2">
									<div><p className="text-sm font-medium">{stage.label}</p><p className="text-sm text-muted-foreground">{stage.detail}</p></div>
									<span className="text-xs uppercase text-muted-foreground">{stage.status}</span>
								</div>
							</div>
						))}
					</CardContent>
				</Card>
			)}
		</div>
	)
}
