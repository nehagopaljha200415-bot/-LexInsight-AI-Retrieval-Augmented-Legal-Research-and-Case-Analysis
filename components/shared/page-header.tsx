import type { ReactNode } from "react"

export function PageHeader({
  title,
  subtitle,
  actions,
  description,
}: {
  title: string
  subtitle?: string
  description?: string
  actions?: ReactNode
}) {
  return (
    <div className="flex flex-col gap-3 border-b border-border pb-5 sm:flex-row sm:items-end sm:justify-between">
      <div className="flex flex-col gap-1.5">
        <h1 className="font-serif text-2xl font-semibold tracking-tight text-balance sm:text-3xl">
          {title}
        </h1>
        {(subtitle || description) ? (
          <p className="max-w-2xl text-sm text-muted-foreground text-pretty">
            {subtitle ?? description}
          </p>
        ) : null}
      </div>
      {actions ? <div className="flex items-center gap-2">{actions}</div> : null}
    </div>
  )
}
