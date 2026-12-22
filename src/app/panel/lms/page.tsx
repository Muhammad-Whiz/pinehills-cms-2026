"use client";

// ============================================================
// LMS & TIMETABLE — weekly planner grid, syllabus planner,
// campus announcements. Samsung-minimal Pine Hills aesthetic.
// APIs (contracts preserved verbatim):
//   GET  /api/timetable?program=…        → { slots }
//   POST /api/timetable                  → { slot }
//   GET  /api/announcements              → { announcements }
//   POST /api/announcements              → { announcement }
//   DELETE /api/announcements/:id        → { ok }
// ============================================================
import { useCallback, useEffect, useMemo, useState } from "react";
import { motion, MotionConfig, useReducedMotion } from "framer-motion";
import {
  CalendarRange, Megaphone, Pin, Plus, BookOpen, Trash2, ListChecks,
  Printer, Users, GraduationCap, Loader2, Radar,
} from "lucide-react";
import { toast } from "sonner";
import { ModuleHeader, PageFade, EmptyState, StatCard } from "@/components/shell/kit";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { PROGRAMS, SEMESTERS, DAYS, SUBJECTS } from "@/lib/types";
import { fmtDate } from "@/lib/format";
import type { TimetableSlot, Announcement } from "@/lib/types";

const SLOT_COLORS = ["#0d5c46", "#b08a2e", "#3d7ea6", "#8a5a9e", "#c2664b", "#1d7a5f", "#5c6b73"];
const colorFor = (s: string) => SLOT_COLORS[[...s].reduce((a, c) => a + c.charCodeAt(0), 0) % SLOT_COLORS.length];

const AUDIENCE_CHIP: Record<string, string> = {
  ALL: "bg-primary/10 text-primary border-primary/25",
  STUDENTS: "bg-gold/10 text-gold border-gold/30",
  STAFF: "bg-secondary text-muted-foreground border-border",
};

const TIMETABLE_ROLES = ["SUPREME_MD", "PRINCIPAL", "TEACHER", "ADMISSION", "ACCOUNTS"];
const ANNOUNCE_ROLES = ["SUPREME_MD", "PRINCIPAL", "HR", "ADMISSION", "ACCOUNTS"];

/** date-only ISO ("2026-02-11") → Today / Yesterday / pretty date */
function dayLabel(iso: string): string {
  const d = new Date(iso + (iso.length === 10 ? "T00:00:00" : ""));
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const diff = Math.round((today.getTime() - new Date(iso + (iso.length === 10 ? "T00:00:00" : "")).getTime()) / 86400000);
  if (diff === 0) return "Today";
  if (diff === 1) return "Yesterday";
  return fmtDate(iso.length === 10 ? iso : d.toISOString().slice(0, 10));
}

