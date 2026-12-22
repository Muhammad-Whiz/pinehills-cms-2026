"use client";

// ============================================================
// PINE HILLS CMS 2026 — Reports & Documents (command center)
// Seven institutional PDFs in the Harvard/Oxford press language:
// students register, fee ledger, attendance, payroll, results,
// outflow register, entry-test merit list — plus per-student
// certificates/DMC and official staff salary slips.
// Role gating preserved: STUDENT/PARENT see only their own
// documents (server endpoints enforce the same rule).
// ============================================================
import { useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import { motion, useReducedMotion } from "framer-motion";
import {
  Users, Wallet, CalendarCheck, Briefcase, BookOpenCheck, TrendingDown, Medal,
  FileDown, ScrollText, Award, Printer, Search, Lock, Stamp, ChevronDown, FileBarChart2, Landmark,
} from "lucide-react";
import { toast } from "sonner";
import { PageFade } from "@/components/shell/kit";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { Role, Staff, Student } from "@/lib/types";

type UserLite = { id: string; name: string; role: Role; rollNo?: string };

const SLIP_ROLES: Role[] = ["SUPREME_MD", "HR", "ACCOUNTS"];
const ENTRY_VIEW_ROLES: Role[] = ["SUPREME_MD", "ADMISSION", "PRINCIPAL", "TEACHER"];

type CountKey = "students" | "fees" | "tests" | "staff" | "entry";
type Counts = Partial<Record<CountKey, number | null>>;

const REPORTS: {
  type: string; icon: typeof Users; name: string; desc: string; meta: string;
  live?: CountKey; unit?: string;
}[] = [
  {
    type: "students", icon: Users, name: "Students Register",
    desc: "Every enrolled candidate with roll numbers, programmes and status — registrar attested.",
    meta: "Registrar's Office", live: "students", unit: "students",
  },
  {
    type: "fees", icon: Wallet, name: "Fee Ledger",
    desc: "Ledger-wide collection with per-entry status, concessions and Lac-scale totals.",
    meta: "Accounts Office", live: "fees", unit: "entries",
  },
  {
    type: "attendance", icon: CalendarCheck, name: "Attendance",
    desc: "14-day presence analytics per programme with best-day callouts and policy note.",
    meta: "Attendance Cell",
  },
  {
    type: "payroll", icon: Briefcase, name: "Payroll",
    desc: "Monthly salary register by employee, department and disbursement account.",
    meta: "HR Office", live: "staff", unit: "employees",
  },
  {
    type: "results", icon: BookOpenCheck, name: "Results",
    desc: "Assessment-by-assessment averages, highest scores and pass rate analytics.",
    meta: "Controller of Examinations", live: "tests", unit: "assessments",
  },
  {
    type: "expenses", icon: TrendingDown, name: "Outflow Register",
    desc: "Category-grouped expenditure ledger with gold subtotal bands — synced from the Phin-ERP vault.",
    meta: "Accounts Office",
  },
  {
    type: "entrytest", icon: Medal, name: "Entry Test Merit List",
    desc: "Ranked candidates from the Pine Hills Entry Test with color-coded grades and pass analytics.",
    meta: "Office of Admissions", live: "entry", unit: "candidates",
  },
];

const STUDENT_DOCS = [
  {
    kind: "certificate", icon: Award, name: "Enrollment Certificate",
    desc: "Landscape A4, seal-embossed proof of bona fide enrollment in the Harvard-grade frame.",
  },
  {
    kind: "dmc", icon: ScrollText, name: "Detailed Marks Certificate",
    desc: "Official transcript of every recorded assessment with grades and aggregate standing.",
  },
] as const;

/** Lightweight searchable select — trigger + search + scrollable listbox. */
function Picker<T>({
  items, idOf, label, sub, value, onChange, placeholder, searchPlaceholder, emptyText, disabled, loading,
}: {
  items: T[]; idOf: (t: T) => string; label: (t: T) => string; sub: (t: T) => string;
  value: string; onChange: (v: string) => void; placeholder: string; searchPlaceholder: string;
  emptyText: string; disabled?: boolean; loading?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDoc); document.removeEventListener("keydown", onKey); };
  }, [open]);

  const selected = items.find(i => idOf(i) === value) || null;
  const needle = q.toLowerCase().trim();
  const matches = needle
    ? items.filter(i => `${label(i)} ${sub(i)}`.toLowerCase().includes(needle))
    : items;

  return (
    <div ref={boxRef} className="relative">
      <button
        type="button"
        onClick={() => !disabled && setOpen(o => !o)}
        aria-haspopup="listbox"
        aria-expanded={open}
        disabled={disabled}
        className={cn(
          "flex h-10 w-full items-center justify-between gap-2 rounded-xl border border-input bg-card px-3 text-[13px] shadow-sm transition-colors hover:border-primary/40 focus-visible:outline-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-60",
        )}
      >
        <span className={cn("truncate", !selected && "text-muted-foreground")}>
          {loading ? "Loading…" : selected ? label(selected) : placeholder}
        </span>
        <ChevronDown size={14} className={cn("shrink-0 text-muted-foreground transition-transform", open && "rotate-180")} aria-hidden />
      </button>

      {open && (
        <div className="absolute left-0 right-0 z-40 mt-1.5 rounded-xl border border-border bg-popover p-2 shadow-xl">
          <div className="relative">
            <Search size={13} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input
              value={q}
              onChange={e => setQ(e.target.value)}
              placeholder={searchPlaceholder}
              aria-label={searchPlaceholder}
              className="h-9 rounded-lg bg-background pl-8 text-[12.5px]"
              autoFocus
            />
          </div>
          <div className="mt-2 max-h-64 overflow-y-auto pr-0.5" role="listbox" aria-label={searchPlaceholder}>
            {matches.length === 0 && (
              <p className="px-2 py-6 text-center text-[12px] text-muted-foreground">{emptyText}</p>
            )}
            {matches.map(it => {
              const sel = idOf(it) === value;
              return (
                <button
                  key={idOf(it)}
                  type="button"
                  role="option"
                  aria-selected={sel}
                  onClick={() => { onChange(idOf(it)); setOpen(false); setQ(""); }}
                  className={cn(
                    "flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-[12.5px] transition-colors",
                    sel ? "bg-primary/10 text-primary" : "hover:bg-secondary",
                  )}
                >
                  <span className="truncate font-medium">{label(it)}</span>
                  <span className="shrink-0 font-mono text-[10.5px] text-muted-foreground">{sub(it)}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

export default function ReportsPage() {
  const reduced = useReducedMotion();
  const [me, setMe] = useState<UserLite | null>(null);
  const [meLoaded, setMeLoaded] = useState(false);
  const [students, setStudents] = useState<Student[] | null>(null);
  const [staff, setStaff] = useState<Staff[] | null>(null);
  const [studentId, setStudentId] = useState("");
  const [staffId, setStaffId] = useState("");
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [downloading, setDownloading] = useState<string | null>(null);
  const [counts, setCounts] = useState<Counts>({});

  const isStudentish = me?.role === "STUDENT" || me?.role === "PARENT";
  const canSlips = !!me && SLIP_ROLES.includes(me.role);

  // current session (role drives section visibility, mirrors the API gates)
  useEffect(() => {
    fetch("/api/auth/me")
      .then(r => (r.ok ? r.json() : null))
      .then(d => setMe(d?.user ?? null))
      .catch(() => setMe(null))
      .finally(() => setMeLoaded(true));
  }, []);

  // live record counts where cheap — every failure falls back to static meta
  useEffect(() => {
    if (!meLoaded) return;
    let alive = true;
    const role = me?.role;
    const studentish = role === "STUDENT" || role === "PARENT";
    const grab = async (url: string, pick: (d: Record<string, unknown>) => number | undefined): Promise<number | null> => {
      try {
        const r = await fetch(url, { cache: "no-store" });
        if (!r.ok) return null;
        const d = await r.json();
        return pick(d) ?? null;
      } catch {
        return null;
      }
    };
    (async () => {
      // students: full list (server already scopes STUDENT/PARENT to self) + live count
      try {
        const r = await fetch("/api/students", { cache: "no-store" });
        const d = r.ok ? await r.json() : null;
        if (!alive) return;
        const list: Student[] = d?.students ?? [];
        setStudents(list);
        setCounts(c => ({ ...c, students: d ? list.length : null }));
      } catch {
        if (!alive) return;
        setStudents([]);
        setCounts(c => ({ ...c, students: null }));
      }
      if (studentish || !role) return;

      const [fees, tests, entry] = await Promise.all([
        grab("/api/fees", d => (d.totals as { count?: number } | undefined)?.count ?? (d.fees as unknown[] | undefined)?.length),
        grab("/api/tests", d => (d.tests as unknown[] | undefined)?.length),
        ENTRY_VIEW_ROLES.includes(role) ? grab("/api/entrytest/results", d => (d.results as unknown[] | undefined)?.length) : Promise.resolve(null),
      ]);
      if (!alive) return;
      setCounts(c => ({ ...c, fees, tests, entry }));

      if (SLIP_ROLES.includes(role)) {
        try {
          const r = await fetch("/api/staff", { cache: "no-store" });
          const d = r.ok ? await r.json() : null;
          if (!alive) return;
          const list: Staff[] = d?.staff ?? [];
          setStaff(list);
          setCounts(c => ({ ...c, staff: d ? list.length : null }));
        } catch {
          if (alive) { setStaff([]); setCounts(c => ({ ...c, staff: null })); }
        }
      }
    })();
    return () => { alive = false; };
  }, [meLoaded, me]);

  // STUDENT/PARENT: auto-lock the picker to their own record (server does the same)
  const selfStudent = useMemo(() => {
    if (!me || (me.role !== "STUDENT" && me.role !== "PARENT")) return null;
    return (students || []).find(s => s.rollNo === me.rollNo) || null;
  }, [me, students]);
  useEffect(() => { if (selfStudent) setStudentId(selfStudent.id); }, [selfStudent]);

  function metaLine(r: (typeof REPORTS)[number]): string {
    if (!r.live) return r.meta;
    const n = counts[r.live];
    if (n == null) return r.meta;
    return `${n} ${r.unit || "records"} · ${r.meta}`;
  }

  /** Fetch the PDF, surface failures as toasts, open the sealed doc in a new tab. */
  async function openPdf(key: string, url: string, label: string) {
    setDownloading(key);
    try {
      const res = await fetch(url, { cache: "no-store" });
      if (!res.ok) {
        const txt = (await res.text().catch(() => "")) || "";
        toast.error(`Could not generate ${label}`, {
          description: txt.slice(0, 140) || `Server responded ${res.status}.`,
        });
        return;
      }
      const blob = await res.blob();
      const obj = URL.createObjectURL(blob);
      const win = window.open(obj, "_blank");
      if (!win) {
        toast.error("Pop-up blocked", { description: "Allow pop-ups for this site to preview the official PDF." });
      } else {
        toast.success(`${label} ready`, { description: "The sealed official PDF opened in a new tab." });
      }
      setTimeout(() => URL.revokeObjectURL(obj), 90_000);
    } catch {
      toast.error(`Could not generate ${label}`, { description: "Network error — check your connection and retry." });
    } finally {
      setDownloading(null);
    }
  }

  return (
    <PageFade>
      {/* ---- crest header ---- */}
      <header className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <span className="relative flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-primary shadow-[0_12px_26px_-14px_rgba(11,61,46,0.65)] ring-1 ring-gold/40">
            <Image src="/pinehills-logo.png" alt="Pine Hills Institute crest" width={38} height={38} className="rounded-lg" />
          </span>
          <div>
            <h2 className="font-serif text-[22px] font-bold tracking-tight text-foreground">Reports &amp; Documents</h2>
            <p className="mt-0.5 text-[12.5px] text-muted-foreground">
              The institutional press — sealed, signed and ledger-verified PDFs in one command center.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline" className="border-gold/30 text-gold">
            <Printer size={11} className="mr-1" aria-hidden />PDF · A4 · Sealed
          </Badge>
          <Badge variant="outline" className="border-border/70 text-muted-foreground">
            <Landmark size={11} className="mr-1" aria-hidden />KMU-affiliated registry
          </Badge>
        </div>
      </header>

      {/* ---- institutional reports (management only; endpoints enforce too) ---- */}
      {!isStudentish && (
        <>
          <p className="mb-3 mt-1 text-[11px] font-bold uppercase tracking-[0.18em] text-muted-foreground">Institutional reports</p>
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {REPORTS.map((r, i) => (
              <motion.div
                key={r.type}
                initial={reduced ? false : { opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.05 + i * 0.05, duration: 0.45 }}
                className="group relative flex flex-col overflow-hidden rounded-2xl border border-border/70 bg-card p-5 shadow-[0_2px_10px_-6px_rgba(16,22,19,0.08)] transition-[transform,box-shadow,border-color] duration-300 motion-safe:hover:-translate-y-1 hover:border-primary/30 hover:shadow-[0_16px_36px_-16px_rgba(11,61,46,0.4)]"
              >
                <span aria-hidden className="absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r from-primary via-gold to-primary opacity-0 transition-opacity group-hover:opacity-80" />
                <div className="flex items-start justify-between">
                  <span className="flex h-11 w-11 items-center justify-center rounded-full bg-primary/8 text-primary ring-1 ring-primary/10">
                    <r.icon size={19} aria-hidden />
                  </span>
                  <Badge variant="outline" className="max-w-[55%] border-border/70 text-[9.5px] leading-tight text-muted-foreground">{metaLine(r)}</Badge>
                </div>
                <p className="mt-3.5 text-[15px] font-bold tracking-tight">{r.name}</p>
                <p className="mt-1 flex-1 text-[12.5px] leading-relaxed text-muted-foreground">{r.desc}</p>
                <Button
                  onClick={() => openPdf(r.type, `/api/reports/${r.type}/pdf`, r.name)}
                  disabled={downloading === r.type}
                  className="mt-4 w-full rounded-xl bg-gold text-[#221803] shadow-[0_10px_22px_-12px_rgba(176,138,46,0.8)] hover:bg-gold hover:opacity-90"
                >
                  {downloading === r.type ? (
                    <span className="h-4 w-4 animate-spin rounded-full border-2 border-[#221803]/25 border-t-[#221803]" aria-hidden />
                  ) : (
                    <FileDown size={14.5} className="mr-1.5" aria-hidden />
                  )}
                  Download PDF
                </Button>
              </motion.div>
            ))}

            {/* placeholder card keeps the grid rhythm */}
            <div className="hidden rounded-2xl border border-dashed border-border/60 p-5 md:block">
              <span className="flex h-11 w-11 items-center justify-center rounded-full bg-secondary text-muted-foreground">
                <FileBarChart2 size={19} aria-hidden />
              </span>
              <p className="mt-3.5 text-[15px] font-bold tracking-tight text-foreground/60">More instruments</p>
              <p className="mt-1 text-[12.5px] leading-relaxed text-muted-foreground">
                Budget vs actual, hostel occupancy and transport revenue reports join the press soon — the engine below already powers student documents.
              </p>
            </div>
          </div>
        </>
      )}

      {/* ---- student documents ---- */}
      <p className="mb-3 mt-7 text-[11px] font-bold uppercase tracking-[0.18em] text-muted-foreground">Student documents</p>
      <div className="rounded-2xl border border-border/70 bg-card p-5 shadow-[0_2px_10px_-6px_rgba(16,22,19,0.08)]">
        {isStudentish ? (
          <div className="flex items-center gap-3 rounded-xl border border-gold/30 bg-gold/[0.07] px-4 py-3">
            <Lock size={15} className="shrink-0 text-gold" aria-hidden />
            <div>
              <p className="text-[13px] font-semibold">
                {selfStudent ? `${selfStudent.name} · ${selfStudent.rollNo}` : "Your document locker"}
              </p>
              <p className="text-[11.5px] text-muted-foreground">Issued documents are locked to your own record — staff records stay private.</p>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-end gap-3">
            <div className="min-w-[240px] flex-1">
              <label htmlFor="rep-student" className="mb-1 block text-[11.5px] font-semibold text-foreground/75">Select student</label>
              <Picker
                items={students || []}
                idOf={s => s.id}
                label={s => s.name}
                sub={s => `${s.rollNo} · ${s.program}`}
                value={studentId}
                onChange={setStudentId}
                placeholder={students === null ? "Loading students…" : `${students.length} students on record`}
                searchPlaceholder="Search name, roll no or programme…"
                emptyText="No student matches that search."
                disabled={students !== null && students.length === 0}
                loading={students === null}
              />
            </div>
            <Input
              value={studentId ? (students || []).find(s => s.id === studentId)?.rollNo || "" : ""}
              readOnly
              aria-label="Selected roll number"
              className="h-10 w-40 rounded-xl bg-secondary/60 font-mono text-[12px]"
              placeholder="Roll no"
            />
          </div>
        )}

        <div className="mt-4 grid gap-3 md:grid-cols-2">
          {STUDENT_DOCS.map(doc => (
            <div key={doc.kind} className="flex flex-col rounded-xl border border-border/60 bg-background/60 p-4">
              <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-gold/10 text-gold ring-1 ring-gold/20">
                <doc.icon size={16} aria-hidden />
              </span>
              <p className="mt-2.5 text-[13.5px] font-bold leading-snug">{doc.name}</p>
              <p className="mt-1 flex-1 text-[11.5px] leading-snug text-muted-foreground">{doc.desc}</p>
              <Button
                variant="outline"
                disabled={!studentId || downloading === doc.kind}
                onClick={() => openPdf(doc.kind, `/api/students/${studentId}/${doc.kind}`, doc.name)}
                className="mt-3 w-full rounded-lg text-[12px]"
              >
                {downloading === doc.kind ? "Preparing…" : <><FileDown size={13} className="mr-1.5" aria-hidden /> Generate PDF</>}
              </Button>
            </div>
          ))}
        </div>
        {!studentId && !isStudentish && (
          <p className="mt-3 text-center text-[11.5px] text-muted-foreground">Pick a student above — their documents generate instantly with the live ledger.</p>
        )}
      </div>

      {/* ---- staff salary slips (endpoint gate: SUPREME_MD / HR / ACCOUNTS) ---- */}
      {canSlips && (
        <>
          <p className="mb-3 mt-7 text-[11px] font-bold uppercase tracking-[0.18em] text-muted-foreground">Staff salary slips</p>
          <div className="rounded-2xl border border-border/70 bg-card p-5 shadow-[0_2px_10px_-6px_rgba(16,22,19,0.08)]">
            <div className="flex flex-wrap items-end gap-3">
              <div className="min-w-[240px] flex-1">
                <label htmlFor="rep-staff" className="mb-1 block text-[11.5px] font-semibold text-foreground/75">Employee</label>
                <Picker
                  items={staff || []}
                  idOf={s => s.id}
                  label={s => s.name}
                  sub={s => `${s.empCode} · ${s.designation}`}
                  value={staffId}
                  onChange={setStaffId}
                  placeholder={staff === null ? "Loading employees…" : `${staff.length} employees on payroll`}
                  searchPlaceholder="Search name, emp code or designation…"
                  emptyText="No employee matches that search."
                  disabled={staff !== null && staff.length === 0}
                  loading={staff === null}
                />
              </div>
              <div>
                <label htmlFor="rep-month" className="mb-1 block text-[11.5px] font-semibold text-foreground/75">Pay period</label>
                <Input
                  id="rep-month"
                  type="month"
                  value={month}
                  onChange={e => setMonth(e.target.value)}
                  aria-label="Salary month"
                  className="h-10 w-44 rounded-xl bg-background text-[12.5px]"
                />
              </div>
              <Button
                onClick={() => openPdf(`slip-${staffId}-${month}`, `/api/staff/salary-pdf?staffId=${encodeURIComponent(staffId)}&month=${encodeURIComponent(month)}`, "Salary slip")}
                disabled={!staffId || !month || downloading === `slip-${staffId}-${month}`}
                className="h-10 rounded-xl bg-gold px-5 text-[12.5px] text-[#221803] shadow-[0_10px_22px_-12px_rgba(176,138,46,0.8)] hover:bg-gold hover:opacity-90"
              >
                {downloading === `slip-${staffId}-${month}` ? (
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-[#221803]/25 border-t-[#221803]" aria-hidden />
                ) : (
                  <FileDown size={14} className="mr-1.5" aria-hidden />
                )}
                Issue salary slip
              </Button>
            </div>
            {!staffId && (
              <p className="mt-3 text-center text-[11.5px] text-muted-foreground">
                Pick an employee and month — the slip computes basic pay, 10% house allowance and GPF deductions live.
              </p>
            )}
          </div>
        </>
      )}

      {/* ---- paper standard note ---- */}
      <div className="mt-7 flex items-center gap-3 rounded-2xl border border-gold/25 bg-gold/[0.06] px-5 py-3.5">
        <Stamp size={15} className="shrink-0 text-gold" aria-hidden />
        <p className="text-[12px] leading-relaxed text-muted-foreground">
          <span className="font-semibold text-foreground/80">Paper standard</span> — A4 portrait · institutional seal · Pinyon Script signature · KMU-affiliated registry. Every figure is drawn live from the campus ledger at generation time.
        </p>
      </div>
    </PageFade>
  );
}
