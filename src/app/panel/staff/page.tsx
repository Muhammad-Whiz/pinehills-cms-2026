"use client";

// STAFF & HR SUITE — workforce overview, category rosters (Lecturers,
// Class Four, Guards), employee records with first-class editing
// (numbered placeholders are filled here — real details, never invented),
// daily attendance logs with a rolling 7-day grid, staff leave tracking
// and the recruitment pipeline.
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { MotionConfig } from "framer-motion";
import {
  Briefcase, CalendarClock, CalendarOff, Check, CircleAlert, FileText, GraduationCap,
  Hammer, Layers, Mail, Pencil, Phone, Plane, Plus, Search, ShieldCheck, User,
  UserPlus, UserRoundPlus, Users, X,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { toast } from "sonner";
import { ModuleHeader, PageFade, EmptyState, StatusChip, StatCard } from "@/components/shell/kit";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import { pkr, fmtDate, todayISO } from "@/lib/format";
import type { Staff, StaffCategory, StaffAttendance, LeaveApp, RecruitmentJob } from "@/lib/types";

// ------------------------------------------------------------
// Constants — real institute structure, no invented data
// ------------------------------------------------------------
const TABS: { value: string; label: string }[] = [
  { value: "overall", label: "Overall" },
  { value: "lecturer", label: "Lecturers" },
  { value: "class-four", label: "Class Four" },
  { value: "guard", label: "Guards" },
  { value: "records", label: "Records" },
  { value: "attendance", label: "Attendance" },
  { value: "leaves", label: "Leaves" },
  { value: "recruitment", label: "Recruitment" },
];

const CATEGORIES: StaffCategory[] = ["Lecturer", "Class Four", "Guard", "Administration", "Other"];

const DEPARTMENTS = [
  "Administration", "Nursing", "Allied Health Sciences", "Anesthesia", "Pharmacy", "Radiology",
  "Accounts", "Library", "Front Desk", "Labs", "Security", "Campus Services",
];

/** Designation choices per category — Administration keeps the real MD/Principal titles */
const DESIG_BY_CAT: Record<StaffCategory, string[]> = {
  Lecturer: ["Lecturer", "Senior Lecturer", "Clinical Instructor"],
  "Class Four": ["Class Four Staff"],
  Guard: ["Security Guard"],
  Administration: ["Admin Officer", "Managing Director", "Principal", "Accountant"],
  Other: [],
};

const DEFAULT_DESIG: Record<StaffCategory, string> = {
  Lecturer: "Lecturer",
  "Class Four": "Class Four Staff",
  Guard: "Security Guard",
  Administration: "Admin Officer",
  Other: "Staff",
};

const STAFF_STATUSES: Staff["status"][] = ["Active", "On Leave", "Resigned"];

const ATT_STATUSES = ["PRESENT", "ABSENT", "LEAVE", "LATE"] as const;
type AttStatus = (typeof ATT_STATUSES)[number];

const ATT_CHIP: Record<AttStatus, { label: string; on: string }> = {
  PRESENT: { label: "Present", on: "bg-primary text-primary-foreground border-primary" },
  ABSENT: { label: "Absent", on: "bg-destructive text-white border-destructive" },
  LEAVE: { label: "Leave", on: "bg-[#3d7ea6] text-white border-[#3d7ea6]" },
  LATE: { label: "Late", on: "bg-gold text-white border-gold" },
};

const ATT_CELL: Record<AttStatus, { l: string; c: string }> = {
  PRESENT: { l: "P", c: "bg-primary/15 text-primary" },
  ABSENT: { l: "A", c: "bg-destructive/15 text-destructive" },
  LEAVE: { l: "L", c: "bg-[#3d7ea6]/15 text-[#3d7ea6]" },
  LATE: { l: "T", c: "bg-gold/20 text-gold" },
};

const JOB_STATUS: Record<RecruitmentJob["status"], string> = {
  Open: "bg-primary/10 text-primary border-primary/20",
  Interviewing: "bg-gold/10 text-gold border-gold/25",
  Closed: "bg-muted text-muted-foreground border-border",
};

function desigFor(cat: StaffCategory, current: string): string {
  const opts = DESIG_BY_CAT[cat];
  if (opts.length === 0) return current; // "Other" — free-text designation
  return opts.includes(current) ? current : opts[0];
}

function PlaceholderBadge() {
  return (
    <span className="rounded-md border border-amber-400/40 bg-amber-500/10 px-1.5 py-px text-[9px] font-bold uppercase tracking-[0.08em] text-amber-700 dark:text-amber-400">
      Placeholder
    </span>
  );
}

function PlaceholderHint({ className }: { className?: string }) {
  return (
    <p className={cn("flex items-start gap-1.5 rounded-xl border border-amber-400/40 bg-amber-500/[0.07] px-3 py-2 text-[11.5px] font-medium text-amber-700 dark:text-amber-400", className)}>
      <CircleAlert size={13} className="mt-px shrink-0" aria-hidden />
      <span>Numbered placeholder — edit to fill real details. No names, salaries or contacts are invented by the system.</span>
    </p>
  );
}

// ------------------------------------------------------------
// Small presentational pieces
// ------------------------------------------------------------
function DayCell({ status, date }: { status?: string; date: string }) {
  const meta = status ? ATT_CELL[status as AttStatus] : undefined;
  return (
    <span
      title={`${date}${status ? ` — ${status.toLowerCase()}` : " — not marked"}`}
      className={cn(
        "flex h-6 w-6 items-center justify-center rounded-md text-[9.5px] font-bold",
        meta ? meta.c : "bg-muted/70 text-muted-foreground/50",
      )}
    >
      {meta ? meta.l : "–"}
    </span>
  );
}

function JobChip({ status }: { status: RecruitmentJob["status"] }) {
  return (
    <span className={cn("inline-flex shrink-0 items-center rounded-full border px-2.5 py-0.5 text-[10.5px] font-bold uppercase tracking-wider", JOB_STATUS[status])}>
      {status}
    </span>
  );
}

/** Shared staff roster table — used by category tabs and the full records tab */
function StaffTable({ rows, slipMonth, onEdit, emptyTitle, emptySub }: {
  rows: Staff[]; slipMonth: string; onEdit: (s: Staff) => void; emptyTitle: string; emptySub?: string;
}) {
  if (rows.length === 0) return <EmptyState icon={Briefcase} title={emptyTitle} sub={emptySub} />;
  return (
    <div className="overflow-hidden rounded-2xl border border-border/70 bg-card">
      <ScrollArea className="h-[56vh]">
        <Table>
          <TableHeader className="sticky top-0 z-10 bg-card shadow-[0_1px_0_0_var(--border)]">
            <TableRow>
              <TableHead>Code</TableHead>
              <TableHead>Employee</TableHead>
              <TableHead className="hidden md:table-cell">Designation</TableHead>
              <TableHead className="hidden lg:table-cell">Department</TableHead>
              <TableHead className="hidden sm:table-cell">Contact</TableHead>
              <TableHead className="hidden xl:table-cell">Joined</TableHead>
              <TableHead>Salary</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map(s => (
              <TableRow key={s.id} className={cn(s.placeholder && "bg-amber-500/[0.045]")}>
                <TableCell className="font-mono text-[11px] font-semibold text-primary">{s.empCode}</TableCell>
                <TableCell>
                  <div className="flex flex-col">
                    <span className="flex items-center gap-1.5 text-[13px] font-semibold">
                      {s.name}
                      {s.placeholder && <PlaceholderBadge />}
                    </span>
                    {s.placeholder && (
                      <span className="mt-0.5 text-[10.5px] text-amber-700/85 dark:text-amber-400/75">
                        Numbered placeholder — edit to fill real details
                      </span>
                    )}
                  </div>
                </TableCell>
                <TableCell className="hidden text-[12px] text-muted-foreground md:table-cell">{s.designation}</TableCell>
                <TableCell className="hidden text-[12px] text-muted-foreground lg:table-cell">{s.department}</TableCell>
                <TableCell className="hidden sm:table-cell">
                  {s.phone || s.email ? (
                    <>
                      <span className="flex items-center gap-1 text-[11px] text-muted-foreground">
                        <Phone size={10} aria-hidden />{s.phone || "—"}
                      </span>
                      {s.email && (
                        <span className="flex items-center gap-1 text-[10.5px] text-muted-foreground/70">
                          <Mail size={9.5} aria-hidden />{s.email}
                        </span>
                      )}
                    </>
                  ) : (
                    <span className="text-[11px] text-muted-foreground/50">—</span>
                  )}
                </TableCell>
                <TableCell className="hidden text-[11.5px] text-muted-foreground xl:table-cell">
                  {s.joinDate ? fmtDate(s.joinDate) : "—"}
                </TableCell>
                <TableCell className="text-[12.5px] font-bold">
                  {s.salary > 0 ? pkr(s.salary) : <span className="font-normal text-muted-foreground/50">—</span>}
                </TableCell>
                <TableCell><StatusChip status={s.status} /></TableCell>
                <TableCell className="text-right">
                  <div className="flex items-center justify-end gap-1.5">
                    <Button variant="outline" size="sm" onClick={() => onEdit(s)} className="h-8 rounded-lg px-2.5 text-[11.5px]" aria-label={`Edit ${s.name}`}>
                      <Pencil size={12.5} className="mr-1" aria-hidden /> Edit
                    </Button>
                    <Button
                      variant="outline" size="sm"
                      onClick={() => window.open(`/api/staff/salary-pdf?staffId=${s.id}&month=${slipMonth}`, "_blank")}
                      className="h-8 rounded-lg px-2.5 text-[11.5px]"
                      aria-label={`Salary slip PDF for ${s.name}`}
                    >
                      <FileText size={12.5} className="mr-1" aria-hidden /> Slip
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </ScrollArea>
    </div>
  );
}

// ------------------------------------------------------------
// Page
// ------------------------------------------------------------
export default function StaffPage() {
  return (
    <Suspense fallback={<div className="h-64 animate-pulse rounded-2xl bg-muted" />}>
      <StaffInner />
    </Suspense>
  );
}

function StaffInner() {
  const sp = useSearchParams();
  const router = useRouter();
  const tabParam = sp.get("tab") || "overall";
  const tab = TABS.some(t => t.value === tabParam) ? tabParam : "overall";
  const goTab = (v: string) => router.replace(`/panel/staff?tab=${v}`, { scroll: false });

  // ----- data -----
  const [staff, setStaff] = useState<Staff[] | null>(null);
  const [leaves, setLeaves] = useState<LeaveApp[] | null>(null);
  const [jobs, setJobs] = useState<RecruitmentJob[] | null>(null);
  const [q, setQ] = useState("");
  const [saving, setSaving] = useState(false);
  const [slipMonth, setSlipMonth] = useState(() => todayISO().slice(0, 7));

  // ----- attendance -----
  const [attDate, setAttDate] = useState(() => todayISO());
  const [dayRecs, setDayRecs] = useState<Record<string, StaffAttendance>>({});
  const [weekList, setWeekList] = useState<StaffAttendance[]>([]);
  const [attLoaded, setAttLoaded] = useState(false);
  const savedRef = useRef<Record<string, StaffAttendance>>({});

  // ----- dialogs -----
  const [addOpen, setAddOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<Staff | null>(null);
  const [leaveOpen, setLeaveOpen] = useState(false);
  const [jobOpen, setJobOpen] = useState(false);

  const loadStaff = useCallback(() => {
    fetch("/api/staff").then(r => r.json()).then(d => setStaff(d.staff || [])).catch(() => setStaff([]));
  }, []);
  const loadLeaves = useCallback(() => {
    fetch("/api/leaves").then(r => r.json()).then(d => setLeaves(d.leaves || [])).catch(() => setLeaves([]));
  }, []);
  const loadJobs = useCallback(() => {
    fetch("/api/recruitment").then(r => r.json()).then(d => setJobs(d.jobs || [])).catch(() => setJobs([]));
  }, []);

  const weekDates = useMemo(() => {
    const base = new Date(`${attDate}T00:00:00`);
    return Array.from({ length: 7 }, (_, i) => new Date(base.getTime() - (6 - i) * 864e5).toISOString().slice(0, 10));
  }, [attDate]);

  const loadAtt = useCallback(async () => {
    try {
      const [day, week] = await Promise.all([
        fetch(`/api/staff-attendance?date=${attDate}`).then(r => r.json()),
        fetch(`/api/staff-attendance?from=${weekDates[0]}&to=${attDate}`).then(r => r.json()),
      ]);
      const map: Record<string, StaffAttendance> = {};
      for (const rec of (day.records || []) as StaffAttendance[]) map[rec.staffId] = rec;
      setDayRecs(map);
      savedRef.current = { ...map };
      setWeekList((week.records || []) as StaffAttendance[]);
    } catch {
      setDayRecs({});
      setWeekList([]);
    }
    setAttLoaded(true);
  }, [attDate, weekDates]);

  useEffect(loadStaff, [loadStaff]);
  useEffect(loadLeaves, [loadLeaves]);
  useEffect(loadJobs, [loadJobs]);
  useEffect(() => {
    if (tab === "attendance") void loadAtt();
  }, [tab, loadAtt]);

  // ----- derived -----
  const matchQ = useCallback(
    (s: Staff) => !q.trim() || [s.name, s.empCode, s.designation, s.department, s.category].join(" ").toLowerCase().includes(q.trim().toLowerCase()),
    [q],
  );
  const lecturers = useMemo(() => (staff || []).filter(s => s.category === "Lecturer" && matchQ(s)), [staff, matchQ]);
  const classFour = useMemo(() => (staff || []).filter(s => s.category === "Class Four" && matchQ(s)), [staff, matchQ]);
  const guards = useMemo(() => (staff || []).filter(s => s.category === "Guard" && matchQ(s)), [staff, matchQ]);
  const records = useMemo(() => (staff || []).filter(matchQ), [staff, matchQ]);

  const payroll = useMemo(
    () => (staff || []).filter(s => s.salary > 0 && s.status !== "Resigned").reduce((a, s) => a + s.salary, 0),
    [staff],
  );
  const onLeaveCount = useMemo(() => (staff || []).filter(s => s.status === "On Leave").length, [staff]);
  const placeholderCount = useMemo(() => (staff || []).filter(s => s.placeholder).length, [staff]);

  const roster = useMemo(() => (staff || []).filter(s => s.status !== "Resigned"), [staff]);
  const weekMap = useMemo(() => {
    const m: Record<string, StaffAttendance> = {};
    for (const r of weekList) m[`${r.staffId}|${r.date}`] = r;
    return m;
  }, [weekList]);
  const markedToday = roster.filter(s => dayRecs[s.id]).length;
  const presentToday = roster.filter(s => dayRecs[s.id]?.status === "PRESENT").length;
  const presentPct = roster.length ? Math.round((presentToday / roster.length) * 100) : null;

  const staffLeaves = useMemo(() => (leaves || []).filter(l => l.applicantType === "Staff"), [leaves]);
  const pendingLeaves = staffLeaves.filter(l => l.status === "Pending").length;

  const CAT_ROWS: { key: StaffCategory; label: string; Icon: LucideIcon; bar: string; chip: string }[] = [
    { key: "Lecturer", label: "Lecturers", Icon: GraduationCap, bar: "bg-primary", chip: "text-primary bg-primary/10 border-primary/20" },
    { key: "Class Four", label: "Class Four", Icon: Hammer, bar: "bg-gold", chip: "text-gold bg-gold/10 border-gold/20" },
    { key: "Guard", label: "Guards", Icon: ShieldCheck, bar: "bg-[#3d7ea6]", chip: "text-[#3d7ea6] bg-[#3d7ea6]/10 border-[#3d7ea6]/20" },
    { key: "Administration", label: "Administration", Icon: Briefcase, bar: "bg-foreground/55", chip: "text-foreground/70 bg-secondary border-border" },
    { key: "Other", label: "Other", Icon: User, bar: "bg-muted-foreground/40", chip: "text-muted-foreground bg-muted border-border" },
  ];

  // ----- attendance mutations -----
  async function pushAttendance(s: Staff, patch: { status?: AttStatus; inTime?: string; outTime?: string }) {
    const prev = dayRecs[s.id];
    const body = {
      staffId: s.id,
      date: attDate,
      status: patch.status ?? prev?.status ?? "PRESENT",
      inTime: patch.inTime ?? prev?.inTime ?? "",
      outTime: patch.outTime ?? prev?.outTime ?? "",
      method: "Manual",
    };
    const optimistic: StaffAttendance = {
      id: prev?.id || `tmp_${s.id}`, staffId: s.id, date: attDate,
      status: body.status as AttStatus,
      inTime: body.inTime || undefined, outTime: body.outTime || undefined, method: "Manual",
    };
    setDayRecs(m => ({ ...m, [s.id]: optimistic }));
    try {
      const res = await fetch("/api/staff-attendance", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "Could not save attendance");
      const rec = d.record as StaffAttendance;
      setDayRecs(m => ({ ...m, [s.id]: rec }));
      savedRef.current[s.id] = rec;
      setWeekList(list => [...list.filter(r => !(r.staffId === s.id && r.date === attDate)), rec]);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save attendance");
      void loadAtt();
    }
  }

  function mark(s: Staff, status: AttStatus) {
    void pushAttendance(s, { status });
  }

  function commitTime(s: Staff) {
    const cur = dayRecs[s.id];
    if (!cur) return;
    const saved = savedRef.current[s.id];
    if (saved && saved.status === cur.status && (saved.inTime || "") === (cur.inTime || "") && (saved.outTime || "") === (cur.outTime || "")) return;
    void pushAttendance(s, {});
  }

  function setLocalTime(s: Staff, field: "inTime" | "outTime", value: string) {
    setDayRecs(m => {
      const prev = m[s.id];
      return {
        ...m,
        [s.id]: {
          id: prev?.id || `tmp_${s.id}`, staffId: s.id, date: attDate,
          status: prev?.status || "PRESENT",
          inTime: field === "inTime" ? value : prev?.inTime,
          outTime: field === "outTime" ? value : prev?.outTime,
          method: prev?.method || "Manual",
        },
      };
    });
  }

  // ----- staff mutations -----
  const [addForm, setAddForm] = useState({
    name: "", category: "Lecturer" as StaffCategory, designation: "Lecturer",
    department: "Nursing", phone: "", email: "", salary: "", joinDate: "",
  });

  async function addStaff() {
    const payload: Record<string, unknown> = {
      name: addForm.name.trim(),
      category: addForm.category,
      designation: addForm.category === "Other" ? addForm.designation.trim() || DEFAULT_DESIG.Other : addForm.designation,
      department: addForm.department,
      phone: addForm.phone.trim(),
      email: addForm.email.trim(),
      salary: Number(addForm.salary) || 0,
      joinDate: addForm.joinDate || undefined,
    };
    if (!payload.name) payload.placeholder = true; // server auto-names "Employee NNN"
    setSaving(true);
    try {
      const res = await fetch("/api/staff", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "Could not add employee");
      toast.success(`${d.staff.name} added — ${d.staff.empCode}${d.staff.placeholder ? " (numbered placeholder)" : ""}`);
      setAddOpen(false);
      setAddForm(f => ({ ...f, name: "", phone: "", email: "", salary: "" }));
      loadStaff();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not add employee");
    }
    setSaving(false);
  }

  const [editForm, setEditForm] = useState({
    name: "", designation: "", category: "Lecturer" as StaffCategory, department: "",
    phone: "", email: "", salary: "", joinDate: "", status: "Active" as Staff["status"],
  });

  function openEdit(s: Staff) {
    setEditTarget(s);
    setEditForm({
      name: s.name, designation: s.designation, category: s.category, department: s.department,
      phone: s.phone, email: s.email, salary: s.salary ? String(s.salary) : "",
      joinDate: s.joinDate || "", status: s.status,
    });
    setEditOpen(true);
  }

  async function saveEdit() {
    if (!editTarget) return;
    const name = editForm.name.trim();
    if (!name && !editTarget.placeholder) { toast.error("Name is required"); return; }
    const body: Record<string, unknown> = {
      designation: editForm.category === "Other" ? editForm.designation.trim() || DEFAULT_DESIG.Other : editForm.designation,
      category: editForm.category,
      department: editForm.department,
      phone: editForm.phone.trim(),
      email: editForm.email.trim(),
      salary: Number(editForm.salary) || 0,
      joinDate: editForm.joinDate,
      status: editForm.status,
    };
    if (name) {
      body.name = name;
      // Filling a real name on a placeholder completes the record
      if (editTarget.placeholder && name !== editTarget.name) body.placeholder = false;
    }
    setSaving(true);
    try {
      const res = await fetch(`/api/staff/${editTarget.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "Could not save employee");
      toast.success(`${d.staff.name} updated${d.staff.placeholder ? "" : " — record complete"}`);
      setEditOpen(false);
      setEditTarget(null);
      loadStaff();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save employee");
    }
    setSaving(false);
  }

  // ----- leaves -----
  const [leaveForm, setLeaveForm] = useState({ applicantName: "", reason: "", fromDate: todayISO(), toDate: todayISO() });

  async function fileLeave() {
    if (!leaveForm.applicantName) { toast.error("Select the employee"); return; }
    if (!leaveForm.reason.trim()) { toast.error("Reason is required"); return; }
    setSaving(true);
    try {
      const res = await fetch("/api/leaves", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...leaveForm, applicantType: "Staff" }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "Could not file leave");
      setLeaves(prev => [d.leave as LeaveApp, ...(prev || [])]);
      toast.success(`Leave filed for ${d.leave.applicantName}`);
      setLeaveOpen(false);
      setLeaveForm(f => ({ ...f, applicantName: "", reason: "" }));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not file leave");
    }
    setSaving(false);
  }

  async function setLeaveStatus(l: LeaveApp, status: "Approved" | "Rejected") {
    try {
      const res = await fetch(`/api/leaves/${l.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status }) });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "Could not update leave");
      setLeaves(prev => (prev || []).map(x => (x.id === l.id ? (d.leave as LeaveApp) : x)));
      toast.success(`Leave ${status.toLowerCase()} — ${l.applicantName}`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not update leave");
    }
  }

  // ----- recruitment -----
  const [jobForm, setJobForm] = useState({ title: "", category: "Lecturer" as StaffCategory, department: "Nursing", openings: "1", note: "" });

  async function postJob() {
    if (!jobForm.title.trim()) { toast.error("Job title is required"); return; }
    setSaving(true);
    try {
      const res = await fetch("/api/recruitment", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: jobForm.title.trim(), category: jobForm.category, department: jobForm.department,
          openings: Number(jobForm.openings) || 1, note: jobForm.note.trim() || undefined,
        }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "Could not post opening");
      setJobs(prev => [d.job as RecruitmentJob, ...(prev || [])]);
      toast.success(`Opening posted — ${d.job.title}`);
      setJobOpen(false);
      setJobForm(f => ({ ...f, title: "", note: "" }));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not post opening");
    }
    setSaving(false);
  }

  async function patchJob(j: RecruitmentJob, patch: Partial<Pick<RecruitmentJob, "status" | "applicants" | "openings" | "note">>, quiet = false) {
    try {
      const res = await fetch(`/api/recruitment/${j.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(patch) });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "Could not update opening");
      setJobs(prev => (prev || []).map(x => (x.id === j.id ? (d.job as RecruitmentJob) : x)));
      if (!quiet) {
        if (patch.applicants !== undefined) toast.success(`Walk-in recorded — ${d.job.applicants} applicant${d.job.applicants === 1 ? "" : "s"} for ${d.job.title}`);
        else if (patch.status) toast.success(`${d.job.title} marked ${d.job.status.toLowerCase()}`);
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not update opening");
    }
  }

  // ------------------------------------------------------------
  return (
    <MotionConfig reducedMotion="user">
      <PageFade>
        <ModuleHeader
          title="Staff & HR"
          sub="Workforce records, attendance logs, leaves and recruitment — edit any numbered placeholder to fill real details."
        >
          <div className="flex items-center gap-2">
            <Input type="month" value={slipMonth} onChange={e => setSlipMonth(e.target.value)} aria-label="Salary slip month" className="h-9 w-[150px] rounded-xl bg-card" />
            <Button onClick={() => setAddOpen(true)} className="rounded-xl bg-primary text-primary-foreground hover:bg-primary/90">
              <UserPlus size={15} className="mr-1.5" aria-hidden /> Add employee
            </Button>
          </div>
        </ModuleHeader>

        <Tabs value={tab} onValueChange={goTab}>
          <TabsList className="mb-4 h-auto w-full justify-start overflow-x-auto rounded-xl bg-secondary p-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {TABS.map(t => (
              <TabsTrigger key={t.value} value={t.value} className="shrink-0 rounded-lg px-3 py-1.5 text-[12.5px] font-semibold">
                {t.label}
              </TabsTrigger>
            ))}
          </TabsList>

          {/* ============================ OVERALL ============================ */}
          <TabsContent value="overall" className="mt-1">
            {staff === null ? (
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="h-28 animate-pulse rounded-2xl bg-muted" />
                <div className="h-28 animate-pulse rounded-2xl bg-muted" />
                <div className="h-28 animate-pulse rounded-2xl bg-muted" />
              </div>
            ) : staff.length === 0 ? (
              <EmptyState icon={Briefcase} title="No employees yet" sub="Add your first employee to start building the workforce register." />
            ) : (
              <>
                <div className="mb-4 grid gap-3 sm:grid-cols-3">
                  <StatCard
                    icon={Briefcase} label="Employees" value={String(staff.length)} tone="pine"
                    hint={placeholderCount > 0 ? `${placeholderCount} numbered placeholder${placeholderCount === 1 ? "" : "s"} — details pending` : "All employee records complete"}
                  />
                  <StatCard icon={Briefcase} label="Monthly payroll" value={pkr(payroll)} hint="Non-zero salaries of active staff" tone="gold" delay={0.05} />
                  <StatCard icon={CalendarOff} label="On leave" value={String(onLeaveCount)} hint="Status set to On Leave" tone="slate" delay={0.1} />
                </div>

                <div className="grid gap-3 lg:grid-cols-3">
                  <div className="rounded-2xl border border-border/70 bg-card p-5 lg:col-span-2">
                    <div className="mb-4 flex items-center justify-between">
                      <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-muted-foreground">Category distribution</p>
                      <span className="rounded-full bg-secondary px-2.5 py-0.5 text-[10.5px] font-bold text-muted-foreground">{staff.length} total</span>
                    </div>
                    <div className="space-y-3.5">
                      {CAT_ROWS.map(c => {
                        const count = staff.filter(s => s.category === c.key).length;
                        const pct = staff.length ? Math.round((count / staff.length) * 100) : 0;
                        return (
                          <div key={c.key} className="flex items-center gap-3">
                            <span className={cn("flex h-7 w-7 shrink-0 items-center justify-center rounded-full border", c.chip)}>
                              <c.Icon size={13} aria-hidden />
                            </span>
                            <p className="w-24 shrink-0 text-[12px] font-semibold text-foreground">{c.label}</p>
                            <div className="h-2 flex-1 overflow-hidden rounded-full bg-secondary" role="img" aria-label={`${c.label}: ${count} of ${staff.length} employees`}>
                              <div className={cn("h-full rounded-full transition-[width] duration-500", c.bar)} style={{ width: `${pct}%` }} />
                            </div>
                            <p className="w-20 shrink-0 text-right font-mono text-[11px] font-bold text-muted-foreground">{count} · {pct}%</p>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div className="rounded-2xl border border-border/70 bg-card p-5">
                    <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-muted-foreground">Quick actions</p>
                    <div className="mt-3 grid gap-2">
                      <Button onClick={() => setAddOpen(true)} className="justify-start rounded-xl bg-primary text-primary-foreground hover:bg-primary/90">
                        <UserPlus size={14} className="mr-2" aria-hidden /> Add employee
                      </Button>
                      <Button variant="outline" onClick={() => { goTab("recruitment"); setJobOpen(true); }} className="justify-start rounded-xl">
                        <UserRoundPlus size={14} className="mr-2" aria-hidden /> Post an opening
                      </Button>
                      <Button variant="outline" onClick={() => { goTab("leaves"); setLeaveOpen(true); }} className="justify-start rounded-xl">
                        <Plane size={14} className="mr-2" aria-hidden /> File leave application
                      </Button>
                    </div>
                    {placeholderCount > 0 && <PlaceholderHint className="mt-4" />}
                  </div>
                </div>
              </>
            )}
          </TabsContent>

          {/* ============================ CATEGORY ROSTERS ============================ */}
          <TabsContent value="lecturer" className="mt-1">
            <div className="relative mb-4 sm:max-w-xs">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" aria-hidden />
              <Input value={q} onChange={e => setQ(e.target.value)} placeholder="Search lecturers…" aria-label="Search lecturers" className="h-10 rounded-xl bg-card pl-9" />
            </div>
            {staff === null ? (
              <div className="h-56 animate-pulse rounded-2xl bg-muted" />
            ) : (
              <StaffTable rows={lecturers} slipMonth={slipMonth} onEdit={openEdit} emptyTitle="No lecturers on record" emptySub="Add an employee with the Lecturer category or clear the search." />
            )}
          </TabsContent>

          <TabsContent value="class-four" className="mt-1">
            <div className="relative mb-4 sm:max-w-xs">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" aria-hidden />
              <Input value={q} onChange={e => setQ(e.target.value)} placeholder="Search class four staff…" aria-label="Search class four staff" className="h-10 rounded-xl bg-card pl-9" />
            </div>
            {staff === null ? (
              <div className="h-56 animate-pulse rounded-2xl bg-muted" />
            ) : (
              <StaffTable rows={classFour} slipMonth={slipMonth} onEdit={openEdit} emptyTitle="No class four staff on record" emptySub="Add an employee with the Class Four category or clear the search." />
            )}
          </TabsContent>

          <TabsContent value="guard" className="mt-1">
            <div className="relative mb-4 sm:max-w-xs">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" aria-hidden />
              <Input value={q} onChange={e => setQ(e.target.value)} placeholder="Search guards…" aria-label="Search guards" className="h-10 rounded-xl bg-card pl-9" />
            </div>
            {staff === null ? (
              <div className="h-56 animate-pulse rounded-2xl bg-muted" />
            ) : (
              <StaffTable rows={guards} slipMonth={slipMonth} onEdit={openEdit} emptyTitle="No guards on record" emptySub="Add an employee with the Guard category or clear the search." />
            )}
          </TabsContent>

          {/* ============================ RECORDS ============================ */}
          <TabsContent value="records" className="mt-1">
            <div className="relative mb-4 sm:max-w-xs">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" aria-hidden />
              <Input value={q} onChange={e => setQ(e.target.value)} placeholder="Search all employees…" aria-label="Search all employees" className="h-10 rounded-xl bg-card pl-9" />
            </div>
            {staff === null ? (
              <div className="h-56 animate-pulse rounded-2xl bg-muted" />
            ) : (
              <StaffTable rows={records} slipMonth={slipMonth} onEdit={openEdit} emptyTitle="No employees match the search" emptySub="Adjust the search to see the full register." />
            )}
          </TabsContent>

          {/* ============================ ATTENDANCE ============================ */}
          <TabsContent value="attendance" className="mt-1">
            <div className="mb-4 flex flex-wrap items-stretch justify-between gap-3">
              <div className="w-full sm:w-64">
                <StatCard
                  icon={CalendarClock} label="Present" value={presentPct === null ? "—" : `${presentPct}%`}
                  hint={`${presentToday} present · ${markedToday}/${roster.length} marked`} tone="pine"
                />
              </div>
              <div className="rounded-2xl border border-border/70 bg-card p-4">
                <Label htmlFor="att-date" className="text-[11px] font-bold uppercase tracking-[0.12em] text-muted-foreground">Attendance date</Label>
                <Input
                  id="att-date" type="date" value={attDate}
                  onChange={e => setAttDate(e.target.value || todayISO())}
                  className="mt-1.5 h-9 w-[180px] rounded-xl bg-card"
                />
              </div>
            </div>

            {staff === null || !attLoaded ? (
              <div className="h-72 animate-pulse rounded-2xl bg-muted" />
            ) : roster.length === 0 ? (
              <EmptyState icon={Briefcase} title="No active employees to mark" sub="Attendance covers Active and On Leave staff — resigned employees are skipped." />
            ) : (
              <div className="max-h-[60vh] overflow-auto rounded-2xl border border-border/70 bg-card">
                <div className="min-w-[940px]">
                  <Table>
                    <TableHeader className="sticky top-0 z-10 bg-card shadow-[0_1px_0_0_var(--border)]">
                      <TableRow>
                        <TableHead>Employee</TableHead>
                        <TableHead>Mark status</TableHead>
                        <TableHead>In</TableHead>
                        <TableHead>Out</TableHead>
                        <TableHead>Last 7 days</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {roster.map(s => {
                        const rec = dayRecs[s.id];
                        return (
                          <TableRow key={s.id}>
                            <TableCell>
                              <p className="text-[13px] font-semibold">{s.name}</p>
                              <p className="font-mono text-[10.5px] text-muted-foreground">{s.empCode} · {s.designation}</p>
                            </TableCell>
                            <TableCell>
                              <div className="flex flex-wrap gap-1" role="group" aria-label={`Attendance status for ${s.name}`}>
                                {ATT_STATUSES.map(st => {
                                  const active = rec?.status === st;
                                  return (
                                    <button
                                      key={st} type="button" onClick={() => mark(s, st)}
                                      aria-pressed={active} aria-label={`${ATT_CHIP[st].label} — ${s.name}`}
                                      className={cn(
                                        "rounded-lg border px-2 py-1 text-[10.5px] font-bold transition-colors",
                                        active ? ATT_CHIP[st].on : "border-border bg-card text-muted-foreground hover:bg-secondary hover:text-foreground",
                                      )}
                                    >
                                      {ATT_CHIP[st].label}
                                    </button>
                                  );
                                })}
                              </div>
                            </TableCell>
                            <TableCell>
                              <Input
                                type="time" value={rec?.inTime ?? ""}
                                onChange={e => setLocalTime(s, "inTime", e.target.value)}
                                onBlur={() => commitTime(s)}
                                aria-label={`Check-in time for ${s.name}`}
                                className="h-8 w-[104px] rounded-lg bg-card text-[11.5px]"
                              />
                            </TableCell>
                            <TableCell>
                              <Input
                                type="time" value={rec?.outTime ?? ""}
                                onChange={e => setLocalTime(s, "outTime", e.target.value)}
                                onBlur={() => commitTime(s)}
                                aria-label={`Check-out time for ${s.name}`}
                                className="h-8 w-[104px] rounded-lg bg-card text-[11.5px]"
                              />
                            </TableCell>
                            <TableCell>
                              <div className="flex items-center gap-1" aria-label={`Last 7 days for ${s.name}`}>
                                {weekDates.map(d => (
                                  <DayCell key={d} date={d} status={weekMap[`${s.id}|${d}`]?.status} />
                                ))}
                              </div>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              </div>
            )}
          </TabsContent>

          {/* ============================ LEAVES ============================ */}
          <TabsContent value="leaves" className="mt-1">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <p className="text-[12.5px] text-muted-foreground">
                {staffLeaves.length === 0
                  ? "No staff applications on file"
                  : `${staffLeaves.length} application${staffLeaves.length === 1 ? "" : "s"} · ${pendingLeaves} pending`}
              </p>
              <Button onClick={() => setLeaveOpen(true)} className="rounded-xl bg-primary text-primary-foreground hover:bg-primary/90">
                <Plane size={14} className="mr-1.5" aria-hidden /> File leave application
              </Button>
            </div>
            {leaves === null ? (
              <div className="h-56 animate-pulse rounded-2xl bg-muted" />
            ) : staffLeaves.length === 0 ? (
              <EmptyState icon={CalendarOff} title="No staff leaves on file" sub="Filed staff applications appear here for approval or rejection." />
            ) : (
              <div className="max-h-[54vh] overflow-auto rounded-2xl border border-border/70 bg-card">
                <div className="min-w-[720px]">
                  <Table>
                    <TableHeader className="sticky top-0 z-10 bg-card shadow-[0_1px_0_0_var(--border)]">
                      <TableRow>
                        <TableHead>Applicant</TableHead>
                        <TableHead>Reason</TableHead>
                        <TableHead>Period</TableHead>
                        <TableHead className="hidden sm:table-cell">Applied</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead className="text-right">Action</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {staffLeaves.map(l => {
                        const days = Math.max(1, Math.round((new Date(`${l.toDate}T00:00:00`).getTime() - new Date(`${l.fromDate}T00:00:00`).getTime()) / 864e5) + 1);
                        return (
                          <TableRow key={l.id}>
                            <TableCell className="text-[13px] font-semibold">{l.applicantName}</TableCell>
                            <TableCell className="max-w-[260px] truncate text-[12px] text-muted-foreground" title={l.reason}>{l.reason}</TableCell>
                            <TableCell className="text-[11.5px] text-muted-foreground">
                              {fmtDate(l.fromDate)} → {fmtDate(l.toDate)}
                              <span className="ml-1.5 rounded-md bg-secondary px-1.5 py-px font-mono text-[10px] font-bold text-muted-foreground">{days}d</span>
                            </TableCell>
                            <TableCell className="hidden text-[11.5px] text-muted-foreground sm:table-cell">{fmtDate(l.appliedAt)}</TableCell>
                            <TableCell><StatusChip status={l.status} /></TableCell>
                            <TableCell className="text-right">
                              {l.status === "Pending" ? (
                                <div className="flex items-center justify-end gap-1.5">
                                  <Button variant="outline" size="sm" onClick={() => setLeaveStatus(l, "Approved")} className="h-7 rounded-lg border-primary/25 px-2.5 text-[11px] text-primary hover:bg-primary/10" aria-label={`Approve leave for ${l.applicantName}`}>
                                    <Check size={12} className="mr-1" aria-hidden /> Approve
                                  </Button>
                                  <Button variant="outline" size="sm" onClick={() => setLeaveStatus(l, "Rejected")} className="h-7 rounded-lg px-2.5 text-[11px] text-destructive hover:bg-destructive/10" aria-label={`Reject leave for ${l.applicantName}`}>
                                    <X size={12} className="mr-1" aria-hidden /> Reject
                                  </Button>
                                </div>
                              ) : (
                                <span className="text-[11px] text-muted-foreground/50">Settled</span>
                              )}
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              </div>
            )}
          </TabsContent>

          {/* ============================ RECRUITMENT ============================ */}
          <TabsContent value="recruitment" className="mt-1">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <p className="text-[12.5px] text-muted-foreground">
                {jobs === null ? "Loading openings…" : jobs.length === 0 ? "No openings posted" : `${jobs.length} opening${jobs.length === 1 ? "" : "s"} · ${jobs.reduce((a, j) => a + j.applicants, 0)} applicants`}
              </p>
              <Button onClick={() => setJobOpen(true)} className="rounded-xl bg-primary text-primary-foreground hover:bg-primary/90">
                <Plus size={14} className="mr-1.5" aria-hidden /> Post opening
              </Button>
            </div>
            {jobs === null ? (
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                <div className="h-44 animate-pulse rounded-2xl bg-muted" />
                <div className="h-44 animate-pulse rounded-2xl bg-muted" />
                <div className="h-44 animate-pulse rounded-2xl bg-muted" />
              </div>
            ) : jobs.length === 0 ? (
              <EmptyState icon={UserRoundPlus} title="No openings posted" sub="Post your first opening to start tracking walk-in applicants through the hiring pipeline." />
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {jobs.map(j => (
                  <div key={j.id} className="flex flex-col gap-3 rounded-2xl border border-border/70 bg-card p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate font-serif text-[15px] font-bold leading-tight text-foreground">{j.title}</p>
                        <p className="mt-0.5 text-[11.5px] text-muted-foreground">{j.category} · {j.department}</p>
                      </div>
                      <JobChip status={j.status} />
                    </div>

                    <div className="flex items-center gap-4 text-[12px] text-muted-foreground">
                      <span className="flex items-center gap-1.5"><Layers size={12.5} aria-hidden />{j.openings} opening{j.openings === 1 ? "" : "s"}</span>
                      <span className="flex items-center gap-1.5"><Users size={12.5} aria-hidden />{j.applicants} applicant{j.applicants === 1 ? "" : "s"}</span>
                    </div>
                    {j.openings > 0 && (
                      <div className="h-1.5 overflow-hidden rounded-full bg-secondary" role="img" aria-label={`${j.applicants} of ${j.openings} positions filled with applicants`}>
                        <div className="h-full rounded-full bg-primary/60 transition-[width] duration-500" style={{ width: `${Math.min(100, Math.round((j.applicants / j.openings) * 100))}%` }} />
                      </div>
                    )}
                    {j.note && <p className="border-l-2 border-border pl-2.5 text-[11.5px] leading-relaxed text-muted-foreground">{j.note}</p>}

                    <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-3">
                      <span className="text-[10.5px] text-muted-foreground">Posted {fmtDate(j.postedAt)}</span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Button
                          variant="outline" size="sm" onClick={() => patchJob(j, { applicants: j.applicants + 1 })}
                          className="h-7 rounded-lg px-2.5 text-[11px]" aria-label={`Record one walk-in applicant for ${j.title}`}
                          disabled={j.status === "Closed"}
                        >
                          <UserRoundPlus size={11.5} className="mr-1" aria-hidden /> +1 walk-in
                        </Button>
                        {j.status === "Open" && (
                          <Button variant="outline" size="sm" onClick={() => patchJob(j, { status: "Interviewing" })} className="h-7 rounded-lg px-2.5 text-[11px]" aria-label={`Start interviewing for ${j.title}`}>
                            Interviewing
                          </Button>
                        )}
                        {j.status !== "Closed" ? (
                          <Button variant="outline" size="sm" onClick={() => patchJob(j, { status: "Closed" })} className="h-7 rounded-lg px-2.5 text-[11px] text-muted-foreground" aria-label={`Close ${j.title}`}>
                            Close
                          </Button>
                        ) : (
                          <Button variant="outline" size="sm" onClick={() => patchJob(j, { status: "Open" })} className="h-7 rounded-lg px-2.5 text-[11px]" aria-label={`Reopen ${j.title}`}>
                            Reopen
                          </Button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </TabsContent>
        </Tabs>

        {/* ============================ ADD EMPLOYEE DIALOG ============================ */}
        <Dialog open={addOpen} onOpenChange={setAddOpen}>
          <DialogContent className="max-w-lg rounded-2xl">
            <DialogHeader>
              <DialogTitle className="font-serif text-[18px]">Add employee</DialogTitle>
              <DialogDescription>
                Employee code is assigned automatically. Leave the name empty to save a numbered placeholder — the system names it Employee NNN and HR fills real details later.
              </DialogDescription>
            </DialogHeader>
            <div className="grid gap-3.5">
              <div className="space-y-1">
                <Label htmlFor="add-name">Full name (optional)</Label>
                <Input id="add-name" value={addForm.name} onChange={e => setAddForm({ ...addForm, name: e.target.value })} placeholder="Leave empty for a numbered placeholder" className="rounded-xl" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label>Category</Label>
                  <Select value={addForm.category} onValueChange={v => setAddForm(f => ({ ...f, category: v as StaffCategory, designation: desigFor(v as StaffCategory, f.designation) }))}>
                    <SelectTrigger className="w-full rounded-xl" aria-label="Employee category"><SelectValue /></SelectTrigger>
                    <SelectContent>{CATEGORIES.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label>Department</Label>
                  <Select value={addForm.department} onValueChange={v => setAddForm({ ...addForm, department: v })}>
                    <SelectTrigger className="w-full rounded-xl" aria-label="Department"><SelectValue /></SelectTrigger>
                    <SelectContent>{DEPARTMENTS.map(d => <SelectItem key={d} value={d}>{d}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label>Designation</Label>
                  {addForm.category === "Other" ? (
                    <Input value={addForm.designation} onChange={e => setAddForm({ ...addForm, designation: e.target.value })} placeholder="Describe the role" className="rounded-xl" aria-label="Designation (free text)" />
                  ) : (
                    <Select value={addForm.designation} onValueChange={v => setAddForm({ ...addForm, designation: v })}>
                      <SelectTrigger className="w-full rounded-xl" aria-label="Designation"><SelectValue /></SelectTrigger>
                      <SelectContent>{(DESIG_BY_CAT[addForm.category] || []).map(d => <SelectItem key={d} value={d}>{d}</SelectItem>)}</SelectContent>
                    </Select>
                  )}
                </div>
                <div className="space-y-1">
                  <Label htmlFor="add-salary">Salary (PKR)</Label>
                  <Input id="add-salary" type="number" min={0} value={addForm.salary} onChange={e => setAddForm({ ...addForm, salary: e.target.value })} placeholder="0 if not set" className="rounded-xl" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label htmlFor="add-phone">Phone</Label>
                  <Input id="add-phone" value={addForm.phone} onChange={e => setAddForm({ ...addForm, phone: e.target.value })} className="rounded-xl" />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="add-email">Email</Label>
                  <Input id="add-email" type="email" value={addForm.email} onChange={e => setAddForm({ ...addForm, email: e.target.value })} className="rounded-xl" />
                </div>
              </div>
              <div className="space-y-1">
                <Label htmlFor="add-join">Joining date</Label>
                <Input id="add-join" type="date" value={addForm.joinDate} onChange={e => setAddForm({ ...addForm, joinDate: e.target.value })} className="rounded-xl" />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setAddOpen(false)} className="rounded-xl">Cancel</Button>
              <Button onClick={addStaff} disabled={saving} className="rounded-xl bg-primary text-primary-foreground hover:bg-primary/90">{saving ? "Adding…" : "Add employee"}</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* ============================ EDIT EMPLOYEE DIALOG ============================ */}
        <Dialog open={editOpen} onOpenChange={v => { setEditOpen(v); if (!v) setEditTarget(null); }}>
          <DialogContent className="max-w-lg rounded-2xl">
            <DialogHeader>
              <DialogTitle className="font-serif text-[18px]">Edit employee{editTarget ? ` — ${editTarget.empCode}` : ""}</DialogTitle>
              <DialogDescription>Changes apply immediately to the employee register and salary slips.</DialogDescription>
            </DialogHeader>
            {editTarget?.placeholder && <PlaceholderHint />}
            <div className="grid gap-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label htmlFor="ed-name">Full name *</Label>
                  <Input id="ed-name" value={editForm.name} onChange={e => setEditForm({ ...editForm, name: e.target.value })} className="rounded-xl" />
                </div>
                <div className="space-y-1">
                  <Label>Status</Label>
                  <Select value={editForm.status} onValueChange={v => setEditForm({ ...editForm, status: v as Staff["status"] })}>
                    <SelectTrigger className="w-full rounded-xl" aria-label="Employment status"><SelectValue /></SelectTrigger>
                    <SelectContent>{STAFF_STATUSES.map(st => <SelectItem key={st} value={st}>{st}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label>Category</Label>
                  <Select value={editForm.category} onValueChange={v => setEditForm(f => ({ ...f, category: v as StaffCategory, designation: desigFor(v as StaffCategory, f.designation) }))}>
                    <SelectTrigger className="w-full rounded-xl" aria-label="Employee category"><SelectValue /></SelectTrigger>
                    <SelectContent>{CATEGORIES.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label>Department</Label>
                  <Select value={editForm.department} onValueChange={v => setEditForm({ ...editForm, department: v })}>
                    <SelectTrigger className="w-full rounded-xl" aria-label="Department"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {(() => {
                        const list = DEPARTMENTS.includes(editForm.department) || !editForm.department ? DEPARTMENTS : [...DEPARTMENTS, editForm.department];
                        return list.map(d => <SelectItem key={d} value={d}>{d}</SelectItem>);
                      })()}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label>Designation</Label>
                  {editForm.category === "Other" ? (
                    <Input value={editForm.designation} onChange={e => setEditForm({ ...editForm, designation: e.target.value })} placeholder="Describe the role" className="rounded-xl" aria-label="Designation (free text)" />
                  ) : (
                    <Select value={editForm.designation} onValueChange={v => setEditForm({ ...editForm, designation: v })}>
                      <SelectTrigger className="w-full rounded-xl" aria-label="Designation"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {(() => {
                          const opts = DESIG_BY_CAT[editForm.category] || [];
                          const list = opts.includes(editForm.designation) || !editForm.designation ? opts : [...opts, editForm.designation];
                          return list.map(d => <SelectItem key={d} value={d}>{d}</SelectItem>);
                        })()}
                      </SelectContent>
                    </Select>
                  )}
                </div>
                <div className="space-y-1">
                  <Label htmlFor="ed-salary">Salary (PKR)</Label>
                  <Input id="ed-salary" type="number" min={0} value={editForm.salary} onChange={e => setEditForm({ ...editForm, salary: e.target.value })} placeholder="0 if not set" className="rounded-xl" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label htmlFor="ed-phone">Phone</Label>
                  <Input id="ed-phone" value={editForm.phone} onChange={e => setEditForm({ ...editForm, phone: e.target.value })} className="rounded-xl" />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="ed-email">Email</Label>
                  <Input id="ed-email" type="email" value={editForm.email} onChange={e => setEditForm({ ...editForm, email: e.target.value })} className="rounded-xl" />
                </div>
              </div>
              <div className="space-y-1">
                <Label htmlFor="ed-join">Joining date</Label>
                <Input id="ed-join" type="date" value={editForm.joinDate} onChange={e => setEditForm({ ...editForm, joinDate: e.target.value })} className="rounded-xl" />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => { setEditOpen(false); setEditTarget(null); }} className="rounded-xl">Cancel</Button>
              <Button onClick={saveEdit} disabled={saving} className="rounded-xl bg-primary text-primary-foreground hover:bg-primary/90">{saving ? "Saving…" : "Save changes"}</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* ============================ FILE LEAVE DIALOG ============================ */}
        <Dialog open={leaveOpen} onOpenChange={setLeaveOpen}>
          <DialogContent className="max-w-md rounded-2xl">
            <DialogHeader>
              <DialogTitle className="font-serif text-[18px]">File leave application</DialogTitle>
              <DialogDescription>Staff applications land here as Pending until approved or rejected.</DialogDescription>
            </DialogHeader>
            <div className="grid gap-3.5">
              <div className="space-y-1">
                <Label>Employee</Label>
                <Select value={leaveForm.applicantName} onValueChange={v => setLeaveForm(f => ({ ...f, applicantName: v }))}>
                  <SelectTrigger className="w-full rounded-xl" aria-label="Applicant employee"><SelectValue placeholder="Select employee" /></SelectTrigger>
                  <SelectContent>
                    {roster.map(s => <SelectItem key={s.id} value={s.name}>{s.name} · {s.empCode}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label htmlFor="lv-from">From</Label>
                  <Input id="lv-from" type="date" value={leaveForm.fromDate} onChange={e => setLeaveForm(f => ({ ...f, fromDate: e.target.value }))} className="rounded-xl" />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="lv-to">To</Label>
                  <Input id="lv-to" type="date" value={leaveForm.toDate} onChange={e => setLeaveForm(f => ({ ...f, toDate: e.target.value }))} className="rounded-xl" />
                </div>
              </div>
              <div className="space-y-1">
                <Label htmlFor="lv-reason">Reason *</Label>
                <Textarea id="lv-reason" value={leaveForm.reason} onChange={e => setLeaveForm(f => ({ ...f, reason: e.target.value }))} rows={3} placeholder="Reason for the leave" className="rounded-xl" />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setLeaveOpen(false)} className="rounded-xl">Cancel</Button>
              <Button onClick={fileLeave} disabled={saving} className="rounded-xl bg-primary text-primary-foreground hover:bg-primary/90">{saving ? "Filing…" : "File application"}</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* ============================ POST OPENING DIALOG ============================ */}
        <Dialog open={jobOpen} onOpenChange={setJobOpen}>
          <DialogContent className="max-w-md rounded-2xl">
            <DialogHeader>
              <DialogTitle className="font-serif text-[18px]">Post opening</DialogTitle>
              <DialogDescription>The opening goes live on the recruitment pipeline as Open.</DialogDescription>
            </DialogHeader>
            <div className="grid gap-3.5">
              <div className="space-y-1">
                <Label htmlFor="jb-title">Job title *</Label>
                <Input id="jb-title" value={jobForm.title} onChange={e => setJobForm({ ...jobForm, title: e.target.value })} placeholder="e.g. Lecturer — Nursing" className="rounded-xl" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label>Category</Label>
                  <Select value={jobForm.category} onValueChange={v => setJobForm(f => ({ ...f, category: v as StaffCategory }))}>
                    <SelectTrigger className="w-full rounded-xl" aria-label="Job category"><SelectValue /></SelectTrigger>
                    <SelectContent>{CATEGORIES.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label>Department</Label>
                  <Select value={jobForm.department} onValueChange={v => setJobForm({ ...jobForm, department: v })}>
                    <SelectTrigger className="w-full rounded-xl" aria-label="Job department"><SelectValue /></SelectTrigger>
                    <SelectContent>{DEPARTMENTS.map(d => <SelectItem key={d} value={d}>{d}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
              </div>
              <div className="space-y-1">
                <Label htmlFor="jb-openings">Openings</Label>
                <Input id="jb-openings" type="number" min={1} value={jobForm.openings} onChange={e => setJobForm({ ...jobForm, openings: e.target.value })} className="rounded-xl" />
              </div>
              <div className="space-y-1">
                <Label htmlFor="jb-note">Note (optional)</Label>
                <Textarea id="jb-note" value={jobForm.note} onChange={e => setJobForm({ ...jobForm, note: e.target.value })} rows={2} placeholder="Qualifications, timing, anything useful" className="rounded-xl" />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setJobOpen(false)} className="rounded-xl">Cancel</Button>
              <Button onClick={postJob} disabled={saving} className="rounded-xl bg-primary text-primary-foreground hover:bg-primary/90">{saving ? "Posting…" : "Post opening"}</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </PageFade>
    </MotionConfig>
  );
}
