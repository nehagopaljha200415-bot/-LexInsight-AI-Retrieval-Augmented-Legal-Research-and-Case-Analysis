import {
  BookOpen,
  FileText,
  History,
  LayoutDashboard,
  Scale,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Workflow,
} from "lucide-react"
import type { LucideIcon } from "lucide-react"

export interface NavItem {
  title: string
  href: string
  icon: LucideIcon
  section: "Research" | "Analytics" | "Operations"
}

export const navItems: NavItem[] = [
  { title: "Dashboard", href: "/dashboard", icon: LayoutDashboard, section: "Research" },
  { title: "Legal Search", href: "/search", icon: Scale, section: "Research" },
  { title: "Research History", href: "/history", icon: History, section: "Research" },
  { title: "AI Legal Analysis", href: "/analysis", icon: Sparkles, section: "Research" },
  { title: "Case Explorer", href: "/cases", icon: BookOpen, section: "Research" },
  { title: "Citation Verification", href: "/citations", icon: ShieldCheck, section: "Analytics" },
  { title: "Outcome Analytics", href: "/outcomes", icon: TrendingUp, section: "Analytics" },
  { title: "Documents", href: "/documents", icon: FileText, section: "Operations" },
  { title: "Data Pipeline", href: "/pipeline", icon: Workflow, section: "Operations" },
]

export const navSections = ["Research", "Analytics", "Operations"] as const