export default function LmsPage() {
  const [program, setProgram] = useState<string>(PROGRAMS[0]);
  const [semester, setSemester] = useState<string>("all");
  const [slots, setSlots] = useState<TimetableSlot[] | null>(null);
  const [anns, setAnns] = useState<Announcement[] | null>(null);
  const [teachers, setTeachers] = useState<string[]>([]);
  const [role, setRole] = useState<string>("");

  const [ttOpen, setTtOpen] = useState(false);
  const [annOpen, setAnnOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [ns, setNs] = useState({ day: "Mon", start: "09:00", end: "10:00", subject: "", teacher: "", room: "R-101", semester: "1st" });
  const [na, setNa] = useState({ title: "", body: "", audience: "ALL", pinned: false });

  const reduced = useReducedMotion();
  const stagger = (i: number) => ({ delay: reduced ? 0 : i * 0.045, duration: 0.3 });

  const load = useCallback(() => {
    fetch(`/api/timetable?program=${encodeURIComponent(program)}`)
      .then(r => r.json()).then(d => setSlots(d.slots || [])).catch(() => setSlots([]));
    fetch("/api/announcements")
      .then(r => r.json()).then(d => setAnns(d.announcements || [])).catch(() => setAnns([]));
  }, [program]);
  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    // Lecturer roster → teacher suggestions in the schedule dialog (real staff records)
    fetch("/api/staff").then(r => r.json())
      .then(d => setTeachers((d.staff || []).filter((s: { status?: string }) => s.status !== "Resigned").map((s: { name: string }) => s.name)))
      .catch(() => {});
    fetch("/api/auth/me").then(r => (r.ok ? r.json() : null))
      .then(d => setRole(d?.user?.role || "")).catch(() => {});
  }, []);

  const canManageTimetable = TIMETABLE_ROLES.includes(role);
  const canPostAnn = ANNOUNCE_ROLES.includes(role);

  async function addSlot() {
    if (!ns.subject.trim()) { toast.error("Pick a subject first"); return; }
    if (ns.end <= ns.start) { toast.error("End time must be after the start"); return; }
    setSaving(true);
    const res = await fetch("/api/timetable", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...ns, program }),
    });
    setSaving(false);
    if (res.ok) {
      toast.success("Class scheduled", { description: `${ns.day} · ${ns.start}–${ns.end} · ${ns.subject}` });
      setTtOpen(false); setNs({ ...ns, subject: "" }); load();
    } else {
      toast.error(res.status === 403 ? "Your role can't edit the timetable" : "Could not schedule the class");
    }
  }

  async function addAnnouncement() {
    if (!na.title.trim() || !na.body.trim()) { toast.error("Title and body required"); return; }
    setSaving(true);
    const res = await fetch("/api/announcements", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(na),
    });
    setSaving(false);
    if (res.ok) {
      toast.success("Announcement published");
      setAnnOpen(false); setNa({ title: "", body: "", audience: "ALL", pinned: false }); load();
    } else {
      toast.error(res.status === 403 ? "Your role can't publish announcements" : "Could not publish");
    }
  }

  async function removeAnn(a: Announcement) {
    const res = await fetch(`/api/announcements/${a.id}`, { method: "DELETE" });
    if (res.ok) { toast.success("Announcement removed"); load(); }
    else toast.error("Could not remove the announcement");
  }

  const visible = useMemo(
    () => (slots || []).filter(s => semester === "all" || s.semester === semester),
    [slots, semester],
  );

  const byDay = useMemo(
    () => DAYS.map(d => ({ day: d, items: visible.filter(s => s.day === d).sort((a, b) => a.start.localeCompare(b.start)) })),
    [visible],
  );

  const subjectsCovered = new Set(visible.map(s => s.subject)).size;
  const teachersOn = new Set(visible.map(s => s.teacher).filter(t => t && t !== "TBA")).size;
  const daysCovered = DAYS.filter(d => visible.some(s => s.day === d)).length;

  const sortedAnns = useMemo(
    () => [...(anns || [])].sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.createdAt.localeCompare(a.createdAt)),
    [anns],
  );

  const subjectList = SUBJECTS[program] || [];

  return (
    <MotionConfig reducedMotion="user">
      <PageFade>
        <ModuleHeader title="LMS & Timetable" sub="Weekly class planner, syllabus tracking and campus announcements.">
          <Button
            variant="outline" onClick={() => window.print()}
            className="rounded-xl print:hidden" aria-label="Print the weekly timetable"
          >
            <Printer size={14} className="mr-1.5" aria-hidden /> Print
          </Button>
          {canManageTimetable && (
            <Button variant="outline" onClick={() => setTtOpen(true)} className="rounded-xl print:hidden">
              <Plus size={14} className="mr-1.5" aria-hidden /> Add class
            </Button>
          )}
          {canPostAnn && (
            <Button onClick={() => setAnnOpen(true)} className="rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 print:hidden">
              <Megaphone size={14} className="mr-1.5" aria-hidden /> New announcement
            </Button>
          )}
        </ModuleHeader>

        <Tabs defaultValue="timetable">
          <TabsList className="rounded-xl bg-secondary p-1 print:hidden">
            <TabsTrigger value="timetable" className="rounded-lg text-[12.5px] font-semibold">Timetable</TabsTrigger>
            <TabsTrigger value="announcements" className="rounded-lg text-[12.5px] font-semibold">Announcements</TabsTrigger>
          </TabsList>

          {/* ------------------------------------------------ TIMETABLE */}
          <TabsContent value="timetable" className="space-y-4">
            <div className="flex flex-wrap items-center gap-2 print:hidden">
              <Select
                value={program}
                onValueChange={p => {
                  setProgram(p);
                  // keep the dialog's subject selection valid for the new program
                  setNs(n => (SUBJECTS[p]?.includes(n.subject) || !n.subject ? n : { ...n, subject: "" }));
                }}
              >
                <SelectTrigger className="h-10 w-[260px] rounded-xl bg-card" aria-label="Program"><SelectValue /></SelectTrigger>
                <SelectContent>{PROGRAMS.map(p => <SelectItem key={p} value={p}>{p}</SelectItem>)}</SelectContent>
              </Select>
              <Select value={semester} onValueChange={setSemester}>
                <SelectTrigger className="h-10 w-[150px] rounded-xl bg-card" aria-label="Semester filter"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All semesters</SelectItem>
                  {SEMESTERS.map(s => <SelectItem key={s} value={s}>{s} semester</SelectItem>)}
                </SelectContent>
              </Select>
            </div>

            {/* stat row — every number derived from real timetable slots */}
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4 print:hidden">
              <StatCard icon={CalendarRange} label="Slots / week" value={slots === null ? "—" : String(visible.length)}
                hint={program} tone="pine" />
              <StatCard icon={BookOpen} label="Subjects covered" value={slots === null ? "—" : String(subjectsCovered)}
                hint="unique subjects this grid" tone="gold" delay={0.05} />
              <StatCard icon={Users} label="Teachers rostered" value={slots === null ? "—" : String(teachersOn)}
                hint="distinct names on the grid" tone="slate" delay={0.1} />
              <StatCard icon={Radar} label="Week coverage" value={slots === null ? "—" : `${Math.round((daysCovered / DAYS.length) * 100)}%`}
                hint={`${daysCovered} of ${DAYS.length} days have classes`} tone="pine" delay={0.15} />
            </div>

            {/* print-only header so the printed planner is self-contained */}
            <div className="hidden print:mb-3 print:block">
              <p className="font-serif text-[18px] font-bold">Pine Hills Institute — Weekly Timetable</p>
              <p className="text-[12px] text-muted-foreground">{program}{semester !== "all" ? ` · ${semester} semester` : ""} · printed {fmtDate(new Date().toISOString().slice(0, 10))}</p>
            </div>

            {slots === null ? (
              <div className="grid gap-3 md:grid-cols-3 xl:grid-cols-5">
                {DAYS.map(d => (
                  <div key={d} className="rounded-2xl border border-border/70 bg-card p-3.5" aria-hidden>
                    <Skeleton className="mb-3 h-3 w-12" />
                    <div className="space-y-2"><Skeleton className="h-16 rounded-xl" /><Skeleton className="h-16 rounded-xl" /></div>
                  </div>
                ))}
              </div>
            ) : visible.length === 0 ? (
              <div className="flex flex-col items-center">
                <EmptyState
                  icon={CalendarRange}
                  title="No classes scheduled yet"
                  sub={`The ${program} planner is a blank page. Schedule the first slot and the weekly grid fills in instantly.`}
                />
                {canManageTimetable && (
                  <Button onClick={() => setTtOpen(true)} className="mt-4 rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 print:hidden">
                    <Plus size={14} className="mr-1.5" aria-hidden /> Create the first timetable slot
                  </Button>
                )}
              </div>
            ) : (
              <div className="grid gap-3 md:grid-cols-3 xl:grid-cols-5 print:grid-cols-5 print:gap-2">
                {byDay.map(({ day, items }, di) => (
                  <motion.section
                    key={day} initial={reduced ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
                    transition={stagger(di)} aria-label={`${day} column`}
                    className="rounded-2xl border border-border/70 bg-card p-3.5 print:break-inside-avoid print:border-border"
                  >
                    <p className="mb-2.5 text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground">{day}</p>
                    <div className="space-y-2">
                      {items.map(s => {
                        const c = colorFor(s.subject);
                        return (
                          <div
                            key={s.id}
                            style={{ borderLeftColor: c, background: `color-mix(in srgb, ${c} 7%, transparent)` }}
                            className="rounded-xl border-l-[3px] p-2.5 shadow-[0_1px_4px_-2px_rgba(16,22,19,0.12)]"
                          >
                            <p className="text-[12.5px] font-semibold leading-tight text-foreground">{s.subject}</p>
                            <p className="mt-1 font-mono text-[10.5px] text-muted-foreground">{s.start}–{s.end} · {s.room}</p>
                            <p className="text-[10.5px] text-muted-foreground">{s.teacher}</p>
                          </div>
                        );
                      })}
                      {!items.length && (
                        <p className="rounded-xl border border-dashed border-border/70 py-5 text-center text-[11px] text-muted-foreground/70">
                          No classes
                        </p>
                      )}
                    </div>
                  </motion.section>
                ))}
              </div>
            )}

            <p className="text-[11px] text-muted-foreground print:hidden">
              Tip: <span className="font-semibold">Print</span> produces a clean A4 planner — controls and stats are hidden automatically.
            </p>
          </TabsContent>

          {/* -------------------------------------------- ANNOUNCEMENTS */}
          <TabsContent value="announcements" className="space-y-3">
            {anns === null ? (
              <div className="space-y-2.5" aria-busy="true">
                {[0, 1, 2].map(i => <Skeleton key={i} className="h-[74px] rounded-2xl" />)}
              </div>
            ) : sortedAnns.length === 0 ? (
              <div className="flex flex-col items-center">
                <EmptyState
                  icon={Megaphone}
                  title="No announcements yet"
                  sub="Publish the first notice and it lands here — pinned items always lead the board."
                />
                {canPostAnn && (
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
                  {canPostAnn && (
                    <button
                      type="button" onClick={() => removeAnn(a)} aria-label={`Delete announcement: ${a.title}`}
                      className="rounded-full p-1.5 text-muted-foreground/40 opacity-0 transition hover:bg-destructive/10 hover:text-destructive focus-visible:opacity-100 focus-visible:outline group-hover:opacity-100 print:hidden"
                    >
                      <Trash2 size={14} aria-hidden />
                    </button>
                  )}
                </motion.article>
              ))
            )}
          </TabsContent>
        </Tabs>

        {/* ------------------------------------------- SYLLABUS PLANNER */}
        <section className="mt-6" aria-label="Syllabus planner">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <ListChecks size={15} className="text-primary" aria-hidden />
            <h3 className="text-[14.5px] font-bold">Syllabus planner</h3>
            <Badge variant="outline" className="border-border text-[9.5px] text-muted-foreground">weekly coverage tracking</Badge>
          </div>
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-card/50 px-6 py-12 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
              <GraduationCap size={20} aria-hidden />
            </span>
            <p className="mt-3 text-[14px] font-semibold text-foreground">Weekly syllabus tracking is ready to switch on</p>
            <p className="mt-1 max-w-md text-[12.5px] leading-relaxed text-muted-foreground">
              Per-subject progress bars with <span className="font-semibold text-foreground/80">Planned · In Progress · Done</span> chips
              and week-by-week topics will live here. The planner endpoint
              (<code className="rounded bg-secondary px-1 py-0.5 font-mono text-[10.5px]">/api/syllabus</code>) isn&apos;t wired up yet,
              so nothing is shown rather than placeholder data.
            </p>
          </div>
        </section>

        {/* -------------------------------------------------- DIALOGS */}
        <Dialog open={ttOpen} onOpenChange={setTtOpen}>
          <DialogContent className="max-w-md rounded-2xl">
            <DialogHeader><DialogTitle className="font-serif text-[18px]">Schedule a class</DialogTitle></DialogHeader>
            <div className="grid grid-cols-2 gap-3.5">
              <div className="space-y-1"><Label>Day</Label>
                <Select value={ns.day} onValueChange={v => setNs({ ...ns, day: v })}>
                  <SelectTrigger className="rounded-xl" aria-label="Day"><SelectValue /></SelectTrigger>
                  <SelectContent>{DAYS.map(d => <SelectItem key={d} value={d}>{d}</SelectItem>)}</SelectContent>
                </Select></div>
              <div className="space-y-1"><Label>Semester</Label>
                <Select value={ns.semester} onValueChange={v => setNs({ ...ns, semester: v })}>
                  <SelectTrigger className="rounded-xl" aria-label="Semester"><SelectValue /></SelectTrigger>
                  <SelectContent>{SEMESTERS.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
                </Select></div>
              <div className="space-y-1"><Label htmlFor="cls-start">Start</Label><Input id="cls-start" type="time" value={ns.start} onChange={e => setNs({ ...ns, start: e.target.value })} className="rounded-xl" /></div>
              <div className="space-y-1"><Label htmlFor="cls-end">End</Label><Input id="cls-end" type="time" value={ns.end} onChange={e => setNs({ ...ns, end: e.target.value })} className="rounded-xl" /></div>
              <div className="col-span-2 space-y-1">
                <Label htmlFor="cls-sub">Subject — {program} *</Label>
                <Select value={ns.subject} onValueChange={v => setNs({ ...ns, subject: v })}>
                  <SelectTrigger id="cls-sub" className="rounded-xl" aria-label="Subject">
                    <SelectValue placeholder={subjectList.length ? "Choose from the curriculum" : "No subject list for this program"} />
                  </SelectTrigger>
                  <SelectContent className="max-h-64">
                    {subjectList.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="cls-teacher">Teacher</Label>
                <Input id="cls-teacher" list="teacher-options" value={ns.teacher} onChange={e => setNs({ ...ns, teacher: e.target.value })} placeholder="Pick or type" className="rounded-xl" />
                <datalist id="teacher-options">
                  {teachers.map(t => <option key={t} value={t} />)}
                </datalist>
              </div>
              <div className="space-y-1"><Label htmlFor="cls-room">Room</Label><Input id="cls-room" value={ns.room} onChange={e => setNs({ ...ns, room: e.target.value })} className="rounded-xl" /></div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setTtOpen(false)} className="rounded-xl">Cancel</Button>
              <Button onClick={addSlot} disabled={saving} className="rounded-xl bg-primary text-primary-foreground hover:bg-primary/90">
                {saving && <Loader2 size={14} className="mr-1.5 animate-spin" aria-hidden />} Schedule
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <Dialog open={annOpen} onOpenChange={setAnnOpen}>
          <DialogContent className="max-w-md rounded-2xl">
            <DialogHeader><DialogTitle className="font-serif text-[18px]">New announcement</DialogTitle></DialogHeader>
            <div className="grid gap-3.5">
              <div className="space-y-1"><Label htmlFor="ann-t">Title *</Label><Input id="ann-t" value={na.title} onChange={e => setNa({ ...na, title: e.target.value })} className="rounded-xl" /></div>
              <div className="space-y-1"><Label htmlFor="ann-b">Body *</Label><Textarea id="ann-b" rows={4} value={na.body} onChange={e => setNa({ ...na, body: e.target.value })} className="rounded-xl" /></div>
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
                  <Switch checked={na.pinned} onCheckedChange={v => setNa({ ...na, pinned: v })} id="ann-pin" aria-label="Pin announcement to the top" />
                  <Label htmlFor="ann-pin" className="text-[12.5px]">Pin to top</Label>
                </div>
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setAnnOpen(false)} className="rounded-xl">Cancel</Button>
              <Button onClick={addAnnouncement} disabled={saving} className="rounded-xl bg-primary text-primary-foreground hover:bg-primary/90">
                {saving && <Loader2 size={14} className="mr-1.5 animate-spin" aria-hidden />} Publish
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </PageFade>
    </MotionConfig>
  );
}
