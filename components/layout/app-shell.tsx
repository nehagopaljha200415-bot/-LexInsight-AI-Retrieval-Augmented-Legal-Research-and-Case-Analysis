"use client"

import { Menu, Scale } from "lucide-react"
import { usePathname } from "next/navigation"
import { useState, type ReactNode } from "react"
import { SidebarContent } from "@/components/layout/sidebar-content"
import { ThemeToggle } from "@/components/layout/theme-toggle"
import { ResponsibleAiNotice } from "@/components/layout/responsible-ai-notice"
import { Button } from "@/components/ui/button"
import {
  Sheet,
  SheetContent,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet"
import { navItems } from "@/lib/nav"

function useCurrentTitle() {
  const pathname = usePathname()
  const match = navItems
    .filter((i) => pathname === i.href || pathname.startsWith(`${i.href}/`))
    .sort((a, b) => b.href.length - a.href.length)[0]
  return match?.title ?? "LexInsight AI"
}

export function AppShell({ children }: { children: ReactNode }) {
  const [mobileOpen, setMobileOpen] = useState(false)
  const title = useCurrentTitle()

  return (
    <div className="flex min-h-svh bg-background">
      <aside className="sticky top-0 hidden h-svh w-64 shrink-0 lg:block">
        <SidebarContent />
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-border bg-background/85 px-4 backdrop-blur-md sm:px-6">
          <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
            <SheetTrigger
              render={
                <Button
                  variant="ghost"
                  size="icon-sm"
                  className="lg:hidden"
                  aria-label="Open navigation"
                />
              }
            >
              <Menu />
            </SheetTrigger>
            <SheetContent side="left" className="w-72 p-0" showCloseButton>
              <SheetTitle className="sr-only">Navigation</SheetTitle>
              <SidebarContent onNavigate={() => setMobileOpen(false)} />
            </SheetContent>
          </Sheet>

          <div className="flex items-center gap-2 lg:hidden">
            <div className="flex size-7 items-center justify-center rounded-md bg-primary text-primary-foreground">
              <Scale className="size-4" />
            </div>
          </div>

          <h2 className="font-serif text-sm font-semibold sm:text-base">
            {title}
          </h2>

          <div className="ml-auto flex items-center gap-2">
            <div className="lg:hidden">
              <ThemeToggle />
            </div>
          </div>
        </header>

        <main className="flex-1">
          <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 p-4 sm:p-6">
            {children}
          </div>
        </main>

        <ResponsibleAiNotice />
      </div>
    </div>
  )
}
