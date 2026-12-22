"use client";

// ============================================================
// COMMUNICATION — broadcast composer (SMS/WhatsApp), delivery
// log and the campus announcements board.
// APIs (contracts preserved verbatim):
//   GET/POST /api/sms                → { logs, stats } / { ok, count }
//   GET/POST /api/announcements      → { announcements } / { announcement }
//   DELETE /api/announcements/:id    → { ok }
//   GET /api/students, /api/staff    → recipient helper (client-side)
// ============================================================
import { useCallback, useEffect, useMemo, useState } from "react";
import { motion, MotionConfig, useReducedMotion } from "framer-motion";
import {
  Radio, Send, MessageSquare, MessageCircle, CheckCheck, TriangleAlert,
  Megaphone, Pin, Trash2, Plus, Users, Briefcase, Wallet, UserX, Loader2,
} from "lucide-react";
import { toast } from "sonner";
import { ModuleHeader, PageFade, EmptyState, StatCard } from "@/components/shell/kit";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { timeAgo, fmtDate } from "@/lib/format";
import type { SmsLog, Announcement, Student, Staff } from "@/lib/types";

const AUDIENCES = [
  { value: "all_guardians", label: "All guardians", icon: Users, hint: "Every active student's guardian" },
  { value: "all_staff", label: "All staff", icon: Briefcase, hint: "Faculty & administration" },
  { value: "fees_pending", label: "Fee pending", icon: Wallet, hint: "Guardians with unpaid fees" },
  { value: "absent_today", label: "Absent today", icon: UserX, hint: "Guardians of absentees" },
] as const;

const STATUS_CHIP: Record<string, string> = {
  Sent: "bg-primary/10 text-primary border-primary/20",
  Queued: "bg-gold/10 text-gold border-gold/25",
  Failed: "bg-destructive/10 text-destructive border-destructive/20",
};

const AUDIENCE_CHIP: Record<string, string> = {
  ALL: "bg-primary/10 text-primary border-primary/25",
  STUDENTS: "bg-gold/10 text-gold border-gold/30",
  STAFF: "bg-secondary text-muted-foreground border-border",
};

const ANNOUNCE_ROLES = ["SUPREME_MD", "PRINCIPAL", "HR", "ADMISSION", "ACCOUNTS"];

/** Announcement.createdAt is date-only — Today / Yesterday / pretty date */
function dayLabel(iso: string): string {
  const base = iso.length === 10 ? iso + "T00:00:00" : iso;
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const diff = Math.round((today.getTime() - new Date(base).getTime()) / 86400000);
  if (diff === 0) return "Today";
  if (diff === 1) return "Yesterday";
  return fmtDate(iso.length === 10 ? iso : iso.slice(0, 10));
}

