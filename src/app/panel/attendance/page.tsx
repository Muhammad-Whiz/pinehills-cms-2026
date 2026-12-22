"use client";

// ============================================================
// PINE HILLS CMS 2026 — ATTENDANCE COMMAND CENTER
//  • Daily Roll — one-tap status chips, optimistic marking with
//    debounced bulk save (no waiting on the network)
//  • Monthly — per-student attendance % ordered by absence risk
//  • Devices & Biometrics — the institute's real ZKTeco hardware
//    (Main Gate zkBiometric + Nursing Lab zkSpeedFace), push-protocol
//    integration guide and live biometric punch feed
// ============================================================
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import { toast } from "sonner";
import { RadialBarChart, RadialBar, PolarAngleAxis } from "recharts";
import {
  BarChart3, CalendarCheck, CalendarDays, CalendarOff, CheckCheck, ChevronLeft,
  ChevronRight, Clock3, Fingerprint, Loader2, MapPin, Network, Pencil, Plus,
  RefreshCw, Save, ScanFace, Search, Trash2, UserX, Users, Zap,
} from "lucide-react";
import { ModuleHeader, PageFade, EmptyState, StatCard, StatusChip } from "@/components/shell/kit";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";
import { PROGRAMS } from "@/lib/types";
import type { AttendanceRecord, Role, Student, ZkDevice } from "@/lib/types";

// ---------------------------------------------------------- types & constants
type Status = AttendanceRecord["status"];
type Mark = { status: Status; method?: "Manual" | "ZKTeco"; deviceId?: string };
type MonthSummaryRow = {
  studentId: string; present: number; absent: number; leave: number;
  late: number; marked: number; pct: number | null;
};
type DeviceKind = ZkDevice["kind"];

const MARK_ROLES: Role[] = ["SUPREME_MD", "PRINCIPAL", "TEACHER", "HR", "ADMISSION"];
const STATUSES: Status[] = ["PRESENT", "ABSENT", "LEAVE", "LATE"];
const STATUS_LABEL: Record<Status, string> = { PRESENT: "Present", ABSENT: "Absent", LEAVE: "Leave", LATE: "Late" };
const KINDS: DeviceKind[] = ["Fingerprint", "Face", "Fingerprint + Face"];

/** One-tap chips — idle (outline) vs active (solid) per status color code:
    present=pine · absent=destructive · leave=gold · late=orange */
const CHIP_ON: Record<Status, string> = {
  PRESENT: "border-primary bg-primary text-primary-foreground shadow-sm",
  ABSENT: "border-destructive bg-destructive text-white shadow-sm",
  LEAVE: "border-gold bg-gold text-white shadow-sm",
  LATE: "border-orange-600 bg-orange-600 text-white shadow-sm",
};
const CARD_TINT: Record<Status, string> = {
  PRESENT: "border-primary/25 bg-primary/[0.035]",
  ABSENT: "border-destructive/25 bg-destructive/[0.035]",
  LEAVE: "border-gold/30 bg-gold/[0.045]",
  LATE: "border-orange-600/25 bg-orange-600/[0.04]",
};
const AVATAR_TONES = [
  "bg-primary/10 text-primary", "bg-gold/12 text-gold",
  "bg-[#3d7ea6]/10 text-[#3d7ea6]", "bg-secondary text-foreground/75",
];

// ---------------------------------------------------------------- helpers
function localToday(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function shiftDate(d: string, days: number): string {
  const dt = new Date(`${d}T12:00:00`);
  dt.setDate(dt.getDate() + days);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
}
function initials(name: string): string {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w.charAt(0).toUpperCase()).join("") || "?";
}
function avatarTone(seed: string): string {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return AVATAR_TONES[h % AVATAR_TONES.length];
}
function relTime(iso?: string): string {
  if (!iso) return "never";
  const diff = Date.now() - new Date(iso).getTime();
  if (diff < 45_000) return "just now";
  if (diff < 3_600_000) return `${Math.max(1, Math.round(diff / 60_000))}m ago`;
  if (diff < 86_400_000) return `${Math.round(diff / 3_600_000)}h ago`;
  return `${Math.round(diff / 86_400_000)}d ago`;
}
function ringColor(pct: number): string {
  return pct >= 85 ? "#0d5c46" : pct >= 60 ? "#b08a2e" : "#b3382c";
}
function shortProgram(p: string): string {
  return p.replace(/\(.*\)/, "").trim();
}

// ------------------------------------------------------------------ pieces
/** Attendance gauge ring (recharts RadialBar, animation off for speed) */
function Ring({ pct, size = 60 }: { pct: number; size?: number }) {
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }} role="img" aria-label={`${pct}% present`}>
      <RadialBarChart
        width={size} height={size} cx="50%" cy="50%"
        innerRadius="74%" outerRadius="100%" barSize={5}
        data={[{ name: "pct", value: pct, fill: ringColor(pct) }]}
        startAngle={90} endAngle={-270}
      >
        <PolarAngleAxis type="number" domain={[0, 100]} tick={false} axisLine={false} />
        <RadialBar background={{ fill: "var(--muted)" }} dataKey="value" cornerRadius={999} isAnimationActive={false} />
      </RadialBarChart>
      <span className="absolute inset-0 flex items-center justify-center font-serif text-[12px] font-bold text-foreground">
        {pct}<span className="text-[8.5px] text-muted-foreground">%</span>
      </span>
    </div>
  );
}

