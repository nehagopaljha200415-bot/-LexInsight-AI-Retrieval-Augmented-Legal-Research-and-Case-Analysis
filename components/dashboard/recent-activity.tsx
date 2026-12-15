import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  CitationStatusBadge,
  ConfidenceBadge,
} from "@/components/shared/status-badge"
import { formatDate } from "@/lib/format"
import type { ActivityRow } from "@/lib/types"

export function RecentActivity({ rows }: { rows: ActivityRow[] }) {
  return (
    <Card className="col-span-full">
      <CardHeader>
        <CardTitle>Recent Research Activity</CardTitle>
        <CardDescription>
          Latest retrieval and analysis queries across the platform
        </CardDescription>
      </CardHeader>
      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Query</TableHead>
              <TableHead>User</TableHead>
              <TableHead className="text-right">Retrieved</TableHead>
              <TableHead>Confidence</TableHead>
              <TableHead>Citation Status</TableHead>
              <TableHead className="text-right">Date</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row.id}>
                <TableCell className="max-w-[240px] truncate font-medium">
                  {row.query}
                </TableCell>
                <TableCell className="text-muted-foreground">
                  {row.user}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {row.retrievedCases}
                </TableCell>
                <TableCell>
                  <ConfidenceBadge level={row.confidence} />
                </TableCell>
                <TableCell>
                  <CitationStatusBadge status={row.citationStatus} />
                </TableCell>
                <TableCell className="text-right text-muted-foreground tabular-nums">
                  {formatDate(row.date)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </Card>
  )
}
