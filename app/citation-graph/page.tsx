"use client"

import { CitationGraph } from "@/components/graphs/citation-graph"
import { PageHeader } from "@/components/shared/page-header"
import { Skeleton } from "@/components/ui/skeleton"
import { useCitationGraph } from "@/lib/hooks"

export default function CitationGraphPage() {
  const { data, isLoading } = useCitationGraph()

  return (
    <>
      <PageHeader
        title="Legal Citation Graph"
        subtitle="Explore how indexed judgments cite one another across the corpus."
      />
      {isLoading || !data ? (
        <Skeleton className="h-[420px] w-full rounded-xl" />
      ) : (
        <CitationGraph nodes={data.nodes} edges={data.edges} />
      )}
    </>
  )
}
