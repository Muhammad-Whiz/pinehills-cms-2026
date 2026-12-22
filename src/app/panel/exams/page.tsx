"use client";

// ============================================================
// AI & EXAMINATIONS — three-section hub
//   1 · AI Test Studio        Pico paper setter, tests & results
//   2 · Pine Hills Entry Test live leaderboard, synced from the
//                             production Entry Test software
//   3 · Admission Flow        auto activity feed — every entry
//                             test sat, ERP enrolment and fee
//                             payment lands here on its own
// ============================================================
import { useCallback, useEffect, useMemo, useState } from "react";
import { formatDistanceToNowStrict } from "date-fns";
import { motion, useReducedMotion } from "framer-motion";
import type { LucideIcon } from "lucide-react";
import {
  Activity, BookOpenCheck, Check, ChevronDown, ClipboardCheck, ClipboardList, Clock3,
  Eye, GraduationCap, Loader2, Medal, RefreshCw, Search, Sigma, Sparkles, Trash2,
  Trophy, Users, Wand2, Wallet,
} from "lucide-react";
import { toast } from "sonner";
import { ModuleHeader, PageFade, EmptyState, StatusChip, StatCard } from "@/components/shell/kit";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ScrollArea } from "@/components/ui/scroll-area";
import { PROGRAMS, SEMESTERS } from "@/lib/types";
import type { Test, McqQuestion, TestResult, EntryTestResult, Student, Role } from "@/lib/types";
import { fmtDate, pkr } from "@/lib/format";

type TestWithStats = Test & { submissions: number; avgScore: number | null };
type SyncState = { lastSyncAt?: string; lastError?: string };
type FeeLite = { id: string; studentName: string; rollNo?: string; amount: number; receiptNo?: string; paidAt?: string };
type Me = { id: string; name: string; role: Role };
type FlowKind = "test" | "enroll" | "fee";
interface FlowEvent { id: string; kind: FlowKind; at: string; title: string; desc: string; }

// ---------- design tokens ----------
const DIFF_STYLES: Record<string, string> = {
  easy: "border-primary/20 bg-primary/10 text-primary",
  moderate: "border-gold/25 bg-gold/12 text-gold",
  hard: "border-destructive/20 bg-destructive/10 text-destructive",
};
const SECTION_BAR: Record<string, string> = {
  BIOLOGY: "bg-primary",
  CHEMISTRY: "bg-gold",
  PHYSICS: "bg-[#3d7ea6]",
  ENGLISH: "bg-[#8a5a9e]",
};
const FLOW_META: Record<FlowKind, { icon: LucideIcon; chip: string; label: string }> = {
  test: { icon: ClipboardCheck, chip: "border-primary/25 bg-primary/10 text-primary", label: "Entry Test" },
  enroll: { icon: GraduationCap, chip: "border-gold/30 bg-gold/12 text-gold", label: "Admission" },
  fee: { icon: Wallet, chip: "border-border bg-secondary text-foreground/70", label: "Fee" },
};

// ---------- helpers ----------
function rel(iso?: string): string {
  if (!iso) return "—";
  const d = new Date(iso.length === 10 ? `${iso}T00:00:00` : iso);
  if (Number.isNaN(d.getTime())) return "—";
  const short = formatDistanceToNowStrict(d)
    .replace(/ seconds?/, "s").replace(/ minutes?/, "m").replace(/ hours?/, "h")
    .replace(/ days?/, "d").replace(/ months?/, "mo").replace(/ years?/, "y");
  return d.getTime() <= Date.now() ? `${short} ago` : `in ${short}`;
}

function gradeOf(pct: number): { label: string; chip: string; bar: string } {
  if (pct >= 70) return { label: "Pass · Distinction", chip: "border-primary/25 bg-primary/12 text-primary", bar: "bg-primary" };
  if (pct >= 50) return { label: "Pass", chip: "border-primary/15 bg-primary/[0.06] text-primary/75", bar: "bg-primary/55" };
  return { label: "Fail", chip: "border-destructive/20 bg-destructive/10 text-destructive", bar: "bg-destructive/75" };
}

// ---------- small presentational pieces ----------
function PctBar({ pct, tone, reduced, delay = 0 }: { pct: number; tone: string; reduced: boolean | null; delay?: number }) {
  const w = `${Math.min(100, Math.max(0, pct))}%`;
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-secondary" aria-hidden>
      <motion.div
        className={`h-full rounded-full ${tone}`}
        initial={reduced ? false : { width: 0 }}
        animate={{ width: w }}
        transition={{ duration: 0.7, delay, ease: "easeOut" }}
      />
    </div>
  );
}

function RankBadge({ rank }: { rank: number }) {
  if (rank === 1) {
    return <span title="1st — Gold" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#f0cd6d] to-[#b8860b] text-[12px] font-black text-white shadow-[0_3px_10px_-2px_rgba(184,134,11,0.6)] ring-2 ring-[#b8860b]/25">1</span>;
  }
  if (rank === 2) {
    return <span title="2nd — Silver" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#e8ecf2] to-[#98a4b3] text-[12px] font-black text-white shadow-[0_3px_10px_-2px_rgba(100,116,139,0.55)] ring-2 ring-[#98a4b3]/30">2</span>;
  }
  if (rank === 3) {
    return <span title="3rd — Bronze" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#e0a877] to-[#b4622d] text-[12px] font-black text-white shadow-[0_3px_10px_-2px_rgba(180,98,45,0.55)] ring-2 ring-[#b4622d]/25">3</span>;
  }
  return <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-secondary text-[12px] font-bold text-muted-foreground">{rank}</span>;
}

