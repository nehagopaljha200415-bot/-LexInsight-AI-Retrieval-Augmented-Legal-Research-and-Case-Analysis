import { Check, CircleAlert, CircleHelp, TriangleAlert } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { cn } from "@/lib/utils"
import type { CitationStatus, ConfidenceLevel, LegalCitationVerificationStatus } from "@/lib/types"

const citationConfig: Record<
  CitationStatus | LegalCitationVerificationStatus,
  { label: string; icon: typeof Check; className: string }
> = {
  verified: {
    label: "Verified",
    icon: Check,
    className: "bg-success/12 text-success border-success/25",
  },
  partial: {
    label: "Partially Supported",
    icon: TriangleAlert,
    className: "bg-warning/15 text-warning-foreground border-warning/30",
  },
  unsupported: {
    label: "Unsupported",
    icon: CircleAlert,
    className: "bg-destructive/12 text-destructive border-destructive/25",
  },
  Verified: {
    label: "Verified",
    icon: Check,
    className: "bg-success/12 text-success border-success/25",
  },
  "Partially Supported": {
    label: "Partially Supported",
    icon: TriangleAlert,
    className: "bg-warning/15 text-warning-foreground border-warning/30",
  },
  Unsupported: {
    label: "Unsupported",
    icon: CircleAlert,
    className: "bg-destructive/12 text-destructive border-destructive/25",
  },
  "Source Not Found": {
    label: "Source Not Found",
    icon: CircleHelp,
    className: "bg-muted text-muted-foreground border-border",
  },
}

export function CitationStatusBadge({
  status,
  className,
}: {
  status: CitationStatus | LegalCitationVerificationStatus
  className?: string
}) {
  const cfg = citationConfig[status]
  const Icon = cfg.icon
  return (
    <Badge variant="outline" className={cn(cfg.className, className)}>
      <Icon />
      {cfg.label}
    </Badge>
  )
}

const confidenceConfig: Record<ConfidenceLevel, string> = {
  High: "bg-success/12 text-success border-success/25",
  Moderate: "bg-warning/15 text-warning-foreground border-warning/30",
  Low: "bg-destructive/12 text-destructive border-destructive/25",
}

export function ConfidenceBadge({
  level,
  className,
}: {
  level: ConfidenceLevel
  className?: string
}) {
  return (
    <Badge variant="outline" className={cn(confidenceConfig[level], className)}>
      {level} confidence
    </Badge>
  )
}

const outcomeConfig: Record<string, string> = {
  Allowed: "bg-success/12 text-success border-success/25",
  Dismissed: "bg-destructive/12 text-destructive border-destructive/25",
  "Partly Allowed": "bg-warning/15 text-warning-foreground border-warning/30",
  Remanded: "bg-info/12 text-info border-info/25",
}

export function StatusBadge({ status }: { status: string }) {
  const label = status.charAt(0).toUpperCase() + status.slice(1)
  return <Badge variant="outline">{label}</Badge>
}

export function OutcomeBadge({
  outcome,
  className,
}: {
  outcome: string
  className?: string
}) {
  return (
    <Badge
      variant="outline"
      className={cn(outcomeConfig[outcome] ?? "", className)}
    >
      {outcome}
    </Badge>
  )
}
