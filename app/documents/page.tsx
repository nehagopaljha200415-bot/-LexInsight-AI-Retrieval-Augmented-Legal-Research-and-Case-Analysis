"use client"

import { useEffect, useRef, useState } from "react"
import { AlertCircle, ExternalLink, FileText, FileUp, Loader2, RefreshCw, Search, Trash2 } from "lucide-react"
import Link from "next/link"
import { PageHeader } from "@/components/shared/page-header"
import { useDocuments } from "@/lib/hooks"
import { deleteDocument, uploadDocument } from "@/lib/api/legal"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { StatusBadge } from "@/components/shared/status-badge"

export default function DocumentsPage() {
  const inputRef = useRef<HTMLInputElement>(null)
  const { data, error, isLoading, mutate } = useDocuments()
  const [query, setQuery] = useState("")
  const [caseName, setCaseName] = useState("")
  const [court, setCourt] = useState("")
  const [citation, setCitation] = useState("")
  const [documentDate, setDocumentDate] = useState("")
  const [outcome, setOutcome] = useState("Unlabeled")
  const [uploading, setUploading] = useState(false)
  const [uploadError, setUploadError] = useState<string | null>(null)

  useEffect(() => {
    const initialQuery = new URLSearchParams(window.location.search).get("query")
    if (initialQuery) setQuery(initialQuery)
  }, [])

  async function handleUpload(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    if (!file) return
    setUploading(true)
    setUploadError(null)
    try {
      await uploadDocument(file, {
        caseName,
        court,
        citation,
        date: documentDate,
        outcome: outcome === "Unlabeled" ? undefined : outcome,
      })
      await mutate()
      setCaseName("")
      setCourt("")
      setCitation("")
      setDocumentDate("")
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : "Upload failed")
    } finally {
      setUploading(false)
      event.target.value = ""
    }
  }

  async function handleDelete(id: string) {
    if (!window.confirm("Delete this document and its stored upload?")) return
    setUploadError(null)
    try {
      await deleteDocument(id)
      await mutate()
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : "Delete failed")
    }
  }

  const documents = Array.isArray(data) ? data.filter((document: any) =>
    String(document.fileName ?? "").toLowerCase().includes(query.toLowerCase()),
  ) : []

  return (
    <div className="flex flex-col gap-6">
      <input ref={inputRef} type="file" accept="application/pdf,.pdf,text/plain,.txt,text/markdown,.md,.text" className="sr-only" onChange={handleUpload} />
      <PageHeader
        title="Documents"
        description="Upload source documents to process, store, index, and use in retrieval-augmented analysis."
        actions={<Button onClick={() => inputRef.current?.click()} disabled={uploading}><FileUp data-icon="inline-start" />{uploading ? "Processing…" : "Upload document"}</Button>}
      />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <label className="flex flex-col gap-1.5 text-xs text-muted-foreground">Case name<Input value={caseName} onChange={(event) => setCaseName(event.target.value)} placeholder="Read from filename if blank" /></label>
        <label className="flex flex-col gap-1.5 text-xs text-muted-foreground">Court<Input value={court} onChange={(event) => setCourt(event.target.value)} placeholder="Optional" /></label>
        <label className="flex flex-col gap-1.5 text-xs text-muted-foreground">Citation<Input value={citation} onChange={(event) => setCitation(event.target.value)} placeholder="Optional" /></label>
        <label className="flex flex-col gap-1.5 text-xs text-muted-foreground">Judgment date<Input type="date" value={documentDate} onChange={(event) => setDocumentDate(event.target.value)} /></label>
        <label className="flex flex-col gap-1.5 text-xs text-muted-foreground">Observed outcome<select value={outcome} onChange={(event) => setOutcome(event.target.value)} className="h-9 rounded-md border border-input bg-background px-2 text-sm text-foreground"><option>Unlabeled</option><option>Allowed</option><option>Dismissed</option><option>Partly Allowed</option><option>Remanded</option></select></label>
      </div>
      {(uploadError || error) && <div role="alert" className="flex items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive"><AlertCircle />{uploadError ?? "Unable to load documents. Connect the API backend to continue."}</div>}
      <div className="grid gap-4 md:grid-cols-3">
        {[["Corpus documents", data?.length], ["Indexed", data?.filter((d: any) => d.status === "indexed").length], ["Processing queue", data?.filter((d: any) => ["processing", "queued"].includes(d.status)).length]].map(([label, value]) => <Card key={String(label)}><CardContent className="p-5"><p className="text-sm text-muted-foreground">{label}</p><p className="mt-1 text-2xl font-semibold">{isLoading ? "—" : value ?? "0"}</p></CardContent></Card>)}
          {[["Corpus documents", data?.length], ["Processed", data?.filter((d: any) => d.status === "processed").length], ["Processing queue", data?.filter((d: any) => ["processing", "queued"].includes(d.status)).length]].map(([label, value]) => <Card key={String(label)}><CardContent className="p-5"><p className="text-sm text-muted-foreground">{label}</p><p className="mt-1 text-2xl font-semibold">{isLoading ? "—" : value ?? "0"}</p></CardContent></Card>)}
      </div>
      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-4"><CardTitle>Document registry</CardTitle><div className="flex items-center gap-2"><div className="relative w-64"><Search className="absolute left-2.5 top-2.5 text-muted-foreground" /><Input value={query} onChange={(event) => setQuery(event.target.value)} className="pl-9" placeholder="Filter documents" /></div><Button variant="outline" size="icon" onClick={() => mutate()} aria-label="Refresh documents"><RefreshCw /></Button></div></CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader><TableRow><TableHead>Document</TableHead><TableHead>Court</TableHead><TableHead>Outcome</TableHead><TableHead>Year</TableHead><TableHead>Source citation</TableHead><TableHead>Extracted citations</TableHead><TableHead>Chunks</TableHead><TableHead>Status</TableHead><TableHead>Actions</TableHead></TableRow></TableHeader>
            <TableBody>
              {documents.map((document: any) => (
                <TableRow key={document.id}>
                  <TableCell><div className="flex items-center gap-2"><FileText className="text-muted-foreground" /><div><div className="font-medium">{document.fileName}</div><div className="font-mono text-xs text-muted-foreground">{document.id}</div></div></div></TableCell>
                  <TableCell>{document.court ?? "—"}</TableCell>
                  <TableCell>{document.outcome === "Relevant" ? "Unlabeled" : document.outcome ?? "Unlabeled"}</TableCell>
                  <TableCell>{document.year ?? "—"}</TableCell>
                  <TableCell className="font-mono text-xs">{document.citation || "—"}</TableCell>
                  <TableCell>{document.citations ?? "—"}</TableCell>
                  <TableCell>{document.chunks ?? "—"}</TableCell>
                  <TableCell><StatusBadge status={document.status ?? "unknown"} /></TableCell>
                  <TableCell><div className="flex items-center gap-1"><Button variant="ghost" size="icon" nativeButton={false} render={<Link href={`/cases/${document.id}`} aria-label="View case" />}><ExternalLink /></Button><Button variant="ghost" size="icon" onClick={() => handleDelete(document.id)} aria-label="Delete document"><Trash2 /></Button></div></TableCell>
                </TableRow>
              ))}
              {!isLoading && documents.length === 0 && <TableRow><TableCell colSpan={9} className="h-32 text-center text-muted-foreground">{error ? "No backend data available." : "No legal documents available. Upload a document to begin."}</TableCell></TableRow>}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
      {uploading && <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="animate-spin" />The backend is processing and indexing your document.</p>}
    </div>
  )
}