export default function CommsPage() {
  const [logs, setLogs] = useState<SmsLog[] | null>(null);
  const [stats, setStats] = useState({ total: 0, sent: 0, failed: 0, whatsapp: 0 });
  const [channel, setChannel] = useState("SMS");
  const [audience, setAudience] = useState<string>("all_guardians");
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);

  const [students, setStudents] = useState<Student[]>([]);
  const [staff, setStaff] = useState<Staff[]>([]);
  const [anns, setAnns] = useState<Announcement[] | null>(null);
  const [annOpen, setAnnOpen] = useState(false);
  const [na, setNa] = useState({ title: "", body: "", audience: "ALL", pinned: false });
  const [role, setRole] = useState("");

  const reduced = useReducedMotion();
  const stagger = (i: number) => ({ delay: reduced ? 0 : i * 0.04, duration: 0.3 });

  const load = useCallback(() => {
    fetch("/api/sms").then(r => r.json())
      .then(d => { setLogs(d.logs || []); setStats(d.stats || { total: 0, sent: 0, failed: 0, whatsapp: 0 }); })
      .catch(() => setLogs([]));
    fetch("/api/announcements").then(r => r.json())
      .then(d => setAnns(d.announcements || [])).catch(() => setAnns([]));
  }, []);
  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    // Recipient helper — real rosters, computed client-side for the preview
    fetch("/api/students").then(r => r.json()).then(d => setStudents(d.students || [])).catch(() => {});
    fetch("/api/staff").then(r => r.json()).then(d => setStaff(d.staff || [])).catch(() => {});
    fetch("/api/auth/me").then(r => (r.ok ? r.json() : null)).then(d => setRole(d?.user?.role || "")).catch(() => {});
  }, []);

  const canPost = ANNOUNCE_ROLES.includes(role);
  const canBroadcast = ANNOUNCE_ROLES.includes(role);

  /** mirrors the server's all_guardians resolution — unique guardian phones of enrolled students */
  const guardians = useMemo(() => {
    const seen = new Map<string, string>();
    for (const s of students) {
      if (s.status === "Enrolled" && s.guardianPhone && !seen.has(s.guardianPhone)) seen.set(s.guardianPhone, s.name);
    }
    return [...seen.entries()].map(([phone, name]) => ({ phone, name }));
  }, [students]);

  /** mirrors the server's all_staff resolution — non-resigned, phone else email */
  const staffNumbers = useMemo(
    () => staff.filter(s => s.status !== "Resigned").map(s => ({ phone: s.phone || s.email, name: s.name })).filter(r => r.phone),
    [staff],
  );

  const previewList = audience === "all_guardians" ? guardians : audience === "all_staff" ? staffNumbers : null;
  const overLimit = (previewList?.length || 0) > 200;

  async function send() {
    if (!message.trim()) { toast.error("Write the message first"); return; }
    setSending(true);
    try {
      const res = await fetch("/api/sms", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ channel, audience, message }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error);
      toast.success(`Broadcast dispatched — ${d.count} recipient${d.count === 1 ? "" : "s"}`);
      setMessage("");
      load();
    } catch (e) { toast.error(e instanceof Error ? e.message : "Failed to send"); }
    setSending(false);
  }

  async function addAnnouncement() {
    if (!na.title.trim() || !na.body.trim()) { toast.error("Title and body required"); return; }
    const res = await fetch("/api/announcements", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(na),
    });
    if (res.ok) {
      toast.success("Announcement published");
      setAnnOpen(false); setNa({ title: "", body: "", audience: "ALL", pinned: false }); load();
    } else toast.error(res.status === 403 ? "Your role can't publish announcements" : "Could not publish");
  }

  async function removeAnn(a: Announcement) {
    const res = await fetch(`/api/announcements/${a.id}`, { method: "DELETE" });
    if (res.ok) { toast.success("Announcement removed"); load(); }
    else toast.error("Could not remove the announcement");
  }

  const sortedAnns = useMemo(
    () => [...(anns || [])].sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.createdAt.localeCompare(a.createdAt)),
    [anns],
  );

  const audienceMeta = AUDIENCES.find(a => a.value === audience);

  return (
    <MotionConfig reducedMotion="user">
      <PageFade>
        <ModuleHeader title="Communication" sub="Central SMS & WhatsApp dashboard — attendance alerts, fee reminders, campus notices.">
          {canPost && (
            <Button onClick={() => setAnnOpen(true)} className="rounded-xl bg-primary text-primary-foreground hover:bg-primary/90">
              <Megaphone size={14} className="mr-1.5" aria-hidden /> New announcement
            </Button>
          )}
        </ModuleHeader>

        <div className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard icon={MessageSquare} label="Messages total" value={String(stats.total)} tone="pine" />
          <StatCard icon={CheckCheck} label="Delivered" value={String(stats.sent)} tone="gold" delay={0.05} />
          <StatCard icon={MessageCircle} label="WhatsApp" value={String(stats.whatsapp)} tone="pine" delay={0.1} />
          <StatCard icon={TriangleAlert} label="Failed" value={String(stats.failed)} tone="rose" delay={0.15} />
        </div>

        <Tabs defaultValue="broadcast">
          <TabsList className="rounded-xl bg-secondary p-1">
            <TabsTrigger value="broadcast" className="rounded-lg text-[12.5px] font-semibold">Broadcast</TabsTrigger>
            <TabsTrigger value="board" className="rounded-lg text-[12.5px] font-semibold">Announcements board</TabsTrigger>
          </TabsList>

          {/* ------------------------------------------------ BROADCAST */}
          <TabsContent value="broadcast">
            <div className="grid gap-4 lg:grid-cols-5">
              {/* composer */}
              <div className="rounded-2xl border border-border/70 bg-card p-5 lg:col-span-2">
                <h3 className="flex items-center gap-2 text-[15px] font-bold"><Send size={15} className="text-primary" aria-hidden /> Broadcast composer</h3>
                <div className="mt-4 space-y-3.5">
                  <div className="space-y-1.5">
                    <Label>Channel</Label>
                    <div role="group" aria-label="Message channel" className="flex gap-1.5">
                      {(["SMS", "WHATSAPP"] as const).map(ch => (
                        <button
                          key={ch} type="button" onClick={() => setChannel(ch)} aria-pressed={channel === ch}
                          className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-[11.5px] font-bold uppercase tracking-wide transition-all focus-visible:outline ${
                            channel === ch
                              ? "border-primary/30 bg-primary/10 text-primary"
                              : "border-border bg-background text-muted-foreground hover:bg-secondary hover:text-foreground"
                          }`}
                        >
                          {ch === "WHATSAPP" ? <MessageCircle size={12} aria-hidden /> : <MessageSquare size={12} aria-hidden />}
                          {ch === "WHATSAPP" ? "WhatsApp" : "SMS"}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="aud-sel">Recipients</Label>
                    {/* quick-pick chips — one tap fills the recipient selector */}
                    <div role="group" aria-label="Quick pick recipients" className="flex flex-wrap gap-1.5">
                      {AUDIENCES.map(a => (
                        <button
                          key={a.value} type="button" onClick={() => setAudience(a.value)} aria-pressed={audience === a.value}
                          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-semibold transition-all focus-visible:outline ${
                            audience === a.value
                              ? "border-primary/30 bg-primary/10 text-primary"
                              : "border-border bg-background text-muted-foreground hover:bg-secondary hover:text-foreground"
                          }`}
                        >
                          <a.icon size={11.5} aria-hidden /> {a.label}
                        </button>
                      ))}
                    </div>
                    <Select value={audience} onValueChange={setAudience}>
                      <SelectTrigger id="aud-sel" className="rounded-xl" aria-label="Recipient audience"><SelectValue /></SelectTrigger>
                      <SelectContent>{AUDIENCES.map(a => <SelectItem key={a.value} value={a.value}>{a.label}</SelectItem>)}</SelectContent>
                    </Select>
                    <p className="rounded-lg bg-secondary px-3 py-2 text-[11.5px] text-muted-foreground">{audienceMeta?.hint}</p>
                  </div>

                  {/* recipient preview — resolved client-side from the live rosters */}
                  {previewList ? (
                    <div className="rounded-xl border border-border/60 bg-background/60 px-3 py-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                          Recipients resolved · {previewList.length} number{previewList.length === 1 ? "" : "s"}
                        </p>
                        {overLimit && <Badge variant="outline" className="border-gold/30 bg-gold/10 text-[9px] text-gold">first 200 sent</Badge>}
                      </div>
                      {previewList.length === 0 ? (
                        <p className="mt-2 text-[11.5px] text-muted-foreground">
                          {audience === "all_guardians"
                            ? "No enrolled students yet — guardians appear here as admissions come in."
                            : "No active staff numbers yet."}
                        </p>
                      ) : (
                        <ScrollArea className="max-h-32 pr-1.5">
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {previewList.map(r => (
                              <span key={r.phone} className="inline-flex max-w-full items-center gap-1 rounded-full border border-border bg-card px-2 py-0.5 text-[10.5px]">
                                <span className="max-w-[110px] truncate font-medium">{r.name}</span>
                                <span className="font-mono text-muted-foreground">{r.phone}</span>
                              </span>
                            ))}
                          </div>
                        </ScrollArea>
                      )}
                    </div>
                  ) : (
                    <p className="rounded-xl border border-dashed border-border/70 px-3 py-2.5 text-[11.5px] text-muted-foreground">
                      Resolved by the server at dispatch — {audience === "fees_pending" ? "from the live fees ledger" : "from today's attendance roll"}.
                    </p>
                  )}

                  <div className="space-y-1">
                    <Label htmlFor="sms-msg">Message</Label>
                    <Textarea id="sms-msg" rows={5} value={message} onChange={e => setMessage(e.target.value)} maxLength={320}
                      placeholder="e.g. Dear guardian, mid-term examinations begin Monday. Date-sheet available in the student portal." className="rounded-xl" />
                    <p className="text-right text-[10.5px] text-muted-foreground">{message.length}/320 · “Pine Hills Institute:” prefix added automatically</p>
                  </div>

                  {canBroadcast ? (
                    <Button onClick={send} disabled={sending} className="w-full rounded-xl bg-primary text-[13.5px] font-semibold text-primary-foreground hover:bg-primary/90">
                      {sending ? <Loader2 size={15} className="mr-2 animate-spin" aria-hidden /> : <Send size={15} className="mr-2" aria-hidden />}
                      {sending ? "Dispatching…" : "Dispatch broadcast"}
                    </Button>
                  ) : (
                    <p className="rounded-xl bg-secondary px-3 py-2.5 text-center text-[11.5px] text-muted-foreground">Your role has read-only access to the delivery log.</p>
                  )}
                </div>
              </div>

              {/* delivery log */}
              <div className="rounded-2xl border border-border/70 bg-card p-5 lg:col-span-3">
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="flex items-center gap-2 text-[15px] font-bold"><Radio size={15} className="text-primary" aria-hidden /> Delivery log</h3>
                  <Badge variant="outline" className="border-border text-[10px] text-muted-foreground">latest 50</Badge>
                </div>
                {logs === null ? (
                  <div className="space-y-2" aria-busy="true">
                    {[0, 1, 2, 3].map(i => <Skeleton key={i} className="h-14 rounded-xl" />)}
                  </div>
                ) : logs.length === 0 ? (
                  <EmptyState
                    icon={Radio}
                    title="No messages yet"
                    sub="Pick recipients, write the note and dispatch the very first broadcast — every message is logged here."
                  />
                ) : (
                  <ScrollArea className="h-80 pr-2">
                    <Table>
                      <TableHeader className="sticky top-0 z-10 bg-card shadow-[0_1px_0_0_var(--border)]">
                        <TableRow>
                          <TableHead className="w-[104px]">Channel</TableHead>
                          <TableHead>Recipient</TableHead>
                          <TableHead className="hidden md:table-cell">Message</TableHead>
                          <TableHead>Status</TableHead>
                          <TableHead className="hidden text-right sm:table-cell">When</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {logs.map((l, i) => (
                          <motion.tr
                            key={l.id}
                            initial={reduced ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={stagger(i)}
                            className="border-border/50"
                          >
                            <TableCell>
                              <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider ${
                                l.channel === "WHATSAPP" ? "border-primary/20 bg-primary/10 text-primary" : "border-border bg-secondary text-muted-foreground"
                              }`}>
                                {l.channel === "WHATSAPP" && <MessageCircle size={9.5} aria-hidden />}
                                {l.channel === "WHATSAPP" ? "WhatsApp" : "SMS"}
                              </span>
                            </TableCell>
                            <TableCell className="font-mono text-[11.5px]">{l.recipient}</TableCell>
                            <TableCell className="hidden max-w-[300px] truncate text-[12px] text-muted-foreground md:table-cell">{l.message}</TableCell>
                            <TableCell>
                              <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${STATUS_CHIP[l.status] || "bg-muted text-muted-foreground border-border"}`}>
                                {l.status}
                              </span>
                            </TableCell>
                            <TableCell className="hidden text-right text-[10.5px] text-muted-foreground sm:table-cell">{timeAgo(l.createdAt)}</TableCell>
                          </motion.tr>
                        ))}
                      </TableBody>
                    </Table>
                  </ScrollArea>
                )}
              </div>
            </div>
          </TabsContent>

          {/* ------------------------------------------------- BOARD */}
          <TabsContent value="board" className="space-y-3">
            {anns === null ? (
              <div className="space-y-2.5" aria-busy="true">
                {[0, 1, 2].map(i => <Skeleton key={i} className="h-[74px] rounded-2xl" />)}
              </div>
            ) : sortedAnns.length === 0 ? (
              <div className="flex flex-col items-center">
                <EmptyState
                  icon={Megaphone}
                  title="The notice board is empty"
                  sub="Publish the first announcement — pinned notices lead the board for students and staff."
                />
                {canPost && (
                  <Button onClick={() => setAnnOpen(true)} className="mt-4 rounded-xl bg-primary text-primary-foreground hover:bg-primary/90">
                    <Megaphone size={14} className="mr-1.5" aria-hidden /> Publish the first announcement
                  </Button>
                )}
              </div>
            ) : (
              sortedAnns.map((a, i) => (
                <motion.article
                  key={a.id}
                  initial={reduced ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={stagger(i)}
                  className={`group flex items-start gap-3 rounded-2xl border p-4 transition-shadow hover:shadow-[0_6px_20px_-10px_rgba(16,22,19,0.18)] ${a.pinned ? "border-gold/40 bg-gold/5" : "border-border/70 bg-card"}`}
                >
                  <span className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${a.pinned ? "bg-gold/15 text-gold" : "bg-primary/10 text-primary"}`}>
                    {a.pinned ? <Pin size={15} aria-hidden /> : <Megaphone size={15} aria-hidden />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-[14px] font-bold">{a.title}</p>
                      <Badge variant="outline" className={`text-[9.5px] ${AUDIENCE_CHIP[a.audience] || AUDIENCE_CHIP.ALL}`}>{a.audience}</Badge>
                      <span className="text-[10.5px] text-muted-foreground">{dayLabel(a.createdAt)} · {a.author}</span>
                    </div>
                    <p className="mt-1 text-[12.5px] leading-relaxed text-muted-foreground">{a.body}</p>
                  </div>
                  {canPost && (
                    <button
                      type="button" onClick={() => removeAnn(a)} aria-label={`Delete announcement: ${a.title}`}
                      className="rounded-full p-1.5 text-muted-foreground/40 opacity-0 transition hover:bg-destructive/10 hover:text-destructive focus-visible:opacity-100 focus-visible:outline group-hover:opacity-100"
                    >
                      <Trash2 size={14} aria-hidden />
                    </button>
                  )}
                </motion.article>
              ))
            )}
          </TabsContent>
        </Tabs>

        {/* announcement dialog */}
        <Dialog open={annOpen} onOpenChange={setAnnOpen}>
          <DialogContent className="max-w-md rounded-2xl">
            <DialogHeader><DialogTitle className="font-serif text-[18px]">New announcement</DialogTitle></DialogHeader>
            <div className="grid gap-3.5">
              <div className="space-y-1"><Label htmlFor="cann-t">Title *</Label><Input id="cann-t" value={na.title} onChange={e => setNa({ ...na, title: e.target.value })} className="rounded-xl" /></div>
              <div className="space-y-1"><Label htmlFor="cann-b">Body *</Label><Textarea id="cann-b" rows={4} value={na.body} onChange={e => setNa({ ...na, body: e.target.value })} className="rounded-xl" /></div>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-1"><Label>Audience</Label>
                  <Select value={na.audience} onValueChange={v => setNa({ ...na, audience: v })}>
                    <SelectTrigger className="w-44 rounded-xl" aria-label="Audience"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ALL">Everyone</SelectItem>
                      <SelectItem value="STUDENTS">Students</SelectItem>
                      <SelectItem value="STAFF">Staff</SelectItem>
                    </SelectContent>
                  </Select></div>
                <div className="flex items-center gap-2">
                  <Switch checked={na.pinned} onCheckedChange={v => setNa({ ...na, pinned: v })} id="cann-pin" aria-label="Pin announcement to the top" />
                  <Label htmlFor="cann-pin" className="text-[12.5px]">Pin to top</Label>
                </div>
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setAnnOpen(false)} className="rounded-xl">Cancel</Button>
              <Button onClick={addAnnouncement} className="rounded-xl bg-primary text-primary-foreground hover:bg-primary/90">Publish</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </PageFade>
    </MotionConfig>
  );
}