function EmptyArt({ icon: Icon }: { icon: LucideIcon }) {
  return (
    <div className="relative mx-auto flex h-16 w-16 items-center justify-center" aria-hidden>
      <span className="absolute inset-1 rounded-2xl bg-gradient-to-br from-primary/15 to-gold/15 blur-[3px]" />
      <span className="absolute -right-1 -top-0.5 h-3 w-3 rounded-full bg-gold/40" />
      <span className="absolute -bottom-0.5 -left-1.5 h-2 w-2 rounded-full bg-primary/35" />
      <span className="relative flex h-11 w-11 items-center justify-center rounded-xl border border-primary/20 bg-card text-primary shadow-sm">
        <Icon size={19} aria-hidden />
      </span>
    </div>
  );
}

function HubEmpty({ icon, title, sub }: { icon: LucideIcon; title: string; sub?: string }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-card/50 px-6 py-12 text-center">
      <EmptyArt icon={icon} />
      <p className="mt-3 text-[14px] font-semibold text-foreground">{title}</p>
      {sub && <p className="mt-1 max-w-sm text-[12.5px] text-muted-foreground">{sub}</p>}
    </div>
  );
}

function SectionBars({ sections }: { sections: NonNullable<EntryTestResult["sections"]> }) {
  return (
    <div className="grid gap-x-8 gap-y-3.5 sm:grid-cols-2">
      {sections.map(s => {
        const pct = s.total ? Math.round((s.score / s.total) * 100) : 0;
        const bar = SECTION_BAR[s.section.toUpperCase()] || "bg-muted-foreground";
        return (
          <div key={s.section}>
            <div className="mb-1.5 flex items-center justify-between text-[11px]">
              <span className="font-bold uppercase tracking-[0.12em] text-foreground/75">{s.section}</span>
              <span className="font-mono text-muted-foreground">{s.score}/{s.total} · {pct}%</span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-secondary" aria-hidden>
              <div className={`h-full rounded-full ${bar}`} style={{ width: `${Math.min(100, pct)}%` }} />
            </div>
            <p className="mt-1 text-[10px] text-muted-foreground">{s.correct} correct · {s.attempted} attempted</p>
          </div>
        );
      })}
    </div>
  );
}

