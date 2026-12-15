import { Info } from "lucide-react"

export function ResponsibleAiNotice() {
  return (
    <div className="border-t border-border bg-muted/40 px-4 py-2.5 sm:px-6">
      <div className="flex items-start gap-2.5 text-xs text-muted-foreground">
        <Info className="mt-0.5 size-3.5 shrink-0 text-warning-foreground" />
        <p className="text-pretty">
          <span className="font-medium text-foreground">LexInsight AI is a research prototype and does not provide legal advice.</span>{" "}
          This academic research prototype supports legal information retrieval and analytics. It does not
          guarantee legal outcomes and should not replace qualified legal
          professionals. Results are only available after connecting and indexing your own source documents.
        </p>
      </div>
    </div>
  )
}
