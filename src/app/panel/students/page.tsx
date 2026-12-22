"use client";

// ============================================================
// PINE HILLS CMS 2026 — Students module
// 5 tabs: Overview · Enrolled · New Admissions · Results · New Entry
// Deep search + filtering, real ERP/entry-test data, zero fake data.
// ============================================================

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { motion, useReducedMotion } from "framer-motion";
import { toast } from "sonner";
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Cell } from "recharts";
import {
  Award, CalendarDays, ClipboardList, FileDown, FlaskConical, GraduationCap,
  LayoutGrid, Mail, MapPin, Phone, ScrollText, Search, SlidersHorizontal,
  Sparkles, Trash2, UserCheck, UserPlus, Users, X,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

import { ModuleHeader, PageFade, EmptyState, StatCard } from "@/components/shell/kit";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ScrollArea, ScrollBar } from "@/components/ui/scroll-area";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { fmtDate, initials, todayISO } from "@/lib/format";
import { PROGRAM_META, PROGRAMS, SEMESTERS, SUBJECTS } from "@/lib/types";
import type { Role, Student, StudentStatus } from "@/lib/types";
import { cn } from "@/lib/utils";

// ------------------------------------------------------------
// Local constants & helpers (kept in this file on purpose)
// ------------------------------------------------------------

const TAB_KEYS = ["overview", "enrolled", "admissions", "results", "new"] as const;
type TabKey = (typeof TAB_KEYS)[number];

const STATUSES: StudentStatus[] = ["Enrolled", "New Admission", "Graduated", "Suspended"];

/** Every subject offered across the 8 programs, aggregated for the Subject filter */
const ALL_SUBJECTS: string[] = Array.from(new Set(Object.values(SUBJECTS).flat()));

const PINE = "#166145";
const PINE_SOFT = "rgba(122,138,128,0.22)";
const GRID_LINE = "rgba(122,138,128,0.16)";
const TICK_TEXT = "#7d877c";

const SHORT_PROGRAM: Record<string, string> = {
  "BS Nursing (Generic)": "BSN (Generic)",
  "Post RN BSN": "Post RN BSN",
  "Certified Nursing Assistant (CNA)": "CNA",
  "Lady Health Visitor (LHV)": "LHV",
  "BS Anesthesia Technology": "Anesthesia",
  "BS Radiology Technology": "Radiology",
  "BS Surgical Technology": "Surgical Tech",
  "B-Pharmacy": "B-Pharmacy",
};

const STATUS_CHIP: Record<StudentStatus, string> = {
  Enrolled: "border-primary/20 bg-primary/10 text-primary",
  "New Admission": "border-gold/25 bg-gold/10 text-gold",
  Graduated: "border-border bg-secondary text-muted-foreground",
  Suspended: "border-destructive/20 bg-destructive/10 text-destructive",
};

const SOURCE_CHIP: Record<string, string> = {
  ERP: "border-primary/25 bg-primary/[0.06] text-primary",
  "Entry Test": "border-gold/30 bg-gold/10 text-gold",
  Manual: "border-border bg-secondary text-muted-foreground",
};

function StudentStatusChip({ status }: { status: StudentStatus }) {
  return (
    <span className={cn("inline-flex items-center whitespace-nowrap rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider", STATUS_CHIP[status])}>
      {status}
    </span>
  );
}

function SourceBadge({ source }: { source?: Student["source"] }) {
  if (!source) return <span className="text-[11px] text-muted-foreground">—</span>;
  return (
    <span className={cn("inline-flex items-center whitespace-nowrap rounded-md border px-1.5 py-0.5 text-[9.5px] font-bold uppercase tracking-[0.08em]", SOURCE_CHIP[source] || SOURCE_CHIP.Manual)}>
      {source}
    </span>
  );
}

function Avatar({ student, size = 32 }: { student: Student; size?: number }) {
  return (
    <span
      style={{ width: size, height: size, fontSize: Math.round(size * 0.34) }}
      className={cn(
        "flex shrink-0 select-none items-center justify-center rounded-full font-bold",
        student.gender === "Female" ? "bg-[#8a5a9e]/12 text-[#8a5a9e]" : "bg-primary/10 text-primary",
      )}
      aria-hidden
    >
      {initials(student.name) || "?"}
    </span>
  );
}

function Field({ icon: Icon, label, value }: { icon?: LucideIcon; label: string; value?: string | null }) {
  return (
    <div>
      <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-muted-foreground">{label}</p>
      <p className="mt-0.5 flex items-center gap-1.5 text-[12.5px] font-medium text-foreground">
        {Icon && <Icon size={11.5} className="shrink-0 text-muted-foreground" aria-hidden />}
        <span className={cn(!value && "text-muted-foreground/60")}>{value || "—"}</span>
      </p>
    </div>
  );
}