function QuestionList({ questions }: { questions: McqQuestion[] }) {
  return (
    <ol className="space-y-3">
      {questions.map((q, i) => (
        <li key={i} className="rounded-xl border border-border/60 bg-background/60 p-3.5 transition-shadow hover:shadow-[0_8px_20px_-12px_rgba(16,22,19,0.35)]">
          <div className="flex items-start gap-2.5">
            <span className="mt-0.5 flex h-5.5 w-5.5 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-[10.5px] font-black text-primary">{i + 1}</span>
            <p className="text-[13px] font-semibold leading-snug">{q.q}</p>
          </div>
          <ul className="mt-2 grid gap-1.5 sm:grid-cols-2 sm:pl-8">
            {q.options.map((o, oi) => (
              <li key={oi} className={`flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-[12px] ${oi === q.answer ? "bg-primary/8 font-semibold text-primary ring-1 ring-primary/25" : "text-muted-foreground"}`}>
                <span className={`flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-full border text-[9px] font-bold ${oi === q.answer ? "border-primary/30 bg-primary/10 text-primary" : ""}`}>{String.fromCharCode(65 + oi)}</span>
                <span className="min-w-0 flex-1">{o}</span>
                {oi === q.answer && <Check size={12.5} className="shrink-0 text-primary" aria-hidden />}
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ol>
  );
}

function CandidateCard({ r, rank, open, onToggle, reduced }: {
  r: EntryTestResult; rank: number; open: boolean; onToggle: () => void; reduced: boolean | null;
}) {
  const g = gradeOf(r.percentage);
  return (
    <div className={`rounded-2xl border bg-card p-4 shadow-sm transition-colors ${open ? "border-primary/30" : "border-border/70"}`}>
      <div className="flex items-center gap-3">
        <RankBadge rank={rank} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[13.5px] font-bold">{r.fullName}</p>
          <p className="truncate text-[11px] text-muted-foreground">s/o {r.fatherName || "—"} · {r.rollNumber || "no roll"}</p>
        </div>
        <p className="shrink-0 font-serif text-[19px] font-bold leading-none">{r.percentage}<span className="text-[12px] font-sans text-muted-foreground">%</span></p>
      </div>
      <div className="mt-3 flex items-center gap-2.5">
        <PctBar pct={r.percentage} tone={g.bar} reduced={reduced} />
        <span className={`shrink-0 inline-flex items-center rounded-full border px-2 py-0.5 text-[9.5px] font-black uppercase tracking-wider ${g.chip}`}>{g.label}</span>
      </div>
      <div className="mt-3 flex items-center justify-between gap-2">
        <span className="truncate rounded-md border border-border/70 bg-secondary px-1.5 py-0.5 font-mono text-[10px] font-semibold text-foreground/70" title={r.referenceNumber}>{r.referenceNumber}</span>
        {r.sections?.length ? (
          <Button variant="ghost" size="sm" onClick={onToggle} aria-expanded={open} aria-label={`Section breakdown for ${r.fullName}`}
            className="h-7 rounded-lg px-2 text-[11px] text-muted-foreground">
            Sections <ChevronDown size={12} aria-hidden className={`ml-1 transition-transform ${open ? "rotate-180" : ""}`} />
          </Button>
        ) : null}
      </div>
      {open && r.sections?.length ? (
        <motion.div initial={reduced ? false : { opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} className="mt-3 border-t border-border/60 pt-3">
          <SectionBars sections={r.sections} />
        </motion.div>
      ) : null}
    </div>
  );
}

// ============================================================
export default function ExamsPage() {
  const reduced = useReducedMotion();

  // ---- data ----
  const [me, setMe] = useState<Me | null>(null);
  const [tests, setTests] = useState<TestWithStats[] | null>(null);
  const [entry, setEntry] = useState<EntryTestResult[] | null>(null);
  const [sync, setSync] = useState<SyncState | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [students, setStudents] = useState<Student[] | null>(null);
  const [flowData, setFlowData] = useState<{ collected: number; recentFees: FeeLite[] } | null>(null);

  // ---- AI creator state ----
  const [aiTopic, setAiTopic] = useState("");
  const [aiCount, setAiCount] = useState("8");
  const [aiDiff, setAiDiff] = useState("moderate");
  const [aiProgram, setAiProgram] = useState<string>(PROGRAMS[0]);
  const [aiSemester, setAiSemester] = useState("1st");
  const [aiSubject, setAiSubject] = useState("");
  const [aiQuestions, setAiQuestions] = useState<McqQuestion[] | null>(null);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiTitle, setAiTitle] = useState("");
  const [publishing, setPublishing] = useState(false);

  // ---- results viewer ----
  const [viewTest, setViewTest] = useState<TestWithStats | null>(null);
  const [results, setResults] = useState<TestResult[]>([]);

  // ---- entry-test leaderboard controls ----
  const [eq, setEq] = useState("");
  const [efilter, setEfilter] = useState("all");
  const [openRow, setOpenRow] = useState<string | null>(null);

  const canSync = !!me && me.role !== "STUDENT";
  const canManageTests = !!me && ["SUPREME_MD", "PRINCIPAL", "TEACHER", "ADMISSION"].includes(me.role);

  const loadTests = useCallback(() => {
    fetch("/api/tests").then(r => r.json()).then(d => setTests(d.tests)).catch(() => setTests([]));
  }, []);
  const loadEntry = useCallback(() => {
    fetch("/api/entrytest/results")
      .then(r => r.json())
      .then(d => { setEntry(d.results || []); setSync(d.sync || null); })
      .catch(() => setEntry([]));
  }, []);
  const loadFlow = useCallback(() => {
    fetch("/api/students").then(r => r.json()).then(d => setStudents(d.students || [])).catch(() => setStudents([]));
    fetch("/api/dashboard")
      .then(r => r.json())
      .then(d => setFlowData({ collected: d?.stats?.collected ?? 0, recentFees: d?.recentFees || [] }))
      .catch(() => setFlowData({ collected: 0, recentFees: [] }));
  }, []);

  useEffect(() => {
    fetch("/api/auth/me").then(r => (r.ok ? r.json() : null)).then(d => setMe(d?.user ?? null)).catch(() => setMe(null));
    loadTests();
    loadEntry();
    loadFlow();
  }, [loadTests, loadEntry, loadFlow]);

  // ---- AI creator actions (unchanged API calls) ----
  async function generate() {
    if (!aiTopic.trim()) { toast.error("Enter a topic for the AI paper setter"); return; }
    setAiBusy(true);
    setAiQuestions(null);
    try {
      const res = await fetch("/api/ai/test", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topic: aiTopic, count: Number(aiCount), difficulty: aiDiff, program: aiProgram }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "AI generation failed");
      setAiQuestions(d.questions);
      toast.success(`Pico drafted ${d.questions.length} questions — review before publishing`);
    } catch (e) { toast.error(e instanceof Error ? e.message : "AI generation failed"); }
    setAiBusy(false);
  }

  async function publish(status: "Draft" | "Published") {
    if (!aiQuestions?.length) return;
    setPublishing(true);
    try {
      const res = await fetch("/api/tests", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: aiTitle.trim() || `${aiTopic} — Sessional (${aiSemester})`,
          subject: aiSubject.trim() || aiTopic, program: aiProgram, semester: aiSemester,
          topic: aiTopic, durationMin: 30, questions: aiQuestions, aiGenerated: true, status,
        }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error);
      toast.success(status === "Published" ? "Test published to students" : "Saved as draft");
      setAiQuestions(null); setAiTopic(""); setAiTitle(""); setAiSubject("");
      loadTests();
    } catch (e) { toast.error(e instanceof Error ? e.message : "Could not save test"); }
    setPublishing(false);
  }

  async function viewResults(t: TestWithStats) {
    setViewTest(t);
    const r = await fetch(`/api/tests/${t.id}/results`).then(x => x.json());
    setResults(r.results || []);
  }

  async function setTestStatus(t: TestWithStats, status: string) {
    await fetch(`/api/tests/${t.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status }) });
    toast.success(`Test marked ${status.toLowerCase()}`);
    loadTests();
  }

  async function removeTest(t: TestWithStats) {
    if (!confirm(`Delete "${t.title}" and its results?`)) return;
    const res = await fetch(`/api/tests/${t.id}`, { method: "DELETE" });
    if (res.ok) { toast.success("Test deleted"); loadTests(); } else toast.error("Only the Director may delete tests");
  }

  async function syncNow() {
    setSyncing(true);
    try {
      const res = await fetch("/api/entrytest/sync", { method: "POST" });
      const d = await res.json();
      if (!res.ok || !d.ok) throw new Error(d.error || "Sync failed");
      if (d.added > 0) toast.success(`${d.added} new result${d.added === 1 ? "" : "s"} synced`, { description: `${d.total} candidates now on the leaderboard` });
      else toast.info("Leaderboard already up to date", { description: "No new results from the Entry Test software" });
      loadEntry();
    } catch (e) {
      toast.error("Entry Test sync failed", { description: e instanceof Error ? e.message : "Check the Entry Test software is reachable" });
    }
    setSyncing(false);
  }

  // ---- derived: tests ----
  const publishedCount = tests?.filter(t => t.status === "Published").length || 0;
  const aiMade = tests?.filter(t => t.aiGenerated).length || 0;
  const submissions = tests?.reduce((a, t) => a + t.submissions, 0) || 0;

  // ---- derived: entry test ----
  const list = entry ?? [];
  const totalE = list.length;
  const distCount = list.filter(r => r.percentage >= 70).length;
  const passRate = totalE ? Math.round((list.filter(r => r.percentage >= 50).length / totalE) * 100) : 0;
  const highest = totalE ? Math.max(...list.map(r => r.percentage)) : 0;
  const avgE = totalE ? Math.round(list.reduce((a, r) => a + r.percentage, 0) / totalE) : 0;

  const filteredEntry = useMemo(() => {
    const q = eq.trim().toLowerCase();
    return list.filter(r => {
      if (efilter === "distinction" && r.percentage < 70) return false;
      if (efilter === "pass" && (r.percentage < 50 || r.percentage >= 70)) return false;
      if (efilter === "fail" && r.percentage >= 50) return false;
      if (q && ![r.fullName, r.fatherName, r.rollNumber, r.referenceNumber].join(" ").toLowerCase().includes(q)) return false;
      return true;
    });
  }, [list, eq, efilter]);

  // ---- derived: admission flow ----
  const conversions = students ? students.filter(s => (s.resultNote || "").toLowerCase().includes("entry test")).length : null;

  const flowEvents = useMemo<FlowEvent[]>(() => {
    const evts: FlowEvent[] = [];
    list.forEach(r => {
      if (!r.submittedAt) return;
      evts.push({ id: `et-${r.id}`, kind: "test", at: r.submittedAt, title: r.fullName, desc: `sat the Pine Hills Entry Test — ${r.percentage}%` });
    });
    (students || []).forEach(s => {
      if (s.source !== "ERP") return;
      evts.push({
        id: `en-${s.id}`, kind: "enroll",
        at: s.admissionDate.length === 10 ? `${s.admissionDate}T00:00:00` : s.admissionDate,
        title: s.name, desc: `enrolled & paid via Phin-ERP · token ${s.erpToken || s.rollNo}`,
      });
    });
    (flowData?.recentFees || []).forEach(f => {
      if (!f.paidAt) return;
      evts.push({ id: `fee-${f.id}`, kind: "fee", at: f.paidAt, title: f.studentName, desc: `paid PKR ${f.amount.toLocaleString("en-PK")} · receipt ${f.receiptNo || f.rollNo || "—"}` });
    });
    return evts.sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime()).slice(0, 30);
  }, [list, students, flowData]);

  return (
    <PageFade>
      <div aria-hidden className="mb-3 h-1 w-24 rounded-full bg-gradient-to-r from-[#0d5c46] to-[#b8860b]" />
      <ModuleHeader
        title="AI & Examinations"
        sub="Generative AI paper setting, the live Pine Hills Entry Test leaderboard and an admissions auto-flow feed — powered by Pico."
      >
        <span className="hidden items-center gap-1.5 rounded-full border border-primary/20 bg-primary/8 px-3 py-1.5 text-[10.5px] font-bold uppercase tracking-wider text-primary sm:inline-flex">
          <Sparkles size={11} className="text-gold" aria-hidden /> Pico online
        </span>
      </ModuleHeader>

      <Tabs defaultValue="studio" className="space-y-4">
        <TabsList className="rounded-xl bg-secondary p-1">
          <TabsTrigger value="studio" className="rounded-lg text-[12.5px] font-semibold">
            <Sparkles size={12.5} className="mr-1 text-gold" aria-hidden /> AI Studio
          </TabsTrigger>
          <TabsTrigger value="entrytest" className="rounded-lg text-[12.5px] font-semibold">
            <Trophy size={12.5} className="mr-1 text-primary" aria-hidden /> Entry Test
          </TabsTrigger>
          <TabsTrigger value="flow" className="rounded-lg text-[12.5px] font-semibold">
            <Activity size={12.5} className="mr-1 text-muted-foreground" aria-hidden /> Admission Flow
          </TabsTrigger>
        </TabsList>

        {/* ================= 1 · AI TEST STUDIO ================= */}
        <TabsContent value="studio" className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard icon={ClipboardList} label="Tests in system" value={String(tests?.length || 0)} tone="pine" />
            <StatCard icon={BookOpenCheck} label="Published" value={String(publishedCount)} tone="gold" delay={0.04} />
            <StatCard icon={Wand2} label="AI-generated" value={String(aiMade)} hint="By Pico paper setter" tone="gold" delay={0.08} />
            <StatCard icon={Trophy} label="Submissions" value={String(submissions)} tone="slate" delay={0.12} />
          </div>

          <div className={canManageTests ? "grid gap-4 lg:grid-cols-5" : ""}>
            {/* --- Pico paper setter --- */}
            {canManageTests && (
              <div className="overflow-hidden rounded-2xl border border-border/70 bg-card shadow-[0_2px_12px_-6px_rgba(16,22,19,0.08)] lg:col-span-2">
                <div aria-hidden className="h-1.5 w-full bg-gradient-to-r from-[#0d5c46] via-[#1d7a5f] to-[#b8860b]" />
                <div className="p-5">
                  <div className="flex items-center gap-2">
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#0d5c46] to-[#0b3d2e] text-gold-soft shadow-md">
                      <Wand2 size={16} aria-hidden />
                    </span>
                    <div>
                      <h3 className="text-[15px] font-bold">Pico Paper Setter</h3>
                      <p className="text-[11px] text-muted-foreground">Generative AI · reviewed before publishing</p>
                    </div>
                  </div>

                  <div className="mt-4 space-y-3.5">
                    <div className="space-y-1">
                      <Label htmlFor="ai-topic">Topic *</Label>
                      <Textarea id="ai-topic" value={aiTopic} onChange={e => setAiTopic(e.target.value)} rows={2}
                        placeholder="e.g. Urinary catheterization procedure and infection control" className="rounded-xl" />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <Label>Questions</Label>
                        <Select value={aiCount} onValueChange={setAiCount}>
                          <SelectTrigger className="rounded-xl"><SelectValue /></SelectTrigger>
                          <SelectContent>{["5", "8", "10", "12", "15"].map(n => <SelectItem key={n} value={n}>{n} MCQs</SelectItem>)}</SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-1">
                        <div className="flex items-center justify-between">
                          <Label>Difficulty</Label>
                          <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[9.5px] font-black uppercase tracking-wider ${DIFF_STYLES[aiDiff]}`}>{aiDiff}</span>
                        </div>
                        <Select value={aiDiff} onValueChange={setAiDiff}>
                          <SelectTrigger className="rounded-xl"><SelectValue /></SelectTrigger>
                          <SelectContent><SelectItem value="easy">Easy</SelectItem><SelectItem value="moderate">Moderate</SelectItem><SelectItem value="hard">Hard</SelectItem></SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-1">
                        <Label>Program</Label>
                        <Select value={aiProgram} onValueChange={setAiProgram}>
                          <SelectTrigger className="rounded-xl"><SelectValue /></SelectTrigger>
                          <SelectContent>{PROGRAMS.map(p => <SelectItem key={p} value={p}>{p}</SelectItem>)}</SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-1">
                        <Label>Semester</Label>
                        <Select value={aiSemester} onValueChange={setAiSemester}>
                          <SelectTrigger className="rounded-xl"><SelectValue /></SelectTrigger>
                          <SelectContent>{SEMESTERS.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
                        </Select>
                      </div>
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="ai-subject">Subject label (optional)</Label>
                      <Input id="ai-subject" value={aiSubject} onChange={e => setAiSubject(e.target.value)} placeholder="e.g. Fundamentals of Nursing" className="rounded-xl" />
                    </div>
                    <Button onClick={generate} disabled={aiBusy} className="w-full rounded-xl bg-gradient-to-r from-[#0d5c46] to-[#0b3d2e] text-[13.5px] font-semibold text-white shadow-md hover:opacity-95">
                      {aiBusy ? <Loader2 size={15} className="mr-2 animate-spin" aria-hidden /> : <Sparkles size={15} className="mr-2 text-gold-soft" aria-hidden />}
                      {aiBusy ? "Pico is drafting…" : "Generate with AI"}
                    </Button>
                  </div>
                </div>
              </div>
            )}

            {/* --- tests list --- */}
            <div className={canManageTests ? "lg:col-span-3" : ""}>
              {tests === null ? (
                <div className="h-64 animate-pulse rounded-2xl bg-muted" />
              ) : tests.length === 0 ? (
                <HubEmpty icon={BookOpenCheck} title="No tests yet" sub="Describe a topic and Pico will draft your first exam-ready paper in seconds." />
              ) : (
                <div className="overflow-hidden rounded-2xl border border-border/70 bg-card">
                  <ScrollArea className="h-[56vh]">
                    <Table>
                      <TableHeader className="sticky top-0 bg-card shadow-[0_1px_0_0_var(--border)]">
                        <TableRow>
                          <TableHead>Test</TableHead>
                          <TableHead className="hidden md:table-cell">Program</TableHead>
                          <TableHead>Qs</TableHead>
                          <TableHead className="hidden sm:table-cell">Avg</TableHead>
                          <TableHead>Status</TableHead>
                          <TableHead className="text-right">Actions</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {tests.map(t => (
                          <TableRow key={t.id} className="transition-colors hover:bg-secondary/40">
                            <TableCell>
                              <div className="flex items-center gap-2">
                                {t.aiGenerated && <Badge className="border-0 bg-gold/15 text-gold hover:bg-gold/20 text-[9.5px] font-bold uppercase tracking-wider">AI</Badge>}
                                <div className="min-w-0">
                                  <p className="truncate text-[13px] font-semibold">{t.title}</p>
                                  <p className="truncate text-[10.5px] text-muted-foreground">{t.subject} · {t.semester} sem · {fmtDate(t.createdAt)}</p>
                                </div>
                              </div>
                            </TableCell>
                            <TableCell className="hidden max-w-[170px] truncate text-[12px] text-muted-foreground md:table-cell">{t.program}</TableCell>
                            <TableCell className="text-[12.5px] font-bold">{t.questions.length}</TableCell>
                            <TableCell className="hidden text-[12.5px] font-semibold sm:table-cell">{t.avgScore !== null ? `${t.avgScore}%` : "—"}</TableCell>
                            <TableCell><StatusChip status={t.status} /></TableCell>
                            <TableCell className="text-right">
                              <div className="flex justify-end gap-1">
                                <Button variant="ghost" size="sm" onClick={() => viewResults(t)} aria-label={`View results of ${t.title}`} className="h-8 rounded-lg px-2 text-[11.5px]">
                                  <Eye size={13} className="mr-1" aria-hidden /> Results
                                </Button>
                                {canManageTests && t.status === "Draft" && (
                                  <Button variant="outline" size="sm" onClick={() => setTestStatus(t, "Published")} className="h-8 rounded-lg px-2 text-[11.5px]">Publish</Button>
                                )}
                                {canManageTests && t.status === "Published" && (
                                  <Button variant="outline" size="sm" onClick={() => setTestStatus(t, "Closed")} className="h-8 rounded-lg px-2 text-[11.5px]">Close</Button>
                                )}
                                {canManageTests && (
                                  <Button variant="ghost" size="sm" onClick={() => removeTest(t)} aria-label={`Delete ${t.title}`} className="h-8 w-8 rounded-lg p-0 text-muted-foreground hover:text-destructive">
                                    <Trash2 size={13} aria-hidden />
                                  </Button>
                                )}
                              </div>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </ScrollArea>
                </div>
              )}
            </div>
          </div>
        </TabsContent>

        {/* ================= 2 · PINE HILLS ENTRY TEST ================= */}
        <TabsContent value="entrytest" className="space-y-4">
          {entry === null ? (
            <div className="h-64 animate-pulse rounded-2xl bg-muted" />
          ) : (
            <>
              {/* header row */}
              <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h3 className="font-serif text-[16.5px] font-bold">Pine Hills Entry Test — BNT 2026</h3>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/20 bg-primary/8 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-primary">
                    <span className="relative flex h-1.5 w-1.5">
                      {reduced ? null : <span aria-hidden className="absolute inline-flex h-full w-full animate-ping rounded-full bg-primary opacity-60" />}
                      <span aria-hidden className="relative inline-flex h-1.5 w-1.5 rounded-full bg-primary" />
                    </span>
                    Live · synced from Entry Test software
                  </span>
                </div>
                <div className="flex items-center gap-2.5">
                  <span className="hidden items-center gap-1.5 text-[11px] text-muted-foreground sm:inline-flex" title={sync?.lastSyncAt ? new Date(sync.lastSyncAt).toLocaleString("en-PK") : "Never synced"}>
                    <Clock3 size={12} aria-hidden />
                    {sync?.lastSyncAt ? `Last synced ${rel(sync.lastSyncAt)}` : "Never synced"}
                  </span>
                  {canSync && (
                    <Button onClick={syncNow} disabled={syncing} aria-label="Sync results from the Entry Test software"
                      className="h-8.5 rounded-xl bg-gradient-to-r from-[#0d5c46] to-[#0b3d2e] px-3.5 text-[12px] font-semibold text-white shadow-md hover:opacity-95">
                      {syncing ? <Loader2 size={13} className="mr-1.5 animate-spin" aria-hidden /> : <RefreshCw size={13} className="mr-1.5" aria-hidden />}
                      {syncing ? "Syncing…" : "Sync now"}
                    </Button>
                  )}
                </div>
              </div>

              {/* never-synced banner (seeded snapshot still shown) */}
              {sync && !sync.lastSyncAt && (
                <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-gold/30 bg-gold/8 px-4 py-3">
                  <RefreshCw size={15} className="shrink-0 text-gold" aria-hidden />
                  <p className="min-w-0 flex-1 text-[12.5px] text-foreground/80">
                    Live sync has not run yet — showing the seeded snapshot of real candidates.
                    {canSync && <> Press <strong>Sync now</strong> to pull the latest from the Entry Test software.</>}
                  </p>
                </div>
              )}
              {sync?.lastError && (
                <p className="rounded-xl border border-destructive/20 bg-destructive/5 px-3.5 py-2 text-[11.5px] text-destructive">
                  Last sync error: {sync.lastError}
                </p>
              )}

              {/* stats row */}
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <StatCard icon={Users} label="Candidates" value={String(totalE)} hint={`${distCount} with distinction`} tone="pine" />
                <StatCard icon={Trophy} label="Pass rate" value={`${passRate}%`} hint="50% and above" tone="pine" delay={0.04} />
                <StatCard icon={Medal} label="Highest score" value={`${highest}%`} tone="gold" delay={0.08} />
                <StatCard icon={Sigma} label="Average" value={`${avgE}%`} hint="Cohort mean" tone="slate" delay={0.12} />
              </div>

              {/* search + filter */}
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="relative min-w-[210px] flex-1">
                  <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" aria-hidden />
                  <Input value={eq} onChange={e => setEq(e.target.value)} placeholder="Search name, father, roll or reference…" aria-label="Search entry test candidates" className="rounded-xl pl-8.5" />
                </div>
                <Select value={efilter} onValueChange={setEfilter}>
                  <SelectTrigger className="w-[176px] rounded-xl" aria-label="Filter by result status"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All results</SelectItem>
                    <SelectItem value="distinction">Distinction · 70%+</SelectItem>
                    <SelectItem value="pass">Pass · 50–69%</SelectItem>
                    <SelectItem value="fail">Fail · below 50%</SelectItem>
                  </SelectContent>
                </Select>
                <p aria-live="polite" className="hidden text-[11px] text-muted-foreground sm:block">
                  {filteredEntry.length} of {totalE} candidates
                </p>
              </div>

              {totalE === 0 ? (
                <HubEmpty icon={Trophy} title="No entry test results yet" sub={canSync ? "Run a sync to pull the live leaderboard from the Entry Test software." : "Results will appear here once the office syncs the Entry Test software."} />
              ) : filteredEntry.length === 0 ? (
                <HubEmpty icon={Search} title="No candidates match" sub="Try a different name, roll number or reference, or reset the result filter." />
              ) : (
                <>
                  {/* desktop leaderboard */}
                  <div className="hidden overflow-hidden rounded-2xl border border-border/70 bg-card md:block">
                    <div className="max-h-[58vh] overflow-y-auto">
                      <Table>
                        <TableHeader className="sticky top-0 z-10 bg-card shadow-[0_1px_0_0_var(--border)]">
                          <TableRow>
                            <TableHead className="w-12">Rank</TableHead>
                            <TableHead>Candidate</TableHead>
                            <TableHead className="hidden sm:table-cell">Roll No</TableHead>
                            <TableHead className="hidden lg:table-cell">Reference</TableHead>
                            <TableHead className="min-w-[150px]">Percentage</TableHead>
                            <TableHead>Grade</TableHead>
                            <TableHead className="w-10"><span className="sr-only">Section breakdown</span></TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {filteredEntry.map((r, i) => {
                            const g = gradeOf(r.percentage);
                            const open = openRow === r.id;
                            return (
                              <TableRow key={r.id} className={open ? "bg-secondary/40" : "transition-colors hover:bg-secondary/30"}>
                                <TableCell><RankBadge rank={i + 1} /></TableCell>
                                <TableCell>
                                  <div className="min-w-0">
                                    <p className="truncate text-[13px] font-semibold">{r.fullName}</p>
                                    <p className="hidden truncate text-[10.5px] text-muted-foreground md:block">s/o {r.fatherName || "—"}</p>
                                  </div>
                                </TableCell>
                                <TableCell className="hidden font-mono text-[11px] text-muted-foreground sm:table-cell">{r.rollNumber || "—"}</TableCell>
                                <TableCell className="hidden lg:table-cell">
                                  <span className="rounded-md border border-border/70 bg-secondary px-1.5 py-0.5 font-mono text-[10px] font-semibold text-foreground/70" title={r.referenceNumber}>{r.referenceNumber}</span>
                                </TableCell>
                                <TableCell>
                                  <div className="flex items-center gap-2.5">
                                    <PctBar pct={r.percentage} tone={g.bar} reduced={reduced} delay={Math.min(i * 0.03, 0.45)} />
                                    <span className="w-9 shrink-0 text-right font-mono text-[12px] font-bold">{r.percentage}%</span>
                                  </div>
                                </TableCell>
                                <TableCell>
                                  <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[9.5px] font-black uppercase tracking-wider ${g.chip}`}>{g.label}</span>
                                </TableCell>
                                <TableCell className="text-right">
                                  {r.sections?.length ? (
                                    <Button variant="ghost" size="icon" onClick={() => setOpenRow(open ? null : r.id)}
                                      aria-expanded={open} aria-label={`Section breakdown for ${r.fullName}`}
                                      className="h-7 w-7 rounded-lg text-muted-foreground hover:text-foreground">
                                      <ChevronDown size={14} aria-hidden className={`transition-transform duration-200 ${open ? "rotate-180" : ""}`} />
                                    </Button>
                                  ) : (
                                    <span className="text-[11px] text-muted-foreground/40">—</span>
                                  )}
                                </TableCell>
                              </TableRow>
                            );
                          })}
                          {filteredEntry.map((r, i) => openRow === r.id && r.sections?.length ? (
                            <TableRow key={`${r.id}-open`}>
                              <TableCell colSpan={7} className="border-t-0 bg-secondary/30 px-4 py-4">
                                <motion.div initial={reduced ? false : { opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.22 }}>
                                  <p className="mb-3 text-[10.5px] font-bold uppercase tracking-[0.14em] text-muted-foreground">Section breakdown — {r.fullName}</p>
                                  <SectionBars sections={r.sections} />
                                  <p className="mt-3 text-[10.5px] text-muted-foreground">
                                    Attempted {r.attempted}/{r.totalMarks} marks · raw score {r.score} · synced {rel(r.syncedAt)}
                                  </p>
                                </motion.div>
                              </TableCell>
                            </TableRow>
                          ) : null)}
                        </TableBody>
                      </Table>
                    </div>
                  </div>

                  {/* mobile card stack */}
                  <div className="space-y-3 md:hidden">
                    {filteredEntry.map((r, i) => (
                      <CandidateCard key={r.id} r={r} rank={i + 1} open={openRow === r.id} reduced={reduced}
                        onToggle={() => setOpenRow(openRow === r.id ? null : r.id)} />
                    ))}
                  </div>
                </>
              )}
            </>
          )}
        </TabsContent>

        {/* ================= 3 · ADMISSION FLOW ================= */}
        <TabsContent value="flow" className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <StatCard icon={ClipboardCheck} label="Candidates" value={String(totalE)} hint="Entry test takers (BNT 2026)" tone="pine" />
            <StatCard icon={GraduationCap} label="Conversions" value={conversions === null ? "…" : String(conversions)} hint="Entry test → enrolled & paid" tone="gold" delay={0.05} />
            <StatCard icon={Wallet} label="Fees collected" value={flowData ? pkr(flowData.collected) : "…"} hint="All-time · Phin-ERP + CMS" tone="slate" delay={0.1} />
          </div>

          <div className="overflow-hidden rounded-2xl border border-border/70 bg-card">
            <div aria-hidden className="h-1 w-full bg-gradient-to-r from-[#0d5c46] via-[#1d7a5f] to-[#b8860b] opacity-70" />
            <div className="p-4 sm:p-5">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-[15px] font-bold">Admissions & results auto-flow</h3>
                  <p className="text-[11.5px] text-muted-foreground">Every new entry test result and Phin-ERP admission lands here automatically — no manual entry.</p>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/20 bg-primary/8 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-primary">
                  <span className="relative flex h-1.5 w-1.5">
                    {reduced ? null : <span aria-hidden className="absolute inline-flex h-full w-full animate-ping rounded-full bg-primary opacity-60" />}
                    <span aria-hidden className="relative inline-flex h-1.5 w-1.5 rounded-full bg-primary" />
                  </span>
                  Auto
                </span>
              </div>

              {flowEvents.length === 0 ? (
                <EmptyState icon={Activity} title="No activity yet" sub="Entry test sittings, ERP enrolments and fee payments will stream into this timeline automatically." />
              ) : (
                <ol className="relative max-h-[56vh] space-y-1 overflow-y-auto pr-1" aria-label="Admission and results activity feed">
                  <span aria-hidden className="absolute bottom-4 left-[19px] top-4 w-px bg-gradient-to-b from-primary/25 via-border to-transparent" />
                  {flowEvents.map((e, i) => {
                    const meta = FLOW_META[e.kind];
                    const Icon = meta.icon;
                    return (
                      <motion.li key={e.id}
                        initial={reduced ? false : { opacity: 0, x: -8 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: Math.min(i * 0.03, 0.5), duration: 0.3 }}
                        className="relative flex gap-3 rounded-xl px-2 py-2.5 transition-colors hover:bg-secondary/50">
                        <span className={`z-10 flex h-10 w-10 shrink-0 items-center justify-center rounded-full border bg-card shadow-sm ${meta.chip}`}>
                          <Icon size={16} aria-hidden />
                        </span>
                        <div className="min-w-0 flex-1 pt-0.5">
                          <p className="truncate text-[13px] font-semibold">{e.title}</p>
                          <p className="mt-0.5 text-[12px] leading-snug text-muted-foreground">{e.desc}</p>
                        </div>
                        <div className="shrink-0 pt-0.5 text-right">
                          <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[9px] font-black uppercase tracking-wider ${meta.chip}`}>{meta.label}</span>
                          <time className="mt-1 block font-mono text-[10px] text-muted-foreground">{rel(e.at)}</time>
                        </div>
                      </motion.li>
                    );
                  })}
                </ol>
              )}
            </div>
          </div>
        </TabsContent>
      </Tabs>

      {/* results dialog (AI Test Studio) */}
      <Dialog open={!!viewTest} onOpenChange={o => !o && setViewTest(null)}>
        <DialogContent className="max-w-2xl rounded-2xl">
          <DialogHeader>
            <DialogTitle className="font-serif text-[18px]">Results — {viewTest?.title}</DialogTitle>
            <DialogDescription>{viewTest?.submissions || 0} submissions · avg {viewTest?.avgScore !== null && viewTest?.avgScore !== undefined ? `${viewTest.avgScore}%` : "—"}</DialogDescription>
          </DialogHeader>
          <ScrollArea className="max-h-[54vh] rounded-xl border border-border/60">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>#</TableHead>
                  <TableHead>Student</TableHead>
                  <TableHead>Roll No</TableHead>
                  <TableHead className="text-right">Score</TableHead>
                  <TableHead className="text-right">Grade</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {results.map((r, i) => {
                  const pct = Math.round((r.score / r.total) * 100);
                  const grade = pct >= 80 ? "A" : pct >= 70 ? "B" : pct >= 60 ? "C" : pct >= 50 ? "D" : "F";
                  return (
                    <TableRow key={r.id}>
                      <TableCell className="text-[12px] text-muted-foreground">{i + 1}</TableCell>
                      <TableCell className="text-[13px] font-medium">{r.studentName}</TableCell>
                      <TableCell className="font-mono text-[11px] text-primary">{r.rollNo}</TableCell>
                      <TableCell className="text-right text-[13px] font-bold">{r.score}/{r.total}</TableCell>
                      <TableCell className="text-right">
                        <span className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-bold ${pct >= 50 ? "bg-primary/10 text-primary" : "bg-destructive/10 text-destructive"}`}>{grade}</span>
                      </TableCell>
                    </TableRow>
                  );
                })}
                {!results.length && (
                  <TableRow><TableCell colSpan={5} className="py-8 text-center text-[13px] text-muted-foreground">No submissions yet</TableCell></TableRow>
                )}
              </TableBody>
            </Table>
          </ScrollArea>
        </DialogContent>
      </Dialog>
    </PageFade>
  );
}
