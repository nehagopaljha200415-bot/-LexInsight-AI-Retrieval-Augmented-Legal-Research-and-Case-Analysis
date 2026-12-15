"use client"

import { useState } from "react"
import { Save, ShieldCheck } from "lucide-react"
import { PageHeader } from "@/components/shared/page-header"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { Separator } from "@/components/ui/separator"
import { toast } from "sonner"

export default function SettingsPage(){const [safe,setSafe]=useState(true); return <div className="space-y-6"><PageHeader title="Settings" description="Configure workspace preferences, retrieval defaults, and responsible AI safeguards."/><Card><CardHeader><CardTitle>Workspace</CardTitle><CardDescription>Basic details used across reports and exports.</CardDescription></CardHeader><CardContent className="grid gap-4 md:grid-cols-2"><div className="space-y-2"><Label htmlFor="name">Workspace name</Label><Input id="name" defaultValue="LexInsight Research Lab"/></div><div className="space-y-2"><Label htmlFor="jurisdiction">Default jurisdiction</Label><Input id="jurisdiction" defaultValue="Commonwealth jurisdictions"/></div></CardContent></Card><Card><CardHeader><CardTitle>Responsible AI</CardTitle><CardDescription>Guardrails that keep model-assisted research auditable.</CardDescription></CardHeader><CardContent className="space-y-5"><div className="flex items-center justify-between"><div className="flex gap-3"><ShieldCheck className="text-primary"/><div><p className="font-medium">Require citation verification</p><p className="text-sm text-muted-foreground">Block final exports until cited authorities are checked.</p></div></div><Switch checked={safe} onCheckedChange={setSafe}/></div><Separator/><div className="flex items-center justify-between"><div><p className="font-medium">Show synthetic data warnings</p><p className="text-sm text-muted-foreground">Display demo-data notices on every analytics surface.</p></div><Switch defaultChecked/></div></CardContent></Card><Button onClick={()=>toast.success("Settings saved") }><Save data-icon="inline-start"/>Save settings</Button></div>}