/** The four one-tap status chips on every student card */
function StatusTaps({ name, mark, onMark, disabled }: {
  name: string; mark?: Mark; onMark: (s: Status) => void; disabled?: boolean;
}) {
  return (
    <div className="grid grid-cols-4 gap-1.5" role="group" aria-label={`Attendance status for ${name}`}>
      {STATUSES.map(st => {
        const on = mark?.status === st;
        return (
          <button
            key={st} type="button" disabled={disabled} aria-pressed={on}
            aria-label={`Mark ${name} ${STATUS_LABEL[st].toLowerCase()}${on ? " (tap again to unmark)" : ""}`}
            onClick={() => onMark(st)}
            className={cn(
              "h-7 rounded-lg border text-[10px] font-bold uppercase tracking-wide transition-all duration-100 active:scale-90 disabled:pointer-events-none disabled:opacity-40",
              on ? CHIP_ON[st] : "border-border/80 bg-card text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            {STATUS_LABEL[st]}
          </button>
        );
      })}
    </div>
  );
}

function Dot({ status }: { status: ZkDevice["status"] }) {
  const color = status === "Online" ? "bg-primary" : status === "Pending" ? "bg-gold" : "bg-muted-foreground/50";
  return (
    <span className="relative flex h-1.5 w-1.5" aria-hidden>
      {status === "Online" && (
        <span className="absolute inline-flex h-full w-full rounded-full bg-primary opacity-60 motion-safe:animate-ping" />
      )}
      <span className={cn("relative inline-flex h-1.5 w-1.5 rounded-full", color)} />
    </span>
  );
}

// -------------------------------------------------------------------- page
export default function AttendancePage() {
  // ---- data ---------------------------------------------------------------
  const [tab, setTab] = useState("roll");
  const [date, setDate] = useState(() => localToday());
  const [students, setStudents] = useState<Student[] | null>(null);
  const [marks, setMarks] = useState<Record<string, Mark>>({});
  const [loading, setLoading] = useState(true);
  const [role, setRole] = useState<Role | null>(null);

  // ---- filters ------------------------------------------------------------
  const [program, setProgram] = useState("ALL");
  const [q, setQ] = useState("");

  // ---- optimistic save engine ----------------------------------------------
  const dirtyRef = useRef<Map<string, Mark | null>>(new Map());
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dateRef = useRef(date);
  const [pending, setPending] = useState(0);

  const today = useMemo(() => localToday(), []);

  const flush = useCallback(() => {
    if (timerRef.current) { clearTimeout(timerRef.current); timerRef.current = null; }
    if (dirtyRef.current.size === 0) return;
    const d = dateRef.current;
    const entries = [...dirtyRef.current.entries()].map(([studentId, m]) => ({
      studentId, status: m?.status ?? null, method: m?.method ?? "Manual", deviceId: m?.deviceId,
    }));
    dirtyRef.current.clear();
    setPending(0);
    void fetch("/api/attendance", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ date: d, entries }),
    }).then(async res => {
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Save failed");
      toast.success("Saved ✓", { id: "att-save", duration: 1800 });
    }).catch(err => {
      // restore for retry on the next tap — never lose a mark silently
      for (const e of entries) dirtyRef.current.set(e.studentId, e.status ? { status: e.status as Status, method: e.method, deviceId: e.deviceId } : null);
      setPending(dirtyRef.current.size);
      toast.error(err instanceof Error ? err.message : "Save failed — will retry");
    });
  }, []);

  const schedule = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(flush, 700);
  }, [flush]);

  // one-shot fetch: students + today's records in a single call
  useEffect(() => {
    let alive = true;
    setLoading(true);
    fetch(`/api/attendance?date=${date}`)
      .then(r => r.json())
      .then((d: { students?: Student[]; records?: AttendanceRecord[] }) => {
        if (!alive) return;
        setStudents(d.students ?? []);
        const m: Record<string, Mark> = {};
        for (const r of d.records ?? []) m[r.studentId] = { status: r.status, method: r.method, deviceId: r.deviceId };
        setMarks(m);
      })
      .catch(() => { if (alive) { setStudents([]); setMarks({}); toast.error("Could not load the roll"); } })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [date]);

  // role → marking permission (students/parents see read-only roll)
  useEffect(() => {
    fetch("/api/auth/me").then(r => r.json()).then(d => setRole(d.user?.role ?? null)).catch(() => setRole(null));
  }, []);
  const canMark = !!role && MARK_ROLES.includes(role);

  // persist pending marks when leaving the page
  useEffect(() => () => {
    if (dirtyRef.current.size === 0) return;
    const d = dateRef.current;
    const entries = [...dirtyRef.current.entries()].map(([studentId, m]) => ({
      studentId, status: m?.status ?? null, method: m?.method ?? "Manual", deviceId: m?.deviceId,
    }));
    dirtyRef.current.clear();
    void fetch("/api/attendance", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ date: d, entries }),
    });
  }, []);

  // ---- marking --------------------------------------------------------------
  function mark(s: Student, status: Status) {
    const cur = marks[s.id];
    const nextStatus: Status | null = cur?.status === status ? null : status; // tap again = unmark
    const next = { ...marks };
    if (nextStatus) next[s.id] = { status: nextStatus, method: "Manual" };
    else delete next[s.id];
    setMarks(next);
    dirtyRef.current.set(s.id, nextStatus ? { status: nextStatus, method: "Manual" } : null);
    setPending(dirtyRef.current.size);
    schedule();
  }

  function markAllPresent() {
    if (!students) return;
    const next = { ...marks };
    for (const s of students) {
      next[s.id] = { status: "PRESENT", method: "Manual" };
      dirtyRef.current.set(s.id, { status: "PRESENT", method: "Manual" });
    }
    setMarks(next);
    setPending(dirtyRef.current.size);
    flush();
  }

  function goto(d: string) {
    if (!d || d === dateRef.current) return;
    flush(); // persist the outgoing day before switching
    dateRef.current = d;
    setDate(d);
  }

  // ---- derived (stats, filters, rings) ---------------------------------------
  const visible = useMemo(() => {
    if (!students) return [];
    const ql = q.trim().toLowerCase();
    return students.filter(s =>
      (program === "ALL" || s.program === program) &&
      (!ql || `${s.name} ${s.rollNo} ${s.fatherName}`.toLowerCase().includes(ql)));
  }, [students, program, q]);

  const stats = useMemo(() => {
    const list = students ?? [];
    let present = 0, absent = 0, leave = 0, late = 0;
    for (const s of list) {
      const m = marks[s.id];
      if (!m) continue;
      if (m.status === "PRESENT") present++;
      else if (m.status === "ABSENT") absent++;
      else if (m.status === "LEAVE") leave++;
      else late++;
    }
    const marked = present + absent + leave + late;
    const pct = marked ? Math.round(((present + late) / marked) * 100) : 0;
    return { total: list.length, present, absent, leave, late, marked, unmarked: list.length - marked, pct };
  }, [students, marks]);

  const rings = useMemo(() => {
    const map = new Map<string, { total: number; marked: number; ok: number }>();
    for (const s of students ?? []) {
      const e = map.get(s.program) ?? { total: 0, marked: 0, ok: 0 };
      e.total++;
      const m = marks[s.id];
      if (m) { e.marked++; if (m.status === "PRESENT" || m.status === "LATE") e.ok++; }
      map.set(s.program, e);
    }
    return [...map.entries()]
      .map(([p, e]) => ({ program: p, ...e, pct: e.marked ? Math.round((e.ok / e.marked) * 100) : 0 }))
      .sort((a, b) => b.pct - a.pct);
  }, [students, marks]);

  const studentById = useMemo(() => new Map((students ?? []).map(s => [s.id, s])), [students]);

  // ---- monthly ---------------------------------------------------------------
  const [month, setMonth] = useState(() => localToday().slice(0, 7));
  const [monthRows, setMonthRows] = useState<MonthSummaryRow[] | null>(null);
  useEffect(() => {
    if (tab !== "monthly") return;
    let alive = true;
    setMonthRows(null);
    fetch(`/api/attendance?month=${month}`)
      .then(r => r.json())
      .then((d: { summary?: MonthSummaryRow[] }) => { if (alive) setMonthRows(d.summary ?? []); })
      .catch(() => { if (alive) setMonthRows([]); });
    return () => { alive = false; };
  }, [tab, month]);

  const monthSorted = useMemo(() => {
    if (!monthRows) return [];
    return [...monthRows].sort((a, b) => {
      if (a.pct === null && b.pct === null) return b.absent - a.absent;
      if (a.pct === null) return 1;
      if (b.pct === null) return -1;
      return a.pct !== b.pct ? a.pct - b.pct : b.absent - a.absent; // absence risk first
    });
  }, [monthRows]);

  const monthStats = useMemo(() => {
    const rows = monthSorted.filter(r => r.pct !== null);
    const avg = rows.length ? Math.round(rows.reduce((a, r) => a + (r.pct ?? 0), 0) / rows.length) : 0;
    return {
      avg,
      atRisk: rows.filter(r => (r.pct ?? 100) < 75).length,
      perfect: rows.filter(r => (r.pct ?? 0) === 100).length,
      any: monthRows?.some(r => r.marked > 0) ?? false,
    };
  }, [monthRows, monthSorted]);

  // ---- devices ----------------------------------------------------------------
  const [devices, setDevices] = useState<ZkDevice[] | null>(null);
  const [testingId, setTestingId] = useState<string | null>(null);
  const [deviceOpen, setDeviceOpen] = useState(false);
  const [editing, setEditing] = useState<ZkDevice | null>(null);
  const [form, setForm] = useState({ name: "", serial: "", ip: "", location: "", kind: "Fingerprint" as DeviceKind });
  const [deviceSaving, setDeviceSaving] = useState(false);
  const [removing, setRemoving] = useState<ZkDevice | null>(null);
  const [confirmAllOpen, setConfirmAllOpen] = useState(false);
  const devicesLoaded = useRef(false);

  // biometric punches for today (method ZKTeco)
  const [punches, setPunches] = useState<AttendanceRecord[] | null>(null);
  const punchesLoaded = useRef(false);

  useEffect(() => {
    if (tab !== "devices") return;
    if (!devicesLoaded.current) {
      devicesLoaded.current = true;
      fetch("/api/zk")
        .then(r => r.json())
        .then((d: { devices?: ZkDevice[] }) => setDevices(d.devices ?? []))
        .catch(() => { devicesLoaded.current = false; setDevices([]); });
    }
    if (!punchesLoaded.current) {
      punchesLoaded.current = true;
      fetch(`/api/attendance?date=${localToday()}`)
        .then(r => r.json())
        .then((d: { records?: AttendanceRecord[] }) => setPunches((d.records ?? []).filter(r => r.method === "ZKTeco")))
        .catch(() => { punchesLoaded.current = false; setPunches([]); });
    }
  }, [tab]);

  /** Simulated handshake — in production the campus ZK push-protocol daemon
      (ADMS, port 4370) owns the live device handshake and calls
      PATCH /api/zk/[id] with the real outcome. */
  async function testConnection(dev: ZkDevice) {
    setTestingId(dev.id);
    const now = new Date().toISOString();
    setDevices(prev => prev?.map(d => d.id === dev.id ? { ...d, status: "Online", lastSync: now } : d) ?? prev);
    try {
      const res = await fetch(`/api/zk/${dev.id}`, {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "Online", lastSync: now }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Handshake failed");
      toast.success(`Handshake OK — ${dev.name} is online`, { description: `Serial ${dev.serial} · ${dev.ip}` });
    } catch (e) {
      setDevices(prev => prev?.map(d => d.id === dev.id ? { ...d, status: "Offline" } : d) ?? prev);
      toast.error(e instanceof Error ? e.message : "Connection test failed");
    }
    setTestingId(null);
  }

  function openAdd() {
    setEditing(null);
    setForm({ name: "", serial: "", ip: "", location: "", kind: "Fingerprint" });
    setDeviceOpen(true);
  }
  function openEdit(dev: ZkDevice) {
    setEditing(dev);
    setForm({ name: dev.name, serial: dev.serial, ip: dev.ip, location: dev.location, kind: dev.kind });
    setDeviceOpen(true);
  }
  async function saveDevice() {
    if (!form.name.trim() || !form.serial.trim() || !form.ip.trim() || !form.location.trim()) {
      toast.error("Name, serial, IP and location are required");
      return;
    }
    setDeviceSaving(true);
    try {
      const res = await fetch(editing ? `/api/zk/${editing.id}` : "/api/zk", {
        method: editing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not save the device");
      setDevices(prev => {
        const list = prev ?? [];
        return editing ? list.map(x => x.id === editing.id ? data.device as ZkDevice : x) : [...list, data.device as ZkDevice];
      });
      toast.success(editing ? `${data.device.name} updated` : `${data.device.name} registered — pending first handshake`);
      setDeviceOpen(false);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save the device");
    }
    setDeviceSaving(false);
  }
  async function removeDevice(dev: ZkDevice) {
    setDevices(prev => prev?.filter(d => d.id !== dev.id) ?? prev);
    setRemoving(null);
    try {
      const res = await fetch(`/api/zk/${dev.id}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not remove the device");
      toast.success(`${dev.name} removed from the registry`);
    } catch (e) {
      setDevices(prev => prev ? [...prev, dev] : prev);
      toast.error(e instanceof Error ? e.message : "Could not remove the device");
    }
  }

  // ------------------------------------------------------------------ render
  return (
    <PageFade>
      <ModuleHeader
        title="Attendance Command Center"
        sub="One-tap roll call with live ZKTeco biometric sync — Main Gate & Nursing Lab terminals."
      >
        {/* date navigation */}
        <div className="flex items-center gap-1.5">
          <Button variant="outline" size="icon" className="h-9 w-9 rounded-xl bg-card" onClick={() => goto(shiftDate(date, -1))} aria-label="Previous day">
            <ChevronLeft size={15} aria-hidden />
          </Button>
          <Input type="date" value={date} max={today} onChange={e => goto(e.target.value)} aria-label="Attendance date" className="h-9 w-[142px] rounded-xl bg-card" />
          <Button variant="outline" size="icon" className="h-9 w-9 rounded-xl bg-card" onClick={() => goto(shiftDate(date, 1))} disabled={date >= today} aria-label="Next day">
            <ChevronRight size={15} aria-hidden />
          </Button>
          {date !== today && (
            <Button variant="secondary" size="sm" className="h-9 rounded-xl" onClick={() => goto(today)} aria-label="Jump to today">
              <CalendarDays size={13} aria-hidden /> Today
            </Button>
          )}
        </div>
        {canMark && (
          <Button onClick={() => setConfirmAllOpen(true)} className="h-9 rounded-xl bg-primary text-primary-foreground hover:bg-primary/90" aria-label="Mark all students present">
            <Zap size={14} aria-hidden /> Mark all present
          </Button>
        )}
      </ModuleHeader>

      <Tabs value={tab} onValueChange={setTab} className="gap-0">
        <TabsList className="h-10 w-fit rounded-xl border border-border/70 bg-card p-1 shadow-sm">
          <TabsTrigger value="roll" className="gap-1.5 rounded-lg px-3.5 text-[12.5px] font-semibold" aria-label="Daily roll tab">
            <CalendarCheck size={13.5} aria-hidden /> Daily Roll
          </TabsTrigger>
          <TabsTrigger value="monthly" className="gap-1.5 rounded-lg px-3.5 text-[12.5px] font-semibold" aria-label="Monthly summary tab">
            <BarChart3 size={13.5} aria-hidden /> Monthly
          </TabsTrigger>
          <TabsTrigger value="devices" className="gap-1.5 rounded-lg px-3.5 text-[12.5px] font-semibold" aria-label="Devices and biometrics tab">
            <Fingerprint size={13.5} aria-hidden /> Devices & Biometrics
          </TabsTrigger>
        </TabsList>

        {/* ============================== DAILY ROLL ============================== */}
        <TabsContent value="roll" className="mt-4 outline-none">
          {/* toolbar */}
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <Select value={program} onValueChange={setProgram}>
              <SelectTrigger className="h-10 w-[228px] rounded-xl bg-card" aria-label="Filter by program">
                <SelectValue placeholder="All programs" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All programs</SelectItem>
                {PROGRAMS.map(p => <SelectItem key={p} value={p}>{p}</SelectItem>)}
              </SelectContent>
            </Select>
            <div className="relative min-w-[190px] flex-1 sm:max-w-xs">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" aria-hidden />
              <Input value={q} onChange={e => setQ(e.target.value)} placeholder="Search name or roll no…" aria-label="Search students" className="h-10 rounded-xl bg-card pl-9" />
            </div>
            <span
              aria-live="polite"
              className={cn(
                "ml-auto inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-bold transition-opacity",
                pending > 0 ? "border-gold/30 bg-gold/10 text-gold opacity-100" : "border-border bg-card text-muted-foreground opacity-0",
              )}
            >
              {pending > 0 && <Save size={11} aria-hidden />} {pending > 0 ? `Saving ${pending}…` : "Saved ✓"}
            </span>
          </div>

          {/* stats */}
          <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
            <StatCard icon={Users} label="Marked" value={`${stats.marked}/${stats.total}`} hint={`${stats.unmarked} left to mark`} tone="pine" />
            <StatCard icon={CheckCheck} label="Present %" value={`${stats.pct}%`} hint="incl. late arrivals" tone={stats.pct >= 85 ? "pine" : stats.pct >= 60 ? "gold" : "rose"} delay={0.03} />
            <StatCard icon={CheckCheck} label="Present" value={String(stats.present)} tone="pine" delay={0.05} />
            <StatCard icon={Clock3} label="Late" value={String(stats.late)} tone="gold" delay={0.07} />
            <StatCard icon={UserX} label="Absent" value={String(stats.absent)} tone="rose" delay={0.09} />
            <StatCard icon={CalendarOff} label="Leave" value={String(stats.leave)} tone="slate" delay={0.11} />
          </div>

          {/* program rings */}
          {!loading && rings.length > 0 && (
            <div className="mb-4 flex gap-2 overflow-x-auto rounded-2xl border border-border/70 bg-card p-3.5">
              {rings.map(r => (
                <div key={r.program} className="flex min-w-[190px] flex-1 items-center gap-3 rounded-xl px-2 py-0.5">
                  <Ring pct={r.pct} />
                  <div className="min-w-0">
                    <p className="truncate text-[11.5px] font-semibold text-foreground">{shortProgram(r.program)}</p>
                    <p className="text-[10px] text-muted-foreground">{r.marked}/{r.total} marked · {r.ok} in class</p>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* empty-state hero: nothing marked yet */}
          {canMark && !loading && stats.total > 0 && stats.marked === 0 && (
            <motion.div
              initial={{ opacity: 0, scale: 0.985 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.3 }}
              className="relative mb-4 overflow-hidden rounded-2xl border border-primary/20 bg-gradient-to-br from-primary/[0.06] via-card to-gold/[0.07] p-6 text-center"
            >
              <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-lg shadow-primary/25">
                <Zap size={20} aria-hidden />
              </span>
              <h3 className="mt-3 font-serif text-[17px] font-bold tracking-tight text-foreground">No attendance yet — take today&apos;s roll</h3>
              <p className="mx-auto mt-1 max-w-md text-[12.5px] leading-relaxed text-muted-foreground">
                Tap Present / Absent / Leave / Late on any card below — everything saves automatically. Or start with everyone present and fix the exceptions.
              </p>
              <Button onClick={() => setConfirmAllOpen(true)} className="mt-4 h-11 rounded-xl bg-primary px-6 text-[13px] font-semibold shadow-md hover:bg-primary/90" aria-label="Start roll by marking all present">
                <Zap size={15} aria-hidden /> Start roll — mark all present
              </Button>
            </motion.div>
          )}

          {/* roll grid */}
          {loading || students === null ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4" aria-label="Loading roll">
              {Array.from({ length: 8 }).map((_, i) => <div key={i} className="h-[104px] animate-pulse rounded-2xl bg-muted" />)}
            </div>
          ) : students.length === 0 ? (
            <EmptyState
              icon={Users}
              title="No students on the roll yet"
              sub="Enrolled students appear here automatically for one-tap attendance. Add students from the Students module first."
            />
          ) : visible.length === 0 ? (
            <EmptyState icon={Search} title="No students match your filters" sub="Try another program or clear the search box." />
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
              {visible.map((s, i) => {
                const m = marks[s.id];
                return (
                  <motion.div
                    key={s.id}
                    initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.22, delay: Math.min(i * 0.012, 0.25) }}
                    className={cn("rounded-2xl border bg-card p-3.5 transition-colors duration-150", m ? CARD_TINT[m.status] : "border-border/70")}
                  >
                    <div className="mb-3 flex items-center gap-2.5">
                      <span aria-hidden className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[11.5px] font-bold", avatarTone(s.rollNo))}>
                        {initials(s.name)}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[13px] font-semibold leading-tight text-foreground">{s.name}</p>
                        <p className="truncate font-mono text-[10.5px] font-semibold text-primary">
                          {s.rollNo}
                          <span className="font-sans font-normal text-muted-foreground"> · {shortProgram(s.program)} · {s.semester}</span>
                        </p>
                      </div>
                      {m?.method === "ZKTeco" && (
                        <span title="Recorded by ZKTeco biometric device" className="flex shrink-0 items-center gap-1 rounded-full bg-primary/10 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-primary">
                          <Fingerprint size={10} aria-hidden /> Bio
                        </span>
                      )}
                    </div>
                    <StatusTaps name={s.name} mark={m} onMark={st => mark(s, st)} disabled={!canMark} />
                  </motion.div>
                );
              })}
            </div>
          )}

          <p className="mt-3.5 flex items-center gap-1.5 text-[11.5px] text-muted-foreground">
            <Save size={11} aria-hidden /> Tap a status to mark — tap it again to unmark. Marks save automatically (no save button needed); guardians of absentees get a WhatsApp alert.
          </p>
        </TabsContent>

        {/* ================================ MONTHLY ================================ */}
        <TabsContent value="monthly" className="mt-4 outline-none">
          <div className="mb-4 flex flex-wrap items-center gap-2.5">
            <Input type="month" value={month} onChange={e => e.target.value && setMonth(e.target.value)} aria-label="Summary month" className="h-10 w-[168px] rounded-xl bg-card" />
            <p className="text-[11.5px] text-muted-foreground">Ordered by absence risk — students who need attention surface first.</p>
          </div>

          <div className="mb-4 grid gap-3 sm:grid-cols-3">
            <StatCard icon={CheckCheck} label="Class average" value={`${monthStats.avg}%`} hint={`present + late · ${month}`} tone={monthStats.avg >= 85 ? "pine" : monthStats.avg >= 60 ? "gold" : "rose"} />
            <StatCard icon={UserX} label="At risk (<75%)" value={String(monthStats.atRisk)} tone="rose" delay={0.04} />
            <StatCard icon={CalendarCheck} label="Perfect months" value={String(monthStats.perfect)} tone="pine" delay={0.08} />
          </div>

          {monthRows === null ? (
            <div className="h-64 animate-pulse rounded-2xl bg-muted" aria-label="Loading summary" />
          ) : !monthStats.any ? (
            <EmptyState
              icon={BarChart3}
              title={`No attendance recorded in ${month} yet`}
              sub="Take the daily roll (or let the ZKTeco devices punch in) and the month builds itself here."
            />
          ) : (
            <div className="overflow-hidden rounded-2xl border border-border/70 bg-card">
              <ScrollArea className="h-[54vh]">
                <Table>
                  <TableHeader className="sticky top-0 z-10 bg-card shadow-[0_1px_0_0_var(--border)]">
                    <TableRow>
                      <TableHead>Student</TableHead>
                      <TableHead className="hidden md:table-cell">Program</TableHead>
                      <TableHead className="text-center">P</TableHead>
                      <TableHead className="text-center">A</TableHead>
                      <TableHead className="text-center">L</TableHead>
                      <TableHead className="text-center">Late</TableHead>
                      <TableHead>Attendance</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {monthSorted.map(r => {
                      const st = studentById.get(r.studentId);
                      if (!st) return null;
                      const pct = r.pct;
                      return (
                        <TableRow key={r.studentId}>
                          <TableCell>
                            <div className="flex items-center gap-2.5">
                              <span aria-hidden className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[10.5px] font-bold", avatarTone(st.rollNo))}>
                                {initials(st.name)}
                              </span>
                              <div className="min-w-0">
                                <p className="truncate text-[12.5px] font-semibold">{st.name}</p>
                                <p className="font-mono text-[10px] text-primary">{st.rollNo}</p>
                              </div>
                            </div>
                          </TableCell>
                          <TableCell className="hidden text-[11.5px] text-muted-foreground md:table-cell">{shortProgram(st.program)}</TableCell>
                          <TableCell className="text-center font-mono text-[12px] font-bold text-primary">{r.present}</TableCell>
                          <TableCell className="text-center font-mono text-[12px] font-bold text-destructive">{r.absent}</TableCell>
                          <TableCell className="text-center font-mono text-[12px] font-bold text-gold">{r.leave}</TableCell>
                          <TableCell className="text-center font-mono text-[12px] font-bold text-orange-600">{r.late}</TableCell>
                          <TableCell>
                            <div className="flex items-center gap-2">
                              <div className="h-1.5 w-16 overflow-hidden rounded-full bg-muted sm:w-24" aria-hidden>
                                <div className="h-full rounded-full transition-all" style={{ width: `${pct ?? 0}%`, background: ringColor(pct ?? 0) }} />
                              </div>
                              <span className="w-9 text-right font-mono text-[11.5px] font-bold">{pct === null ? "—" : `${pct}%`}</span>
                              {pct === null ? (
                                <span className="hidden rounded-full border border-border bg-muted px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-muted-foreground lg:inline">no data</span>
                              ) : pct < 75 ? (
                                <span className="hidden rounded-full border border-destructive/25 bg-destructive/10 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-destructive lg:inline">at risk</span>
                              ) : pct < 85 ? (
                                <span className="hidden rounded-full border border-gold/30 bg-gold/10 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-gold lg:inline">watch</span>
                              ) : (
                                <span className="hidden rounded-full border border-primary/25 bg-primary/10 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-primary lg:inline">good</span>
                              )}
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </ScrollArea>
            </div>
          )}
        </TabsContent>

        {/* ============================ DEVICES & BIOMETRICS ============================ */}
        <TabsContent value="devices" className="mt-4 outline-none">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-serif text-[15.5px] font-bold text-foreground">ZKTeco device registry</h3>
              <p className="text-[11.5px] text-muted-foreground">
                The institute&apos;s installed biometric terminals — fingerprint & face recognition at the gates and labs.
              </p>
            </div>
            <Button onClick={openAdd} className="h-9 rounded-xl bg-primary text-primary-foreground hover:bg-primary/90" aria-label="Add a ZKTeco device">
              <Plus size={14} aria-hidden /> Add device
            </Button>
          </div>

          {devices === null ? (
            <div className="mb-4 grid gap-3 sm:grid-cols-2">
              <div className="h-56 animate-pulse rounded-2xl bg-muted" />
              <div className="h-56 animate-pulse rounded-2xl bg-muted" />
            </div>
          ) : devices.length === 0 ? (
            <div className="mb-4">
              <EmptyState icon={ScanFace} title="No devices registered" sub="Add your ZKTeco terminal to start receiving biometric punches." />
            </div>
          ) : (
            <div className="mb-4 grid gap-3 sm:grid-cols-2">
              {devices.map((d, i) => (
                <motion.div
                  key={d.id}
                  initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25, delay: i * 0.05 }}
                  className="rounded-2xl border border-border/70 bg-card p-5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <span aria-hidden className={cn(
                        "flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border",
                        d.status === "Online" ? "border-primary/20 bg-primary/10 text-primary"
                          : d.status === "Pending" ? "border-gold/25 bg-gold/10 text-gold"
                            : "border-border bg-secondary text-muted-foreground",
                      )}>
                        {d.kind === "Fingerprint" ? <Fingerprint size={20} aria-hidden /> : <ScanFace size={20} aria-hidden />}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-[14px] font-bold leading-tight text-foreground">{d.name}</p>
                        <p className="mt-0.5 font-mono text-[11px] text-muted-foreground">{d.serial}</p>
                      </div>
                    </div>
                    <span className={cn(
                      "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider",
                      d.status === "Online" ? "border-primary/25 bg-primary/10 text-primary"
                        : d.status === "Pending" ? "border-gold/30 bg-gold/10 text-gold"
                          : "border-border bg-secondary text-muted-foreground",
                    )}>
                      <Dot status={d.status} /> {d.status}
                    </span>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center gap-1.5">
                    <span className="rounded-lg border border-border/70 bg-secondary px-2 py-1 font-mono text-[10.5px] font-semibold text-foreground/80">{d.ip}</span>
                    <span className="rounded-lg border border-border/70 bg-secondary px-2 py-1 text-[10.5px] font-semibold text-muted-foreground">{d.kind}</span>
                  </div>
                  <p className="mt-2 flex items-center gap-1 text-[11.5px] text-muted-foreground">
                    <MapPin size={11} aria-hidden /> {d.location}
                  </p>

                  <div className="mt-3 grid grid-cols-2 gap-2 border-t border-border/60 pt-3">
                    <div>
                      <p className="text-[9.5px] font-bold uppercase tracking-[0.12em] text-muted-foreground">Enrolled</p>
                      <p className="mt-0.5 flex items-center gap-1 font-serif text-[15px] font-bold text-foreground">
                        <Fingerprint size={12} className="text-primary" aria-hidden /> {d.enrolledCount}
                        <span className="font-sans text-[10px] font-normal text-muted-foreground">members</span>
                      </p>
                    </div>
                    <div>
                      <p className="text-[9.5px] font-bold uppercase tracking-[0.12em] text-muted-foreground">Last sync</p>
                      <p className="mt-0.5 font-serif text-[15px] font-bold text-foreground">{relTime(d.lastSync)}</p>
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap gap-1.5">
                    <Button size="sm" variant="outline" className="h-8 rounded-lg bg-card text-[11.5px]" onClick={() => testConnection(d)} disabled={testingId === d.id} aria-label={`Test connection to ${d.name}`}>
                      {testingId === d.id
                        ? <Loader2 size={12.5} className="motion-safe:animate-spin" aria-hidden />
                        : <RefreshCw size={12.5} aria-hidden />}
                      {testingId === d.id ? "Testing…" : "Test connection"}
                    </Button>
                    <Button size="sm" variant="ghost" className="h-8 rounded-lg text-[11.5px] text-muted-foreground" onClick={() => openEdit(d)} aria-label={`Edit ${d.name}`}>
                      <Pencil size={12.5} aria-hidden /> Edit
                    </Button>
                    <Button size="sm" variant="ghost" className="h-8 rounded-lg text-[11.5px] text-destructive hover:bg-destructive/10 hover:text-destructive" onClick={() => setRemoving(d)} aria-label={`Remove ${d.name}`}>
                      <Trash2 size={12.5} aria-hidden /> Remove
                    </Button>
                  </div>
                </motion.div>
              ))}
            </div>
          )}

          {/* integration guide + live punches */}
          <div className="grid gap-3 lg:grid-cols-5">
            <div className="rounded-2xl border border-border/70 bg-card p-5 lg:col-span-3">
              <h3 className="flex items-center gap-2 font-serif text-[15px] font-bold text-foreground">
                <Network size={15} className="text-primary" aria-hidden /> ZKTeco push-protocol integration
              </h3>
              <ol className="mt-3.5 space-y-3">
                {[
                  <>Network — put the terminal on the campus LAN with its static IP (shown on each card) and enable <strong className="font-semibold">ADMS / push protocol</strong> on port <span className="font-mono text-[11px]">4370</span>.</>,
                  <>Daemon — run the ZK push daemon (ADMS) on the campus server; it holds a live socket with every device and owns the real handshake.</>,
                  <>Register — press <strong className="font-semibold">Test connection</strong>; the daemon verifies reachability and flips the device <span className="font-semibold text-primary">Online</span> with a fresh last-sync.</>,
                  <>Enroll — register student fingerprints / faces on the device keypad; the enrolled count syncs back to the registry.</>,
                  <>Punches — every check-in is pushed to <span className="font-mono text-[11px]">POST /api/attendance</span> with the <span className="font-mono text-[11px]">X-ZK-Key</span> header and lands on the Daily Roll with <strong className="font-semibold">method ZKTeco</strong>.</>,
                ].map((step, i) => (
                  <li key={i} className="flex gap-2.5 text-[12.5px] leading-relaxed text-foreground/90">
                    <span aria-hidden className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary text-[10px] font-bold text-primary-foreground">{i + 1}</span>
                    <span>{step}</span>
                  </li>
                ))}
              </ol>
              <p className="mt-4 flex items-start gap-2 rounded-xl border border-primary/15 bg-primary/[0.05] px-3.5 py-2.5 text-[11.5px] leading-relaxed text-muted-foreground">
                <Fingerprint size={13} className="mt-0.5 shrink-0 text-primary" aria-hidden />
                Device pushes attendance → records appear here with method ZKTeco and a &ldquo;Bio&rdquo; badge on the roll card. Manual taps and biometric punches coexist — the latest mark wins.
              </p>
            </div>

            <div className="rounded-2xl border border-border/70 bg-card p-5 lg:col-span-2">
              <h3 className="flex items-center gap-2 font-serif text-[15px] font-bold text-foreground">
                <ScanFace size={15} className="text-primary" aria-hidden /> Recent biometric punches
              </h3>
              <p className="mt-0.5 text-[11px] text-muted-foreground">Today · method ZKTeco · live from the terminals</p>
              {punches === null ? (
                <div className="mt-4 space-y-2" aria-label="Loading punches">
                  {Array.from({ length: 3 }).map((_, i) => <div key={i} className="h-12 animate-pulse rounded-xl bg-muted" />)}
                </div>
              ) : punches.length === 0 ? (
                <div className="mt-4 flex flex-col items-center rounded-xl border border-dashed border-border px-4 py-9 text-center">
                  <span className="flex h-10 w-10 items-center justify-center rounded-full bg-secondary text-muted-foreground/60">
                    <Fingerprint size={17} aria-hidden />
                  </span>
                  <p className="mt-2.5 text-[12.5px] font-semibold text-foreground">Waiting for the first punch…</p>
                  <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">Once a terminal is Online, fingerprint & face check-ins stream in here instantly.</p>
                </div>
              ) : (
                <ul className="mt-3.5 max-h-[292px] space-y-1.5 overflow-y-auto pr-1">
                  {punches.map(p => {
                    const st = studentById.get(p.studentId);
                    const dev = devices?.find(d => d.id === p.deviceId);
                    return (
                      <li key={p.id} className="flex items-center gap-2.5 rounded-xl border border-border/60 bg-secondary/40 px-3 py-2">
                        <span aria-hidden className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[10px] font-bold", avatarTone(st?.rollNo || p.studentId))}>
                          {initials(st?.name || "?")}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[12px] font-semibold">{st?.name || "Unknown student"}</p>
                          <p className="truncate font-mono text-[9.5px] text-muted-foreground">
                            {st?.rollNo || "—"}{dev ? ` · ${dev.name}` : ""}
                          </p>
                        </div>
                        <StatusChip status={p.status} />
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        </TabsContent>
      </Tabs>

      {/* ------------------------------ dialogs ------------------------------ */}
      <Dialog open={confirmAllOpen} onOpenChange={setConfirmAllOpen}>
        <DialogContent className="max-w-sm rounded-2xl">
          <DialogHeader>
            <DialogTitle className="font-serif">Mark everyone present?</DialogTitle>
            <DialogDescription>
              All {stats.total} students on the {date} roll will be marked Present and saved instantly.
              You can still correct exceptions by tapping Absent / Leave / Late afterwards.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" className="rounded-xl" onClick={() => setConfirmAllOpen(false)} aria-label="Cancel marking all present">Cancel</Button>
            <Button className="rounded-xl bg-primary text-primary-foreground hover:bg-primary/90" onClick={() => { setConfirmAllOpen(false); markAllPresent(); }} aria-label="Confirm mark all present">
              <Zap size={14} aria-hidden /> Yes, mark all present
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={deviceOpen} onOpenChange={setDeviceOpen}>
        <DialogContent className="max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle className="font-serif">{editing ? "Edit device" : "Add ZKTeco device"}</DialogTitle>
            <DialogDescription>
              {editing
                ? "Update the terminal's record. Use Test connection after any network change."
                : "Register a ZKTeco fingerprint or face terminal on the campus network. New devices start as Pending until the first handshake."}
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-3.5 py-1">
            <div className="grid gap-1.5">
              <Label htmlFor="zk-name">Device name</Label>
              <Input id="zk-name" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="e.g. Main Gate — zkBiometric" aria-label="Device name" className="h-9 rounded-xl bg-card" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-1.5">
                <Label htmlFor="zk-serial">Serial number</Label>
                <Input id="zk-serial" value={form.serial} onChange={e => setForm({ ...form, serial: e.target.value })} placeholder="ZK-XXXX-XX" aria-label="Device serial number" className="h-9 rounded-xl bg-card font-mono" />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="zk-ip">IP address</Label>
                <Input id="zk-ip" value={form.ip} onChange={e => setForm({ ...form, ip: e.target.value })} placeholder="192.168.1.x" aria-label="Device IP address" className="h-9 rounded-xl bg-card font-mono" />
              </div>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="zk-loc">Location</Label>
              <Input id="zk-loc" value={form.location} onChange={e => setForm({ ...form, location: e.target.value })} placeholder="e.g. Main Gate, Mandian Campus" aria-label="Device location" className="h-9 rounded-xl bg-card" />
            </div>
            <div className="grid gap-1.5">
              <Label>Recognition kind</Label>
              <Select value={form.kind} onValueChange={v => setForm({ ...form, kind: v as DeviceKind })}>
                <SelectTrigger className="h-9 rounded-xl bg-card" aria-label="Recognition kind">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {KINDS.map(k => <SelectItem key={k} value={k}>{k}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" className="rounded-xl" onClick={() => setDeviceOpen(false)} aria-label="Cancel device dialog">Cancel</Button>
            <Button className="rounded-xl bg-primary text-primary-foreground hover:bg-primary/90" onClick={saveDevice} disabled={deviceSaving} aria-label={editing ? "Save device changes" : "Register device"}>
              {deviceSaving && <Loader2 size={13} className="motion-safe:animate-spin" aria-hidden />}
              {editing ? "Save changes" : "Register device"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!removing} onOpenChange={o => !o && setRemoving(null)}>
        <DialogContent className="max-w-sm rounded-2xl">
          <DialogHeader>
            <DialogTitle className="font-serif">Remove {removing?.name}?</DialogTitle>
            <DialogDescription>
              The terminal leaves the registry and stops appearing here. Its serial can be re-registered later; past attendance records are untouched.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" className="rounded-xl" onClick={() => setRemoving(null)} aria-label="Cancel removal">Cancel</Button>
            <Button variant="destructive" className="rounded-xl" onClick={() => removing && removeDevice(removing)} aria-label={`Confirm remove ${removing?.name}`}>
              <Trash2 size={14} aria-hidden /> Remove device
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PageFade>
  );
}