function FilterSelect({
  label, value, onChange, options, className,
}: {
  label: string; value: string; onChange: (v: string) => void;
  options: { value: string; label: string }[]; className?: string;
}) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger aria-label={label} className={cn("h-10 shrink-0 rounded-xl bg-background text-[12.5px]", className)}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent className="max-h-72">
        {options.map(o => (
          <SelectItem key={o.value} value={o.value} className="text-[12.5px]">{o.label}</SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

// ------------------------------------------------------------
// Students table — sticky header inside a scroll area
// ------------------------------------------------------------

function StudentsTable({
  rows, onOpen, canDelete, onDelete, promote, emptyIcon, emptyTitle, emptySub,
}: {
  rows: Student[];
  onOpen: (s: Student) => void;
  canDelete: boolean;
  onDelete: (s: Student) => void;
  promote?: (s: Student) => void;
  emptyIcon: LucideIcon;
  emptyTitle: string;
  emptySub: string;
}) {
  if (rows.length === 0) return <EmptyState icon={emptyIcon} title={emptyTitle} sub={emptySub} />;
  return (
    <div className="overflow-hidden rounded-2xl border border-border/70 bg-card shadow-[0_2px_12px_-8px_rgba(16,22,19,0.12)]">
      <ScrollArea className="h-[62vh]">
        <Table>
          <TableHeader className="sticky top-0 z-10 bg-card shadow-[0_1px_0_0_var(--border)]">
            <TableRow className="hover:bg-transparent">
              <TableHead className="text-[10.5px] font-bold uppercase tracking-[0.1em]">Roll / Token</TableHead>
              <TableHead className="text-[10.5px] font-bold uppercase tracking-[0.1em]">Student</TableHead>
              <TableHead className="hidden text-[10.5px] font-bold uppercase tracking-[0.1em] md:table-cell">Father</TableHead>
              <TableHead className="text-[10.5px] font-bold uppercase tracking-[0.1em]">Program</TableHead>
              <TableHead className="hidden text-[10.5px] font-bold uppercase tracking-[0.1em] sm:table-cell">Sem</TableHead>
              <TableHead className="hidden text-[10.5px] font-bold uppercase tracking-[0.1em] lg:table-cell">Subjects</TableHead>
              <TableHead className="text-[10.5px] font-bold uppercase tracking-[0.1em]">Status</TableHead>
              <TableHead className="hidden text-[10.5px] font-bold uppercase tracking-[0.1em] lg:table-cell">Source</TableHead>
              <TableHead className="hidden text-[10.5px] font-bold uppercase tracking-[0.1em] xl:table-cell">Admitted</TableHead>
              <TableHead className="w-16"><span className="sr-only">Actions</span></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map(s => {
              const subs = s.subjects || [];
              const rest = subs.length - 2;
              return (
                <TableRow
                  key={s.id}
                  tabIndex={0}
                  aria-label={`Open details for ${s.name}`}
                  onClick={() => onOpen(s)}
                  onKeyDown={e => {
                    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onOpen(s); }
                  }}
                  className="group cursor-pointer outline-none focus-visible:bg-accent/60"
                >
                  <TableCell className="font-mono text-[11.5px] font-semibold text-primary">
                    {s.rollNo}
                    {s.erpToken && s.erpToken !== s.rollNo && (
                      <span className="mt-0.5 block font-mono text-[9.5px] font-normal text-muted-foreground">{s.erpToken}</span>
                    )}
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-2.5">
                      <Avatar student={s} />
                      <div className="min-w-0">
                        <p className="truncate text-[13px] font-semibold text-foreground">{s.name}</p>
                        <p className="truncate text-[10.5px] text-muted-foreground">{s.phone || s.gender}</p>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className="hidden max-w-[150px] truncate text-[12px] text-muted-foreground md:table-cell">{s.fatherName}</TableCell>
                  <TableCell className="max-w-[170px] truncate text-[12px] font-medium">{s.program}</TableCell>
                  <TableCell className="hidden sm:table-cell">
                    <span className="rounded-md bg-secondary px-1.5 py-0.5 text-[11px] font-semibold text-secondary-foreground">{s.semester}</span>
                  </TableCell>
                  <TableCell className="hidden lg:table-cell">
                    {subs.length === 0 ? (
                      <span className="text-[11.5px] text-muted-foreground/50">—</span>
                    ) : (
                      <div className="flex max-w-[190px] flex-wrap items-center gap-1">
                        {subs.slice(0, 2).map(sub => (
                          <span key={sub} className="max-w-[110px] truncate rounded-full border border-border bg-secondary px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground" title={sub}>
                            {sub}
                          </span>
                        ))}
                        {rest > 0 && (
                          <span className="rounded-full bg-primary/10 px-1.5 py-0.5 text-[10px] font-bold text-primary" title={subs.slice(2).join(", ")}>
                            +{rest}
                          </span>
                        )}
                      </div>
                    )}
                  </TableCell>
                  <TableCell><StudentStatusChip status={s.status} /></TableCell>
                  <TableCell className="hidden lg:table-cell"><SourceBadge source={s.source} /></TableCell>
                  <TableCell className="hidden whitespace-nowrap text-[11.5px] text-muted-foreground xl:table-cell">{fmtDate(s.admissionDate)}</TableCell>
                  <TableCell onClick={e => e.stopPropagation()}>
                    <div className="flex items-center justify-end gap-1">
                      {promote && s.status === "New Admission" && (
                        <Button
                          size="sm"
                          onClick={() => promote(s)}
                          className="h-7 rounded-lg bg-primary px-2 text-[10.5px] font-semibold text-primary-foreground hover:bg-primary/90"
                          aria-label={`Promote ${s.name} to enrolled`}
                        >
                          <UserCheck size={12} aria-hidden /> Promote
                        </Button>
                      )}
                      {canDelete && (
                        <button
                          type="button"
                          onClick={() => onDelete(s)}
                          className="rounded-full p-1.5 text-muted-foreground/50 opacity-40 transition hover:bg-destructive/10 hover:text-destructive focus-visible:opacity-100 focus-visible:outline group-hover:opacity-100"
                          aria-label={`Remove ${s.name}`}
                        >
                          <Trash2 size={13.5} aria-hidden />
                        </button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
        <ScrollBar orientation="horizontal" />
      </ScrollArea>
    </div>
  );
}

// ------------------------------------------------------------
// Overview tab
// ------------------------------------------------------------

function OverviewSection({
  shown, total, filtersActive, onOpen,
}: {
  shown: Student[]; total: number; filtersActive: boolean; onOpen: (s: Student) => void;
}) {
  const reduce = useReducedMotion();
  const enrolled = shown.filter(s => s.status === "Enrolled").length;
  const admissions = shown.filter(s => s.status === "New Admission").length;
  const graduated = shown.filter(s => s.status === "Graduated").length;
  const suspended = shown.filter(s => s.status === "Suspended").length;
  const scopeHint = filtersActive ? `${shown.length} of ${total} records` : undefined;

  const programData = useMemo(
    () => PROGRAMS.map(p => ({ label: SHORT_PROGRAM[p] || p, students: shown.filter(s => s.program === p).length })),
    [shown],
  );
  const faculty = useMemo(() => {
    const acc = { Nursing: 0, "Allied Health Sciences": 0 };
    shown.forEach(s => {
      const m = PROGRAM_META[s.program];
      if (m) acc[m.faculty] += 1;
    });
    return acc;
  }, [shown]);
  const facultyTotal = faculty.Nursing + faculty["Allied Health Sciences"];
  const recent = useMemo(
    () => [...shown].sort((a, b) => b.admissionDate.localeCompare(a.admissionDate)).slice(0, 6),
    [shown],
  );

  const facultyRows: { key: keyof typeof faculty; label: string; icon: LucideIcon; tone: string }[] = [
    { key: "Nursing", label: "Nursing", icon: GraduationCap, tone: "bg-primary" },
    { key: "Allied Health Sciences", label: "Allied Health Sciences", icon: FlaskConical, tone: "bg-gold" },
  ];

  return (
    <div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard icon={Users} label="Total on roll" value={String(shown.length)} hint={scopeHint || (suspended ? `${suspended} suspended` : "all statuses")} tone="pine" delay={0} />
        <StatCard icon={GraduationCap} label="Enrolled" value={String(enrolled)} hint={scopeHint || "on the active roll"} tone="pine" delay={0.05} />
        <StatCard icon={UserPlus} label="New admissions" value={String(admissions)} hint={scopeHint || "awaiting promotion"} tone="gold" delay={0.1} />
        <StatCard icon={Award} label="Graduated" value={String(graduated)} hint={scopeHint || "completed programs"} tone="slate" delay={0.15} />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <div className="rounded-2xl border border-border/70 bg-card p-4 shadow-[0_2px_12px_-8px_rgba(16,22,19,0.1)] lg:col-span-2">
          <div className="mb-1 flex items-center justify-between gap-2">
            <div>
              <h3 className="font-serif text-[15px] font-bold text-foreground">Program-wise distribution</h3>
              <p className="text-[11.5px] text-muted-foreground">Live counts across the 8 KMU-affiliated programs</p>
            </div>
            <span className="rounded-full border border-border bg-secondary px-2.5 py-1 text-[10.5px] font-bold uppercase tracking-wider text-muted-foreground">
              {shown.length} student{shown.length === 1 ? "" : "s"}
            </span>
          </div>
          <div className="h-[290px] w-full" role="img" aria-label={`Bar chart of students per program, ${shown.length} students in view`}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart layout="vertical" data={programData} margin={{ left: 4, right: 18, top: 8, bottom: 4 }} barSize={15}>
                <CartesianGrid horizontal={false} stroke={GRID_LINE} />
                <XAxis type="number" allowDecimals={false} tick={{ fontSize: 10, fill: TICK_TEXT }} axisLine={false} tickLine={false} />
                <YAxis type="category" dataKey="label" width={104} tick={{ fontSize: 10.5, fill: TICK_TEXT }} axisLine={false} tickLine={false} />
                <Tooltip
                  cursor={{ fill: "rgba(22,97,69,0.06)" }}
                  contentStyle={{
                    borderRadius: 12,
                    border: "1px solid rgba(22,97,69,0.16)",
                    background: "var(--card)",
                    fontSize: 12,
                    padding: "6px 10px",
                    boxShadow: "0 10px 28px -14px rgba(16,22,19,0.35)",
                  }}
                  labelStyle={{ fontWeight: 700, color: "var(--foreground)", marginBottom: 2 }}
                  itemStyle={{ color: TICK_TEXT, padding: 0 }}
                  formatter={value => [`${value} student${Number(value) === 1 ? "" : "s"}`, ""]}
                />
                <Bar dataKey="students" name="Students" radius={[0, 7, 7, 0]}>
                  {programData.map(d => (
                    <Cell key={d.label} fill={d.students > 0 ? PINE : PINE_SOFT} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl border border-border/70 bg-card p-4 shadow-[0_2px_12px_-8px_rgba(16,22,19,0.1)]">
          <h3 className="font-serif text-[15px] font-bold text-foreground">Faculty split</h3>
          <p className="text-[11.5px] text-muted-foreground">Nursing vs Allied Health Sciences</p>
          <div className="mt-4 space-y-5">
            {facultyRows.map(row => {
              const count = faculty[row.key];
              const pct = facultyTotal > 0 ? Math.round((count / facultyTotal) * 100) : 0;
              return (
                <div key={row.key}>
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 text-[12.5px] font-semibold text-foreground">
                      <span className={cn("flex h-7 w-7 items-center justify-center rounded-full border border-border/70 bg-secondary", row.key === "Nursing" ? "text-primary" : "text-gold")}>
                        <row.icon size={13} aria-hidden />
                      </span>
                      {row.label}
                    </span>
                    <span className="text-[12px] font-bold text-foreground">{count}<span className="ml-1 text-[10.5px] font-medium text-muted-foreground">· {pct}%</span></span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-secondary" role="presentation">
                    {reduce ? (
                      <div className={cn("h-full rounded-full", row.tone)} style={{ width: `${pct}%` }} />
                    ) : (
                      <motion.div
                        className={cn("h-full rounded-full", row.tone)}
                        initial={{ width: 0 }}
                        animate={{ width: `${pct}%` }}
                        transition={{ duration: 0.6, ease: "easeOut" }}
                      />
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          <p className="mt-4 text-[10.5px] leading-relaxed text-muted-foreground">
            Faculty mapping follows the official program registry (PROGRAM_META) — 4-year BS technology degrees and B-Pharmacy sit under Allied Health Sciences.
          </p>
        </div>
      </div>

      <div className="mt-4 rounded-2xl border border-border/70 bg-card p-4 shadow-[0_2px_12px_-8px_rgba(16,22,19,0.1)]">
        <div className="mb-2 flex items-center justify-between gap-2">
          <div>
            <h3 className="font-serif text-[15px] font-bold text-foreground">Recent additions</h3>
            <p className="text-[11.5px] text-muted-foreground">Latest admissions first — click a row for the full record</p>
          </div>
          <Sparkles size={15} className="text-gold" aria-hidden />
        </div>
        {recent.length === 0 ? (
          <p className="py-6 text-center text-[12.5px] text-muted-foreground">No students in the current view.</p>
        ) : (
          <ScrollArea className="max-h-[268px] pr-2">
            <ul className="divide-y divide-border/60">
              {recent.map(s => (
                <li key={s.id}>
                  <button
                    type="button"
                    onClick={() => onOpen(s)}
                    className="flex w-full items-center gap-3 rounded-xl px-2 py-2.5 text-left transition hover:bg-accent/50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary/40"
                  >
                    <Avatar student={s} size={30} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[12.5px] font-semibold text-foreground">{s.name}</span>
                      <span className="block truncate text-[10.5px] text-muted-foreground">{s.program} · {s.semester} semester</span>
                    </span>
                    <span className="hidden text-[11px] text-muted-foreground sm:block">{fmtDate(s.admissionDate)}</span>
                    <SourceBadge source={s.source} />
                  </button>
                </li>
              ))}
            </ul>
          </ScrollArea>
        )}
      </div>
    </div>
  );
}

// ------------------------------------------------------------
// Results tab
// ------------------------------------------------------------

function ResultsSection({ rows, onOpen }: { rows: Student[]; onOpen: (s: Student) => void }) {
  if (rows.length === 0) {
    return <EmptyState icon={ClipboardList} title="No results in view" sub="Adjust the filters above, or admit students to start building their results history." />;
  }
  return (
    <ScrollArea className="h-[62vh]">
      <div className="grid gap-3 pb-2 pr-3 md:grid-cols-2 xl:grid-cols-3">
        {rows.map(s => (
          <div key={s.id} className="flex flex-col rounded-2xl border border-border/70 bg-card p-4 shadow-[0_2px_12px_-8px_rgba(16,22,19,0.1)]">
            <div className="flex items-start justify-between gap-2">
              <button type="button" onClick={() => onOpen(s)} className="flex min-w-0 items-center gap-2.5 rounded-lg text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary/40">
                <Avatar student={s} size={34} />
                <span className="min-w-0">
                  <span className="block truncate text-[13px] font-semibold text-foreground">{s.name}</span>
                  <span className="block truncate font-mono text-[10.5px] text-primary">{s.rollNo}</span>
                </span>
              </button>
              <StudentStatusChip status={s.status} />
            </div>
            <p className="mt-2 truncate text-[11px] text-muted-foreground">{s.program} · {s.semester} semester · admitted {fmtDate(s.admissionDate)}</p>
            {s.resultNote ? (
              <p className="mt-2.5 flex-1 rounded-xl border-l-2 border-primary/40 bg-secondary/50 px-3 py-2 text-[12px] leading-relaxed text-foreground/85">
                {s.resultNote}
              </p>
            ) : (
              <p className="mt-2.5 flex-1 text-[11.5px] italic text-muted-foreground">No result note recorded yet — notes appear after entry-test or exam sync.</p>
            )}
            <div className="mt-3 flex flex-wrap gap-2">
              <Button asChild variant="outline" size="sm" className="h-8 rounded-xl text-[11.5px]">
                <a href={`/api/students/${s.id}/dmc`} target="_blank" rel="noopener noreferrer" aria-label={`Download DMC PDF for ${s.name}`}>
                  <FileDown size={13} aria-hidden /> DMC
                </a>
              </Button>
              <Button asChild variant="outline" size="sm" className="h-8 rounded-xl text-[11.5px]">
                <a href={`/api/students/${s.id}/certificate`} target="_blank" rel="noopener noreferrer" aria-label={`Download certificate PDF for ${s.name}`}>
                  <ScrollText size={13} aria-hidden /> Certificate
                </a>
              </Button>
            </div>
          </div>
        ))}
      </div>
      <ScrollBar orientation="horizontal" />
    </ScrollArea>
  );
}

// ------------------------------------------------------------
// Detail dialog
// ------------------------------------------------------------

function DetailDialog({
  student, onClose, canDelete, onDelete,
}: {
  student: Student | null;
  onClose: () => void;
  canDelete: boolean;
  onDelete: (s: Student) => void;
}) {
  return (
    <Dialog open={!!student} onOpenChange={o => !o && onClose()}>
      <DialogContent className="max-h-[88vh] max-w-xl overflow-y-auto rounded-2xl" aria-describedby="student-detail-desc">
        {student && (
          <>
            <DialogHeader>
              <div className="flex items-start gap-3 pr-6">
                <Avatar student={student} size={46} />
                <div className="min-w-0">
                  <DialogTitle className="font-serif text-[18px] leading-snug">{student.name}</DialogTitle>
                  <DialogDescription id="student-detail-desc" className="mt-0.5">
                    {student.program} · {student.semester} semester · roll <span className="font-mono text-primary">{student.rollNo}</span>
                  </DialogDescription>
                </div>
              </div>
            </DialogHeader>

            <div className="flex flex-wrap items-center gap-2">
              <StudentStatusChip status={student.status} />
              <SourceBadge source={student.source} />
              {student.erpToken && (
                <span className="rounded-md border border-primary/25 bg-primary/[0.06] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-primary">
                  ERP · {student.erpToken}
                </span>
              )}
            </div>

            <div className="grid gap-x-4 gap-y-3.5 rounded-xl border border-border/60 bg-secondary/30 p-4 sm:grid-cols-2">
              <Field label="Father's name" value={student.fatherName} />
              <Field label="Gender" value={student.gender} />
              <Field icon={Phone} label="Student phone" value={student.phone} />
              <Field icon={Phone} label="Guardian phone" value={student.guardianPhone} />
              <Field icon={Mail} label="Email" value={student.email} />
              <Field icon={CalendarDays} label="Admitted on" value={fmtDate(student.admissionDate)} />
              <div className="sm:col-span-2">
                <Field icon={MapPin} label="Address" value={student.address} />
              </div>
            </div>

            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-muted-foreground">
                Subjects / majors {student.subjects?.length ? `(${student.subjects.length})` : ""}
              </p>
              {(student.subjects?.length ?? 0) === 0 ? (
                <p className="mt-1 text-[12px] italic text-muted-foreground">No subjects assigned yet.</p>
              ) : (
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {student.subjects!.map(sub => (
                    <span key={sub} className="rounded-full border border-border bg-secondary px-2 py-0.5 text-[11px] font-medium text-secondary-foreground">
                      {sub}
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div>
              <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-muted-foreground">
                <ScrollText size={11.5} aria-hidden /> Result note
              </p>
              {student.resultNote ? (
                <p className="mt-1.5 rounded-xl border-l-2 border-primary/40 bg-secondary/50 px-3 py-2 text-[12.5px] leading-relaxed text-foreground/85">
                  {student.resultNote}
                </p>
              ) : (
                <p className="mt-1 text-[12px] italic text-muted-foreground">No result note recorded yet.</p>
              )}
            </div>

            <DialogFooter className="flex-wrap gap-2 sm:justify-between">
              {canDelete ? (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => onDelete(student)}
                  className="rounded-xl text-destructive hover:bg-destructive/10 hover:text-destructive"
                >
                  <Trash2 size={13.5} aria-hidden /> Remove from roll
                </Button>
              ) : <span />}
              <div className="flex flex-wrap gap-2">
                <Button asChild variant="outline" size="sm" className="rounded-xl">
                  <a href={`/api/students/${student.id}/dmc`} target="_blank" rel="noopener noreferrer" aria-label={`Download DMC PDF for ${student.name}`}>
                    <FileDown size={13} aria-hidden /> DMC
                  </a>
                </Button>
                <Button asChild variant="outline" size="sm" className="rounded-xl">
                  <a href={`/api/students/${student.id}/certificate`} target="_blank" rel="noopener noreferrer" aria-label={`Download certificate PDF for ${student.name}`}>
                    <ScrollText size={13} aria-hidden /> Certificate
                  </a>
                </Button>
              </div>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

// ------------------------------------------------------------
// Inner page (needs useSearchParams → wrapped in Suspense below)
// ------------------------------------------------------------

const EMPTY_FORM = {
  name: "", fatherName: "", gender: "Male", program: PROGRAMS[0] as string, semester: "1st",
  phone: "", guardianPhone: "", email: "", address: "", admissionDate: todayISO(),
};

function StudentsInner() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const urlTab = searchParams.get("tab");
  const tab: TabKey = TAB_KEYS.includes(urlTab as TabKey) ? (urlTab as TabKey) : "overview";
  const goTab = useCallback((t: string) => {
    router.replace(`/panel/students?tab=${t}`, { scroll: false });
  }, [router]);

  // ---- data -------------------------------------------------
  const [students, setStudents] = useState<Student[] | null>(null);
  const [me, setMe] = useState<{ role: Role } | null>(null);
  const [detailId, setDetailId] = useState<string | null>(null);
  const detail = useMemo(() => students?.find(s => s.id === detailId) ?? null, [students, detailId]);
  const openDetail = useCallback((s: Student) => setDetailId(s.id), []);

  const load = useCallback(() => {
    fetch("/api/students")
      .then(async r => {
        if (!r.ok) throw new Error("failed");
        const d = await r.json();
        setStudents((d.students ?? []) as Student[]);
      })
      .catch(() => setStudents([]));
  }, []);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    fetch("/api/auth/me")
      .then(r => r.json())
      .then(d => setMe(d?.user ?? null))
      .catch(() => setMe(null));
  }, []);
  const canDelete = me?.role === "SUPREME_MD" || me?.role === "ADMISSION";

  // ---- filters (client-side on the full list) ---------------
  const [qInput, setQInput] = useState("");
  const [q, setQ] = useState("");
  const [program, setProgram] = useState("all");
  const [semester, setSemester] = useState("all");
  const [status, setStatus] = useState("all");
  const [gender, setGender] = useState("all");
  const [subject, setSubject] = useState("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  useEffect(() => {
    const t = setTimeout(() => setQ(qInput.trim().toLowerCase()), 250);
    return () => clearTimeout(t);
  }, [qInput]);

  const activeCount = [q !== "", program !== "all", semester !== "all", status !== "all", gender !== "all", subject !== "all", from !== "", to !== ""]
    .filter(Boolean).length;
  const clearAll = useCallback(() => {
    setQInput(""); setQ(""); setProgram("all"); setSemester("all"); setStatus("all"); setGender("all"); setSubject("all"); setFrom(""); setTo("");
  }, []);

  const filtered = useMemo(() => {
    if (!students) return [];
    return students.filter(s => {
      if (program !== "all" && s.program !== program) return false;
      if (semester !== "all" && s.semester !== semester) return false;
      if (status !== "all" && s.status !== status) return false;
      if (gender !== "all" && s.gender !== gender) return false;
      if (subject !== "all" && !(s.subjects || []).includes(subject)) return false;
      if (from && s.admissionDate < from) return false;
      if (to && s.admissionDate > to) return false;
      if (q) {
        const hay = [s.name, s.rollNo, s.fatherName, s.phone, s.guardianPhone, s.email, s.erpToken || ""].join(" ").toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [students, q, program, semester, status, gender, subject, from, to]);

  const enrolledRows = useMemo(() => filtered.filter(s => s.status === "Enrolled"), [filtered]);
  const admissionRows = useMemo(() => filtered.filter(s => s.status === "New Admission"), [filtered]);

  // ---- mutations --------------------------------------------
  const promote = useCallback(async (s: Student) => {
    try {
      const res = await fetch(`/api/students/${s.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "Enrolled" }),
      });
      if (!res.ok) throw new Error();
      toast.success(`${s.name} promoted to enrolled`);
      load();
    } catch {
      toast.error("Could not promote student");
    }
  }, [load]);

  const remove = useCallback(async (s: Student) => {
    if (!window.confirm(`Remove ${s.name} (${s.rollNo}) from the roll? This also clears attendance history.`)) return;
    try {
      const res = await fetch(`/api/students/${s.id}`, { method: "DELETE" });
      if (!res.ok) throw new Error();
      toast.success(`${s.name} removed from the roll`);
      setDetailId(null);
      load();
    } catch {
      toast.error("Only the Supreme MD or Admission office may remove students");
    }
  }, [load]);

  // ---- new entry form ---------------------------------------
  const [form, setForm] = useState(EMPTY_FORM);
  const [formSubjects, setFormSubjects] = useState<string[]>([]);
  const [enrollNow, setEnrollNow] = useState(true);
  const [saving, setSaving] = useState(false);

  const toggleSubject = useCallback((sub: string) => {
    setFormSubjects(prev => (prev.includes(sub) ? prev.filter(x => x !== sub) : [...prev, sub]));
  }, []);
  const programSubjects = SUBJECTS[form.program] || [];

  async function submitEntry(e: React.FormEvent) {
    e.preventDefault();
    if (!form.name.trim()) { toast.error("Student name is required"); return; }
    setSaving(true);
    try {
      const res = await fetch("/api/students", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          subjects: formSubjects,
          status: enrollNow ? "Enrolled" : "New Admission",
          source: "Manual",
        }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "Could not save admission");
      toast.success(`${d.student.name} added — ${d.student.rollNo}`);
      setForm(f => ({ ...EMPTY_FORM, program: f.program, admissionDate: f.admissionDate }));
      setFormSubjects([]);
      await load();
      goTab(enrollNow ? "enrolled" : "admissions");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save admission");
    }
    setSaving(false);
  }

  // ---- header counts ----------------------------------------
  const all = students ?? [];
  const totalEnrolled = all.filter(s => s.status === "Enrolled").length;
  const totalAdmissions = all.filter(s => s.status === "New Admission").length;
  const totalGraduated = all.filter(s => s.status === "Graduated").length;

  const tabTriggerBase = "group flex-none gap-1.5 rounded-xl px-3 py-1.5 text-[12px] font-semibold data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm";
  const countChip = "rounded-full bg-secondary px-1.5 py-px text-[10px] font-bold text-muted-foreground group-data-[state=active]:bg-primary-foreground/15 group-data-[state=active]:text-primary-foreground";

  return (
    <PageFade>
      <ModuleHeader
        title="Students"
        sub={`${all.length} on roll · ${totalEnrolled} enrolled · ${totalAdmissions} new admissions · ${totalGraduated} graduated`}
      >
        <Button
          onClick={() => goTab("new")}
          className="rounded-xl bg-primary text-[12.5px] font-semibold text-primary-foreground hover:bg-primary/90"
          aria-label="Open the new student entry form"
        >
          <UserPlus size={15} aria-hidden /> New entry
        </Button>
      </ModuleHeader>

      {/* Search + filter bar — always visible above the tab content */}
      <div className="mb-4 rounded-2xl border border-border/70 bg-card p-3 shadow-[0_2px_12px_-8px_rgba(16,22,19,0.1)]">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input
              value={qInput}
              onChange={e => setQInput(e.target.value)}
              placeholder="Search name, roll no, father, phone, token…"
              aria-label="Search students by name, roll number, father name, phone or ERP token"
              className="h-10 rounded-xl bg-background pl-9 text-[12.5px]"
            />
          </div>
          <span className="mr-1 hidden items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-[0.12em] text-muted-foreground lg:flex">
            <SlidersHorizontal size={12} aria-hidden /> Filters
          </span>
          <FilterSelect label="Filter by program" value={program} onChange={setProgram} className="w-[186px]"
            options={[{ value: "all", label: "All programs" }, ...PROGRAMS.map(p => ({ value: p, label: p }))]} />
          <FilterSelect label="Filter by semester" value={semester} onChange={setSemester} className="w-[118px]"
            options={[{ value: "all", label: "All semesters" }, ...SEMESTERS.map(s => ({ value: s, label: s }))]} />
          <FilterSelect label="Filter by status" value={status} onChange={setStatus} className="w-[148px]"
            options={[{ value: "all", label: "All statuses" }, ...STATUSES.map(s => ({ value: s, label: s }))]} />
          <FilterSelect label="Filter by gender" value={gender} onChange={setGender} className="w-[122px]"
            options={[{ value: "all", label: "All genders" }, { value: "Male", label: "Male" }, { value: "Female", label: "Female" }]} />
          <FilterSelect label="Filter by subject" value={subject} onChange={setSubject} className="w-[196px]"
            options={[{ value: "all", label: "All subjects" }, ...ALL_SUBJECTS.map(s => ({ value: s, label: s }))]} />
          <div className="flex items-center gap-1.5" role="group" aria-label="Admission date range">
            <Input
              type="date" value={from} onChange={e => setFrom(e.target.value)} aria-label="Admitted from date"
              className="h-10 w-[138px] rounded-xl bg-background text-[12px]" />
            <span className="text-[11px] text-muted-foreground">to</span>
            <Input
              type="date" value={to} onChange={e => setTo(e.target.value)} aria-label="Admitted to date"
              className="h-10 w-[138px] rounded-xl bg-background text-[12px]" />
          </div>
          {activeCount > 0 && (
            <button
              type="button"
              onClick={clearAll}
              className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full border border-destructive/25 bg-destructive/10 px-2.5 text-[11px] font-bold text-destructive transition hover:bg-destructive/15 focus-visible:outline focus-visible:outline-2 focus-visible:outline-destructive/40"
              aria-label={`Clear all ${activeCount} active filters`}
            >
              <X size={12} aria-hidden />
              {activeCount} active · Clear all
            </button>
          )}
        </div>
      </div>

      {students === null ? (
        <div className="h-[46vh] animate-pulse rounded-2xl bg-muted/70" aria-hidden />
      ) : (
        <Tabs value={tab} onValueChange={goTab} className="gap-4">
          <TabsList
            className="h-auto w-full justify-start gap-1 overflow-x-auto rounded-2xl border border-border/70 bg-card p-1.5 shadow-[0_2px_12px_-8px_rgba(16,22,19,0.1)]"
            aria-label="Students module sections"
          >
            <TabsTrigger value="overview" className={tabTriggerBase}>
              <LayoutGrid size={13.5} aria-hidden /> Overview
            </TabsTrigger>
            <TabsTrigger value="enrolled" className={tabTriggerBase}>
              <GraduationCap size={13.5} aria-hidden /> Enrolled <span className={countChip}>{enrolledRows.length}</span>
            </TabsTrigger>
            <TabsTrigger value="admissions" className={tabTriggerBase}>
              <UserPlus size={13.5} aria-hidden /> New Admissions <span className={countChip}>{admissionRows.length}</span>
            </TabsTrigger>
            <TabsTrigger value="results" className={tabTriggerBase}>
              <ClipboardList size={13.5} aria-hidden /> Results
            </TabsTrigger>
            <TabsTrigger value="new" className={tabTriggerBase}>
              <Sparkles size={13.5} aria-hidden /> New Entry
            </TabsTrigger>
          </TabsList>

          {/* ---- Overview ---- */}
          <TabsContent value="overview">
            <OverviewSection shown={filtered} total={all.length} filtersActive={activeCount > 0} onOpen={openDetail} />
          </TabsContent>

          {/* ---- Enrolled ---- */}
          <TabsContent value="enrolled">
            <StudentsTable
              rows={enrolledRows}
              onOpen={openDetail}
              canDelete={canDelete}
              onDelete={remove}
              emptyIcon={Users}
              emptyTitle="No enrolled students found"
              emptySub={activeCount > 0 ? "No enrolled student matches the current filters — try clearing them." : "Enrolled students appear here as soon as they are promoted or directly enrolled."}
            />
          </TabsContent>

          {/* ---- New Admissions ---- */}
          <TabsContent value="admissions">
            <StudentsTable
              rows={admissionRows}
              onOpen={openDetail}
              canDelete={canDelete}
              onDelete={remove}
              promote={promote}
              emptyIcon={UserPlus}
              emptyTitle="No pending admissions"
              emptySub={activeCount > 0 ? "No new admission matches the current filters — try clearing them." : "Entry-test candidates flow in here automatically; promote them to the roll when they complete admission."}
            />
          </TabsContent>

          {/* ---- Results ---- */}
          <TabsContent value="results">
            <ResultsSection rows={filtered} onOpen={openDetail} />
          </TabsContent>

          {/* ---- New Entry ---- */}
          <TabsContent value="new">
            <div className="mx-auto max-w-3xl rounded-2xl border border-border/70 bg-card p-5 shadow-[0_2px_12px_-8px_rgba(16,22,19,0.1)] sm:p-6">
              <div className="mb-5 flex items-center gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-primary/10 text-primary">
                  <Sparkles size={16} aria-hidden />
                </span>
                <div>
                  <h3 className="font-serif text-[16px] font-bold text-foreground">New student entry</h3>
                  <p className="text-[11.5px] text-muted-foreground">Admission record — the roll number is generated automatically (PH-26-MAN-###).</p>
                </div>
              </div>

              <form onSubmit={submitEntry} className="grid gap-3.5 sm:grid-cols-2" aria-label="New student admission form">
                <div className="space-y-1 sm:col-span-2">
                  <Label htmlFor="s-name">Full name *</Label>
                  <Input id="s-name" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="e.g. Ayesha Khan" required className="rounded-xl" />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="s-father">Father's name</Label>
                  <Input id="s-father" value={form.fatherName} onChange={e => setForm({ ...form, fatherName: e.target.value })} className="rounded-xl" />
                </div>
                <div className="space-y-1">
                  <Label>Gender</Label>
                  <FilterSelect label="Gender" value={form.gender} onChange={v => setForm({ ...form, gender: v })}
                    options={[{ value: "Male", label: "Male" }, { value: "Female", label: "Female" }]} className="w-full" />
                </div>
                <div className="space-y-1">
                  <Label>Program</Label>
                  <FilterSelect
                    label="Program" value={form.program}
                    onChange={v => { setForm(f => ({ ...f, program: v, semester: f.semester })); setFormSubjects([]); }}
                    options={PROGRAMS.map(p => ({ value: p, label: p }))} className="w-full" />
                </div>
                <div className="space-y-1">
                  <Label>Semester</Label>
                  <FilterSelect label="Semester" value={form.semester} onChange={v => setForm({ ...form, semester: v })}
                    options={SEMESTERS.map(s => ({ value: s, label: s }))} className="w-full" />
                </div>

                <div className="sm:col-span-2">
                  <div className="rounded-xl border border-border/60 bg-secondary/30 p-3">
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                      <Label className="text-[12.5px]">
                        Subjects / majors <span className="font-normal text-muted-foreground">({formSubjects.length} of {programSubjects.length} selected — follows the {form.program} curriculum)</span>
                      </Label>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setFormSubjects([...programSubjects])}
                          className="rounded-lg px-2 py-1 text-[11px] font-semibold text-primary transition hover:bg-primary/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary/40"
                        >
                          Select all
                        </button>
                        <button
                          type="button"
                          onClick={() => setFormSubjects([])}
                          className="flex items-center gap-0.5 rounded-lg px-2 py-1 text-[11px] font-semibold text-muted-foreground transition hover:bg-secondary focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary/40"
                        >
                          <X size={11} aria-hidden /> Clear
                        </button>
                      </div>
                    </div>
                    <div className="flex max-h-44 flex-wrap gap-1.5 overflow-y-auto pr-1 [scrollbar-width:thin]">
                      {programSubjects.map(sub => {
                        const active = formSubjects.includes(sub);
                        return (
                          <button
                            key={sub}
                            type="button"
                            aria-pressed={active}
                            onClick={() => toggleSubject(sub)}
                            className={cn(
                              "rounded-full border px-2.5 py-1 text-[11.5px] font-medium transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary/50",
                              active
                                ? "border-primary bg-primary text-primary-foreground shadow-sm"
                                : "border-border bg-card text-muted-foreground hover:border-primary/40 hover:text-foreground",
                            )}
                          >
                            {sub}
                          </button>
                        );
                      })}
                      {programSubjects.length === 0 && (
                        <p className="text-[12px] italic text-muted-foreground">No subject list registered for this program.</p>
                      )}
                    </div>
                  </div>
                </div>

                <div className="space-y-1">
                  <Label htmlFor="s-phone">Student phone</Label>
                  <Input id="s-phone" type="tel" value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })} placeholder="03XX-XXXXXXX" className="rounded-xl" />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="s-gphone">Guardian phone</Label>
                  <Input id="s-gphone" type="tel" value={form.guardianPhone} onChange={e => setForm({ ...form, guardianPhone: e.target.value })} placeholder="03XX-XXXXXXX" className="rounded-xl" />
                </div>
                <div className="space-y-1 sm:col-span-2">
                  <Label htmlFor="s-email">Email</Label>
                  <Input id="s-email" type="email" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} className="rounded-xl" />
                </div>
                <div className="space-y-1 sm:col-span-2">
                  <Label htmlFor="s-addr">Address</Label>
                  <Input id="s-addr" value={form.address} onChange={e => setForm({ ...form, address: e.target.value })} placeholder="House, area, Abbottabad" className="rounded-xl" />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="s-date">Admission date</Label>
                  <Input id="s-date" type="date" value={form.admissionDate} onChange={e => setForm({ ...form, admissionDate: e.target.value })} className="rounded-xl" />
                </div>

                <div className="flex items-center justify-between gap-3 rounded-xl border border-border/60 bg-secondary/30 px-3.5 py-3 sm:col-span-2">
                  <div>
                    <Label htmlFor="s-now" className="text-[13px] font-semibold">Enroll immediately</Label>
                    <p className="text-[11.5px] text-muted-foreground">On → straight onto the roll · Off → held as a pending new admission.</p>
                  </div>
                  <Switch id="s-now" checked={enrollNow} onCheckedChange={setEnrollNow} aria-label="Enroll immediately" />
                </div>

                <div className="flex justify-end gap-2 sm:col-span-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => { setForm(f => ({ ...EMPTY_FORM, program: f.program, admissionDate: f.admissionDate })); setFormSubjects([]); }}
                    className="rounded-xl"
                  >
                    Reset
                  </Button>
                  <Button
                    type="submit"
                    disabled={saving}
                    className="rounded-xl bg-primary text-[12.5px] font-semibold text-primary-foreground hover:bg-primary/90"
                  >
                    {saving ? "Saving…" : enrollNow ? "Enroll student" : "Save as new admission"}
                  </Button>
                </div>
              </form>
            </div>
          </TabsContent>
        </Tabs>
      )}

      <DetailDialog student={detail} onClose={() => setDetailId(null)} canDelete={canDelete} onDelete={remove} />
    </PageFade>
  );
}

export default function StudentsPage() {
  return (
    <Suspense fallback={<div className="h-[46vh] animate-pulse rounded-2xl bg-muted/70" aria-hidden />}>
      <StudentsInner />
    </Suspense>
  );
}
