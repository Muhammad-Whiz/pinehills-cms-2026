"use client";

// ============================================================
// PINE HILLS CMS 2026 — Fees & Finance
// 100% real ledger, synced live from the Phin-ERP vault.
//   Ledger    — fee entries (ERP rows immutable, CMS rows editable)
//   Expenses  — institute spends (six ERP categories + OTHER)
//   Cashflow  — income vs expenses, month over month
// ERP rows are owned by Phin-ERP: no edit/delete from here.
// ============================================================
import { useCallback, useEffect, useMemo, useState } from "react";
import { useReducedMotion } from "framer-motion";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, Legend,
} from "recharts";
import {
  Wallet, ArrowDownToLine, ArrowUpFromLine, RefreshCw, ReceiptText, TrendingUp, Landmark,
  Search, Plus, FileDown, BadgeCheck, Pencil, Trash2, Lock, PieChart as PieChartIcon,
  CalendarDays, Filter,
} from "lucide-react";
import { toast } from "sonner";
import { ModuleHeader, PageFade, EmptyState, StatusChip, StatCard } from "@/components/shell/kit";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { pkr, pkrFull, fmtDate, timeAgo, todayISO } from "@/lib/format";
import type { Fee, FeeHead, Expense, ErpSyncState, Student, Role } from "@/lib/types";

// ------------------------------------------------------------
// ERP category registry — mirrors the Phin-ERP vault ledgers.
// Neutral, restrained tones (no blue/indigo).
// ------------------------------------------------------------
const EXPENSE_CATEGORIES = ["MISCELLANEOUS", "FOOD_TEA", "BILLS", "FUEL", "MAINTENANCE", "SALARY", "OTHER"] as const;
type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

const CATEGORY_META: Record<string, { label: string; color: string; chip: string }> = {
  BILLS:          { label: "Bills & Utilities", color: "#b08a2e", chip: "bg-gold/10 text-gold border-gold/25" },
  FOOD_TEA:       { label: "Food & Tea",        color: "#0d5c46", chip: "bg-primary/10 text-primary border-primary/20" },
  MISCELLANEOUS:  { label: "Miscellaneous",     color: "#64748b", chip: "bg-secondary text-secondary-foreground border-border" },
  SALARY:         { label: "Salary",            color: "#c2664b", chip: "bg-[#c2664b]/10 text-[#c2664b] border-[#c2664b]/25" },
  FUEL:           { label: "Fuel",              color: "#5c6b73", chip: "bg-[#5c6b73]/10 text-[#5c6b73] border-[#5c6b73]/25" },
  MAINTENANCE:    { label: "Maintenance",       color: "#8a9a94", chip: "bg-[#8a9a94]/10 text-[#6b7f78] border-[#8a9a94]/25" },
  OTHER:          { label: "Other",             color: "#a8a29e", chip: "bg-secondary text-muted-foreground border-border" },
};
const categoryMeta = (c: string) => CATEGORY_META[c] || CATEGORY_META.OTHER;

const MONTH_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const monthLabel = (ym: string) => {
  const [y, m] = ym.split("-");
  const idx = Number(m) - 1;
  return idx >= 0 && idx < 12 ? `${MONTH_SHORT[idx]} ${y}` : ym;
};

const HEAD_TYPE_MAP = (name: string): Fee["type"] => {
  const n = name.toLowerCase();
  if (n.includes("admission")) return "Admission";
  if (n.includes("tuition")) return "Tuition";
  if (n.includes("exam") || n.includes("examination")) return "Exam";
  if (n.includes("hostel")) return "Hostel";
  if (n.includes("transport")) return "Transport";
  return "Other";
};
const FEE_TYPES: Fee["type"][] = ["Admission", "Tuition", "Exam", "Hostel", "Transport", "Other"];

interface ExpenseStats { total: number; thisMonth: number; count: number; byCategory: { category: string; amount: number }[] }
type Totals = { collected: number; pending: number; overdue: number; count: number };

export default function FinancePage() {
  const reduced = useReducedMotion();

  // ---- data ----
  const [role, setRole] = useState<Role | null>(null);
  const [fees, setFees] = useState<Fee[] | null>(null);
  const [totals, setTotals] = useState<Totals | null>(null);
  const [expenses, setExpenses] = useState<Expense[] | null>(null);
  const [expStats, setExpStats] = useState<ExpenseStats | null>(null);
  const [erpSync, setErpSync] = useState<ErpSyncState | null>(null);
  const [heads, setHeads] = useState<FeeHead[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [syncing, setSyncing] = useState(false);

  // ---- ledger filters (client-side over the full real list) ----
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("all");
  const [type, setType] = useState("all");
  const [month, setMonth] = useState("all");
  const [program, setProgram] = useState("all");

  // ---- dialogs ----
  const [newOpen, setNewOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [expOpen, setExpOpen] = useState(false);
  const [confirmDel, setConfirmDel] = useState<{ kind: "fee" | "expense"; id: string; label: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [nf, setNf] = useState({ studentId: "", headId: "", title: "Tuition Fee", type: "Tuition", amount: "", discount: "", dueDate: "" });
  const [ef, setEf] = useState<{ id: string; title: string; type: Fee["type"]; amount: string; discount: string; month: string; dueDate: string } | null>(null);
  const [ne, setNe] = useState({ category: "MISCELLANEOUS", itemName: "", amount: "", note: "", spentOn: todayISO() });

  const canManage = !!role && role !== "STUDENT" && role !== "PARENT";
  const canPostExpense = role === "SUPREME_MD" || role === "ACCOUNTS" || role === "HR";
  const canCreateFee = role === "SUPREME_MD" || role === "ACCOUNTS";
  const isMD = role === "SUPREME_MD";

  // ---- loaders ----
  const loadFees = useCallback(() => {
    fetch("/api/fees").then(r => r.json()).then(d => { setFees(d.fees || []); setTotals(d.totals || null); }).catch(() => setFees([]));
  }, []);
  const loadExpenses = useCallback(() => {
    fetch("/api/expenses").then(r => (r.ok ? r.json() : { expenses: [], stats: null })).then(d => { setExpenses(d.expenses || []); setExpStats(d.stats || null); }).catch(() => setExpenses([]));
  }, []);
  const loadSync = useCallback(() => {
    fetch("/api/erp/sync").then(r => (r.ok ? r.json() : null)).then(d => setErpSync(d?.erpSync || null)).catch(() => {});
  }, []);

  useEffect(() => {
    fetch("/api/auth/me").then(r => r.json()).then(d => setRole(d.user?.role ?? null)).catch(() => setRole(null));
    loadFees();
    loadSync();
  }, [loadFees, loadSync]);

  useEffect(() => {
    if (!role) return;
    if (canManage) loadExpenses();
    else setExpenses([]);
  }, [role, canManage, loadExpenses]);

  // heads for the fee-head autofill (active only) — management only
  useEffect(() => {
    if (!canManage) return;
    fetch("/api/heads").then(r => r.json()).then(d => setHeads((d.heads || []).filter((h: FeeHead) => h.active))).catch(() => {});
  }, [canManage]);

  // students fetched lazily when the new-fee dialog opens
  useEffect(() => {
    if (!newOpen || students.length) return;
    fetch("/api/students").then(r => r.json()).then(d => setStudents(d.students || [])).catch(() => {});
  }, [newOpen, students.length]);

  async function syncNow() {
    setSyncing(true);
    try {
      const res = await fetch("/api/erp/sync", { method: "POST" });
      const d = await res.json();
      if (!res.ok || !d.ok) throw new Error(d.error || "Could not reach the Phin-ERP vault");
      const parts = [
        `${d.newFees} new fee ${d.newFees === 1 ? "entry" : "entries"}`,
        `${d.newExpenses} new expense${d.newExpenses === 1 ? "" : "s"}`,
      ];
      if (d.newStudents) parts.push(`${d.newStudents} new student${d.newStudents === 1 ? "" : "s"}`);
      toast.success(`Phin-ERP synced — ${parts.join(", ")}`);
      loadFees(); loadExpenses(); loadSync();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not reach the Phin-ERP vault");
    }
    setSyncing(false);
  }

  // ---- ledger derived ----
  const monthOptions = useMemo(() => [...new Set((fees || []).map(f => f.month))].filter(Boolean).sort().reverse(), [fees]);
  const programOptions = useMemo(() => [...new Set((fees || []).map(f => f.program))].filter(Boolean).sort(), [fees]);
  const filtered = useMemo(() => (fees || []).filter(f =>
    (status === "all" || f.status === status) &&
    (type === "all" || f.type === type) &&
    (month === "all" || f.month === month) &&
    (program === "all" || f.program === program) &&
    (!q || [f.studentName, f.rollNo, f.title, f.receiptNo || ""].join(" ").toLowerCase().includes(q.toLowerCase())),
  ), [fees, status, type, month, program, q]);

  const expTotal = expStats?.total || 0;
  const net = (totals?.collected || 0) - expTotal;

  // ---- cashflow: real records, last 6 months ----
  const cashflow = useMemo(() => {
    const out: { key: string; label: string; income: number; expenses: number }[] = [];
    const base = new Date();
    for (let i = 5; i >= 0; i--) {
      const d = new Date(base.getFullYear(), base.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      const income = (fees || []).filter(f => f.status === "PAID" && (f.paidAt || "").slice(0, 7) === key).reduce((a, f) => a + f.amount - f.discount, 0);
      const spent = (expenses || []).filter(e => (e.spentOn || "").slice(0, 7) === key).reduce((a, e) => a + e.amount, 0);
      out.push({ key, label: monthLabel(key), income, expenses: spent });
    }
    return out;
  }, [fees, expenses]);
  const cfIncome = cashflow.reduce((a, m) => a + m.income, 0);
  const cfExpenses = cashflow.reduce((a, m) => a + m.expenses, 0);
  const cfNet = cfIncome - cfExpenses;

  // ---- expense donut data ----
  const donut = useMemo(() => (expStats?.byCategory || []).map(c => ({
    name: categoryMeta(c.category).label,
    value: c.amount,
    color: categoryMeta(c.category).color,
  })), [expStats]);

  // ---- actions ----
  async function createFee() {
    if (!nf.studentId || !nf.amount) { toast.error("Pick a student and enter the amount"); return; }
    setSaving(true);
    try {
      const res = await fetch("/api/fees", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...nf, headId: nf.headId || undefined, amount: Number(nf.amount), discount: Number(nf.discount) || 0 }) });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error);
      toast.success(`Fee entry created for ${d.fee.studentName} — voucher ready`);
      setNewOpen(false);
      setNf({ studentId: "", headId: "", title: "Tuition Fee", type: "Tuition", amount: "", discount: "", dueDate: "" });
      loadFees();
    } catch (e) { toast.error(e instanceof Error ? e.message : "Failed"); }
    setSaving(false);
  }

  async function saveEdit() {
    if (!ef) return;
    if (!ef.amount) { toast.error("Amount is required"); return; }
    setSaving(true);
    try {
      const res = await fetch(`/api/fees/${ef.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ title: ef.title, type: ef.type, amount: Number(ef.amount), discount: Number(ef.discount) || 0, month: ef.month, dueDate: ef.dueDate }) });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error);
      toast.success("Fee entry updated");
      setEditOpen(false);
      loadFees();
    } catch (e) { toast.error(e instanceof Error ? e.message : "Failed"); }
    setSaving(false);
  }

  async function markPaid(f: Fee) {
    const res = await fetch(`/api/fees/${f.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "pay", method: "Cash" }) });
    if (res.ok) { toast.success(`Payment posted for ${f.studentName} — receipt ready`); loadFees(); }
    else toast.error("Failed to post payment");
  }

  async function doDelete() {
    if (!confirmDel) return;
    const { kind, id, label } = confirmDel;
    const res = await fetch(`/api/${kind === "fee" ? "fees" : "expenses"}/${id}`, { method: "DELETE" });
    const d = await res.json().catch(() => ({}));
    if (res.ok) { toast.success(`${kind === "fee" ? "Fee entry" : "Expense"} removed — ${label}`); setConfirmDel(null); if (kind === "fee") loadFees(); else loadExpenses(); }
    else toast.error(d.error || "Delete failed");
  }

  async function createExpense() {
    if (!ne.itemName.trim()) { toast.error("Item name is required"); return; }
    if (!ne.amount || Number(ne.amount) <= 0) { toast.error("Amount must be greater than 0"); return; }
    setSaving(true);
    try {
      const res = await fetch("/api/expenses", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ category: ne.category, itemName: ne.itemName.trim(), amount: Number(ne.amount), note: ne.note.trim() || undefined, spentOn: ne.spentOn }) });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error);
      toast.success(`Expense recorded — ${pkrFull(Number(ne.amount))} ${categoryMeta(ne.category).label.toLowerCase()}`);
      setExpOpen(false);
      setNe({ category: ne.category, itemName: "", amount: "", note: "", spentOn: todayISO() });
      loadExpenses();
    } catch (e) { toast.error(e instanceof Error ? e.message : "Failed"); }
    setSaving(false);
  }

  function pdf(f: Fee) {
    window.open(`/api/fees/${f.id}/pdf?type=${f.status === "PAID" ? "receipt" : "voucher"}`, "_blank");
  }

  const filtersActive = status !== "all" || type !== "all" || month !== "all" || program !== "all" || !!q;

  return (
    <PageFade>
      <ModuleHeader title="Fees & Finance" sub="The institute's money — every rupee synced live from the Phin-ERP vault.">
        {canManage && (
          <div className="flex items-center gap-2 rounded-full border border-primary/20 bg-primary/5 py-1 pl-3 pr-1.5">
            <Landmark size={13} className="text-primary" aria-hidden />
            <span className="text-[11.5px] font-bold text-primary">Live from Phin-ERP</span>
            <span className="text-[11px] text-muted-foreground">
              · synced {erpSync?.lastSyncAt ? timeAgo(erpSync.lastSyncAt) : "—"}
            </span>
            <Button variant="ghost" size="sm" onClick={syncNow} disabled={syncing}
              className="h-7 rounded-full px-2.5 text-[11px] font-bold text-primary hover:bg-primary/10" aria-label="Sync now from Phin-ERP">
              <RefreshCw size={12} className={cn("mr-1", syncing && "motion-safe:animate-spin")} aria-hidden />
              {syncing ? "Syncing…" : "Sync now"}
            </Button>
          </div>
        )}
        {canCreateFee && (
          <Button onClick={() => setNewOpen(true)} className="rounded-xl bg-primary text-primary-foreground hover:bg-primary/90">
            <Plus size={15} className="mr-1.5" aria-hidden /> New fee entry
          </Button>
        )}
      </ModuleHeader>

      {/* ---- stat overview ---- */}
      <div className={cn("mb-5 grid gap-3", canManage ? "sm:grid-cols-2 xl:grid-cols-5" : "sm:grid-cols-3")}>
        <StatCard icon={ArrowDownToLine} label="Collected" value={pkr(totals?.collected || 0)}
          hint={totals ? `${totals.count} entr${totals.count === 1 ? "y" : "ies"} in ledger` : undefined} tone="pine" />
        <StatCard icon={Wallet} label="Pending" value={pkr(totals?.pending || 0)} tone="gold" delay={0.04} />
        <StatCard icon={ReceiptText} label="Overdue" value={pkr(totals?.overdue || 0)} tone="rose" delay={0.08} />
        {canManage && (
          <>
            <StatCard icon={ArrowUpFromLine} label="Expenses" value={pkr(expTotal)}
              hint={expStats ? `${pkr(expStats.thisMonth)} this month` : undefined} tone="slate" delay={0.12} />
            <StatCard icon={TrendingUp} label="Net position" value={pkr(net)}
              hint="Collected − expenses" tone={net >= 0 ? "pine" : "rose"} delay={0.16} />
          </>
        )}
      </div>

      <Tabs defaultValue="ledger">
        <TabsList className="mb-4 rounded-xl bg-secondary p-1">
          <TabsTrigger value="ledger" className="rounded-lg text-[12.5px] font-semibold">Ledger</TabsTrigger>
          {canManage && <TabsTrigger value="expenses" className="rounded-lg text-[12.5px] font-semibold">Expenses</TabsTrigger>}
          <TabsTrigger value="cashflow" className="rounded-lg text-[12.5px] font-semibold">Cashflow</TabsTrigger>
        </TabsList>

        {/* ================= LEDGER ================= */}
        <TabsContent value="ledger" className="space-y-4">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative min-w-[210px] flex-1 sm:max-w-xs">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" aria-hidden />
              <Input value={q} onChange={e => setQ(e.target.value)} placeholder="Search name, token, receipt…" aria-label="Search fees" className="h-10 rounded-xl bg-card pl-9" />
            </div>
            <Select value={status} onValueChange={setStatus}>
              <SelectTrigger className="h-10 w-[136px] rounded-xl bg-card" aria-label="Status filter"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All statuses</SelectItem>
                <SelectItem value="PAID">Paid</SelectItem>
                <SelectItem value="PENDING">Pending</SelectItem>
                <SelectItem value="OVERDUE">Overdue</SelectItem>
              </SelectContent>
            </Select>
            <Select value={type} onValueChange={setType}>
              <SelectTrigger className="h-10 w-[132px] rounded-xl bg-card" aria-label="Fee type filter"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All types</SelectItem>
                {FEE_TYPES.map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}
              </SelectContent>
            </Select>
            <Select value={month} onValueChange={setMonth}>
              <SelectTrigger className="h-10 w-[140px] rounded-xl bg-card" aria-label="Month filter"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All months</SelectItem>
                {monthOptions.map(m => <SelectItem key={m} value={m}>{monthLabel(m)}</SelectItem>)}
              </SelectContent>
            </Select>
            <Select value={program} onValueChange={setProgram}>
              <SelectTrigger className="h-10 w-[200px] rounded-xl bg-card" aria-label="Program filter"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All programs</SelectItem>
                {programOptions.map(p => <SelectItem key={p} value={p} className="text-[12px]">{p}</SelectItem>)}
              </SelectContent>
            </Select>
            {filtersActive && (
              <Button variant="ghost" size="sm" onClick={() => { setQ(""); setStatus("all"); setType("all"); setMonth("all"); setProgram("all"); }}
                className="h-9 rounded-xl text-[11.5px] text-muted-foreground" aria-label="Clear all filters">
                <Filter size={12} className="mr-1" aria-hidden /> Clear
              </Button>
            )}
          </div>

          {fees === null ? (
            <div className="space-y-2 rounded-2xl border border-border/70 bg-card p-4">
              {Array.from({ length: 6 }).map((_, i) => <div key={i} className="h-9 animate-pulse rounded-lg bg-muted" style={{ opacity: 1 - i * 0.12 }} />)}
            </div>
          ) : filtered.length === 0 ? (
            fees.length === 0
              ? <EmptyState icon={Wallet} title="No fee records yet" sub="Hit “Sync now” to pull the live Phin-ERP vault, or create a fee entry." />
              : <EmptyState icon={Search} title="No entries match the filters" sub="Loosen the search or clear the filters to see the full ledger." />
          ) : (
            <div className="overflow-hidden rounded-2xl border border-border/70 bg-card">
              <ScrollArea className="h-[54vh]">
                <Table>
                  <TableHeader className="sticky top-0 z-10 bg-card shadow-[0_1px_0_0_var(--border)]">
                    <TableRow>
                      <TableHead>Receipt / Token</TableHead>
                      <TableHead>Student</TableHead>
                      <TableHead className="hidden lg:table-cell">Program</TableHead>
                      <TableHead className="hidden md:table-cell">Fee head</TableHead>
                      <TableHead className="hidden sm:table-cell">Type</TableHead>
                      <TableHead className="text-right">Amount</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="hidden xl:table-cell">Method</TableHead>
                      <TableHead className="hidden sm:table-cell">Date</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filtered.map(f => {
                      const erp = f.source === "ERP";
                      return (
                        <TableRow key={f.id} className="group">
                          <TableCell>
                            {f.receiptNo ? (
                              <button type="button" onClick={() => pdf(f)}
                                title={f.status === "PAID" ? "Open receipt PDF" : "Open voucher PDF"}
                                className="font-mono text-[11px] font-semibold text-primary underline-offset-2 hover:underline">
                                {f.receiptNo}
                              </button>
                            ) : (
                              <span className="text-[11px] text-muted-foreground">—</span>
                            )}
                            {erp && (
                              <span title="Synced — manage in Phin-ERP"
                                className="ml-1.5 inline-flex items-center rounded border border-primary/20 bg-primary/10 px-1 py-px align-middle text-[8.5px] font-bold tracking-wider text-primary">
                                ERP
                              </span>
                            )}
                          </TableCell>
                          <TableCell>
                            <p className="text-[13px] font-semibold leading-tight">{f.studentName}</p>
                            <p className="font-mono text-[10px] text-muted-foreground">{f.rollNo}</p>
                          </TableCell>
                          <TableCell className="hidden max-w-[170px] truncate text-[12px] text-muted-foreground lg:table-cell">{f.program}</TableCell>
                          <TableCell className="hidden max-w-[150px] truncate text-[12px] md:table-cell">{f.title}</TableCell>
                          <TableCell className="hidden sm:table-cell">
                            <span className="rounded-md border border-border bg-secondary px-1.5 py-0.5 text-[10px] font-semibold text-muted-foreground">{f.type}</span>
                          </TableCell>
                          <TableCell className="text-right">
                            <p className="whitespace-nowrap text-[13px] font-bold tabular-nums">{pkrFull(f.amount - f.discount)}</p>
                            {f.discount > 0 && <p className="whitespace-nowrap text-[10px] tabular-nums text-gold">{pkr(f.discount)} concession</p>}
                          </TableCell>
                          <TableCell><StatusChip status={f.status} /></TableCell>
                          <TableCell className="hidden text-[11.5px] text-muted-foreground xl:table-cell">{f.status === "PAID" ? f.method || "—" : "—"}</TableCell>
                          <TableCell className="hidden whitespace-nowrap text-[11.5px] text-muted-foreground sm:table-cell">
                            {f.paidAt ? fmtDate(f.paidAt) : <span>Due {fmtDate(f.dueDate)}</span>}
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="flex items-center justify-end gap-1">
                              <a href={`/api/fees/${f.id}/pdf?type=voucher`} target="_blank" rel="noreferrer" aria-label={`Voucher PDF for ${f.studentName}`} title="Voucher PDF"
                                className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-border bg-card text-muted-foreground transition hover:border-primary/30 hover:text-primary">
                                <FileDown size={12.5} aria-hidden />
                              </a>
                              {f.status === "PAID" && (
                                <a href={`/api/fees/${f.id}/pdf?type=receipt`} target="_blank" rel="noreferrer" aria-label={`Receipt PDF for ${f.studentName}`} title="Receipt PDF"
                                  className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-border bg-card text-muted-foreground transition hover:border-primary/30 hover:text-primary">
                                  <ReceiptText size={12.5} aria-hidden />
                                </a>
                              )}
                              {erp ? (
                                <span title="Synced — manage in Phin-ERP" className="ml-0.5 inline-flex h-7 w-7 items-center justify-center rounded-lg text-muted-foreground/60" aria-label="ERP-synced record, managed in Phin-ERP">
                                  <Lock size={12} aria-hidden />
                                </span>
                              ) : (
                                canCreateFee && (
                                  <>
                                    {f.status !== "PAID" && (
                                      <Button size="sm" onClick={() => markPaid(f)} aria-label={`Post payment for ${f.studentName}`} title="Post payment (cash)"
                                        className="h-7 rounded-lg bg-primary px-2 text-[10.5px] font-bold text-primary-foreground hover:bg-primary/90">
                                        <BadgeCheck size={12} className="mr-0.5" aria-hidden /> Post
                                      </Button>
                                    )}
                                    <Button variant="outline" size="sm" onClick={() => { setEf({ id: f.id, title: f.title, type: f.type, amount: String(f.amount), discount: String(f.discount || ""), month: f.month, dueDate: f.dueDate }); setEditOpen(true); }}
                                      aria-label={`Edit fee entry for ${f.studentName}`} title="Edit entry"
                                      className="h-7 w-7 rounded-lg p-0 text-muted-foreground hover:text-primary">
                                      <Pencil size={12} aria-hidden />
                                    </Button>
                                    {isMD && (
                                      <Button variant="outline" size="sm" onClick={() => setConfirmDel({ kind: "fee", id: f.id, label: `${f.title} · ${f.studentName}` })}
                                        aria-label={`Delete fee entry for ${f.studentName}`} title="Delete entry"
                                        className="h-7 w-7 rounded-lg border-destructive/25 p-0 text-destructive/80 hover:bg-destructive/10 hover:text-destructive">
                                        <Trash2 size={12} aria-hidden />
                                      </Button>
                                    )}
                                  </>
                                )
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
          {fees !== null && fees.length > 0 && (
            <p className="text-[11px] text-muted-foreground">
              Showing {filtered.length} of {fees.length} real ledger entries
              {erpSync?.lastSyncAt ? <> · last ERP pull {timeAgo(erpSync.lastSyncAt)} ({erpSync.entriesSynced} income entries, {pkr(erpSync.incomeTotal)} vault total)</> : null}
            </p>
          )}
        </TabsContent>

        {/* ================= EXPENSES ================= */}
        {canManage && (
          <TabsContent value="expenses" className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-3">
              <StatCard icon={ArrowUpFromLine} label="Total spent" value={pkr(expStats?.total || 0)} hint={`${expStats?.count ?? 0} entries`} tone="slate" />
              <StatCard icon={CalendarDays} label="This month" value={pkr(expStats?.thisMonth || 0)} tone="gold" delay={0.05} />
              <StatCard icon={PieChartIcon} label="Biggest category" value={expStats?.byCategory[0] ? categoryMeta(expStats.byCategory[0].category).label : "—"}
                hint={expStats?.byCategory[0] ? pkr(expStats.byCategory[0].amount) : undefined} tone="pine" delay={0.1} />
            </div>

            <div className="grid gap-4 lg:grid-cols-5">
              {/* category donut */}
              <div className="rounded-2xl border border-border/70 bg-card p-5 lg:col-span-2">
                <h3 className="text-[14px] font-bold">Category distribution</h3>
                <p className="text-[11.5px] text-muted-foreground">Where the money goes — real spends only</p>
                {donut.length === 0 ? (
                  <div className="mt-4"><EmptyState icon={PieChartIcon} title="No spends recorded" sub="Add an expense or sync the ERP vault." /></div>
                ) : (
                  <>
                    <div className="mt-2 h-44">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie data={donut} dataKey="value" nameKey="name" innerRadius="56%" outerRadius="84%" paddingAngle={2} strokeWidth={0} isAnimationActive={!reduced}>
                            {donut.map(d => <Cell key={d.name} fill={d.color} />)}
                          </Pie>
                          <Tooltip contentStyle={{ borderRadius: 12, border: "1px solid #e4e6e0", fontSize: 12 }} formatter={(v: number) => pkrFull(v)} />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                    <div className="mt-2 space-y-1.5">
                      {donut.map(d => (
                        <div key={d.name} className="flex items-center justify-between text-[12px]">
                          <span className="flex items-center gap-2 text-muted-foreground">
                            <span className="h-2 w-2 rounded-full" style={{ background: d.color }} aria-hidden />{d.name}
                          </span>
                          <span className="font-semibold tabular-nums">{pkr(d.value)} · {expStats?.total ? Math.round((d.value / expStats.total) * 100) : 0}%</span>
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </div>

              {/* expense table */}
              <div className="lg:col-span-3">
                <div className="mb-3 flex items-center justify-between">
                  <Badge variant="outline" className="border-primary/25 text-primary"><ArrowUpFromLine size={11} className="mr-1" aria-hidden />{expenses?.length ?? 0} entries</Badge>
                  {canPostExpense && (
                    <Button onClick={() => setExpOpen(true)} className="rounded-xl bg-primary text-primary-foreground hover:bg-primary/90">
                      <Plus size={14} className="mr-1.5" aria-hidden /> Add expense
                    </Button>
                  )}
                </div>
                {expenses === null ? (
                  <div className="space-y-2 rounded-2xl border border-border/70 bg-card p-4">
                    {Array.from({ length: 5 }).map((_, i) => <div key={i} className="h-9 animate-pulse rounded-lg bg-muted" />)}
                  </div>
                ) : expenses.length === 0 ? (
                  <EmptyState icon={ArrowUpFromLine} title="No expenses recorded" sub="Record a spend or pull the ERP vault to populate the expense ledger." />
                ) : (
                  <div className="overflow-hidden rounded-2xl border border-border/70 bg-card">
                    <ScrollArea className="h-[46vh]">
                      <Table>
                        <TableHeader className="sticky top-0 z-10 bg-card shadow-[0_1px_0_0_var(--border)]">
                          <TableRow>
                            <TableHead>Category</TableHead>
                            <TableHead>Item</TableHead>
                            <TableHead className="text-right">Amount</TableHead>
                            <TableHead className="hidden sm:table-cell">Date</TableHead>
                            <TableHead>Source</TableHead>
                            {canPostExpense && <TableHead className="text-right">Actions</TableHead>}
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {expenses.map(e => {
                            const meta = categoryMeta(e.category);
                            const erp = e.source === "ERP";
                            return (
                              <TableRow key={e.id}>
                                <TableCell>
                                  <span className={cn("inline-flex items-center whitespace-nowrap rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide", meta.chip)}>{meta.label}</span>
                                </TableCell>
                                <TableCell>
                                  <p className="text-[13px] font-semibold">{e.itemName}</p>
                                  {e.note && <p className="max-w-[240px] truncate text-[11px] text-muted-foreground" title={e.note}>{e.note}</p>}
                                </TableCell>
                                <TableCell className="whitespace-nowrap text-right text-[13px] font-bold tabular-nums">{pkrFull(e.amount)}</TableCell>
                                <TableCell className="hidden whitespace-nowrap text-[11.5px] text-muted-foreground sm:table-cell">{fmtDate(e.spentOn)}</TableCell>
                                <TableCell>
                                  {erp ? (
                                    <span title="Synced — manage in Phin-ERP" className="inline-flex items-center rounded border border-primary/20 bg-primary/10 px-1.5 py-0.5 text-[9px] font-bold tracking-wider text-primary">ERP</span>
                                  ) : (
                                    <Badge variant="outline" className="text-[9px] text-muted-foreground">CMS</Badge>
                                  )}
                                </TableCell>
                                {canPostExpense && (
                                  <TableCell className="text-right">
                                    {erp ? (
                                      <span title="Synced — manage in Phin-ERP" className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-muted-foreground/60" aria-label="ERP-synced expense, managed in Phin-ERP">
                                        <Lock size={12} aria-hidden />
                                      </span>
                                    ) : (
                                      <Button variant="outline" size="sm" onClick={() => setConfirmDel({ kind: "expense", id: e.id, label: `${e.itemName} · ${pkrFull(e.amount)}` })}
                                        aria-label={`Delete expense ${e.itemName}`} title="Delete expense"
                                        className="h-7 w-7 rounded-lg border-destructive/25 p-0 text-destructive/80 hover:bg-destructive/10 hover:text-destructive">
                                        <Trash2 size={12} aria-hidden />
                                      </Button>
                                    )}
                                  </TableCell>
                                )}
                              </TableRow>
                            );
                          })}
                        </TableBody>
                      </Table>
                    </ScrollArea>
                  </div>
                )}
              </div>
            </div>
          </TabsContent>
        )}

        {/* ================= CASHFLOW ================= */}
        <TabsContent value="cashflow" className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <StatCard icon={ArrowDownToLine} label="Income · 6 mo" value={pkr(cfIncome)} hint="Fees received (PAID)" tone="pine" />
            <StatCard icon={ArrowUpFromLine} label="Expenses · 6 mo" value={pkr(cfExpenses)} hint="Real spends recorded" tone="slate" delay={0.05} />
            <StatCard icon={TrendingUp} label="Net position" value={pkr(cfNet)} hint="Income − expenses" tone={cfNet >= 0 ? "pine" : "rose"} delay={0.1} />
          </div>

          <div className="rounded-2xl border border-border/70 bg-card p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-[14.5px] font-bold">Cashflow — last 6 months</h3>
                <p className="text-[11.5px] text-muted-foreground">Fee collections by paid month vs expenses by spend date · computed from real records</p>
              </div>
              <Badge variant="outline" className="border-primary/25 text-primary">
                <span className="mr-1 inline-block h-2 w-2 rounded-full bg-primary" aria-hidden />Income
                <span className="mx-2 inline-block h-2 w-2 rounded-full bg-[#a8a29e]" aria-hidden />Expenses
              </Badge>
            </div>
            {fees === null || (expenses === null && canManage) ? (
              <div className="h-64 animate-pulse rounded-xl bg-muted" />
            ) : cfIncome === 0 && cfExpenses === 0 ? (
              <EmptyState icon={TrendingUp} title="No movement in the last 6 months" sub="Sync the ERP vault or record entries to see the cashflow." />
            ) : (
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={cashflow} margin={{ top: 8, right: 8, left: -6, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e4e6e0" vertical={false} />
                    <XAxis dataKey="label" tick={{ fontSize: 10.5, fill: "#5d6660" }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 10.5, fill: "#5d6660" }} axisLine={false} tickLine={false}
                      tickFormatter={(v: number) => (v >= 100000 ? `${(v / 100000).toFixed(1).replace(/\.0$/, "")}L` : v >= 1000 ? `${Math.round(v / 1000)}k` : String(v))} />
                    <Tooltip
                      cursor={{ fill: "rgba(13,92,70,0.05)" }}
                      contentStyle={{ borderRadius: 12, border: "1px solid #e4e6e0", fontSize: 12, boxShadow: "0 8px 24px -12px rgba(0,0,0,0.2)" }}
                      formatter={(v: number) => pkrFull(v)}
                    />
                    <Legend iconType="circle" iconSize={7} formatter={(value: string) => <span style={{ fontSize: 10.5, color: "#5d6660" }}>{value}</span>} />
                    <Bar dataKey="income" name="Income (fees)" fill="#0d5c46" radius={[4, 4, 0, 0]} maxBarSize={34} isAnimationActive={!reduced} />
                    <Bar dataKey="expenses" name="Expenses" fill="#a8a29e" radius={[4, 4, 0, 0]} maxBarSize={34} isAnimationActive={!reduced} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
            <p className="mt-3 border-t border-border/60 pt-2.5 text-[12px] text-muted-foreground">
              Net position over the window:{" "}
              <span className={cn("font-bold tabular-nums", cfNet >= 0 ? "text-primary" : "text-destructive")}>{pkrFull(cfNet)}</span>
              {" "}· {pkrFull(cfIncome)} in, {pkrFull(cfExpenses)} out.
            </p>
          </div>
        </TabsContent>
      </Tabs>

      {/* ================= new fee dialog ================= */}
      <Dialog open={newOpen} onOpenChange={setNewOpen}>
        <DialogContent className="max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle className="font-serif text-[18px]">New fee entry</DialogTitle>
            <DialogDescription>A CMS entry — a payment voucher PDF is generated instantly. ERP entries come from the vault, not from here.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-3.5">
            <div className="space-y-1"><Label>Student *</Label>
              <Select value={nf.studentId} onValueChange={v => setNf({ ...nf, studentId: v })}>
                <SelectTrigger className="rounded-xl"><SelectValue placeholder="Select student" /></SelectTrigger>
                <SelectContent className="max-h-72">
                  {students.map(s => <SelectItem key={s.id} value={s.id}>{s.name} — {s.rollNo}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1"><Label>Fee head</Label>
              <Select value={nf.headId} onValueChange={v => {
                const head = heads.find(h => h.id === v);
                if (head) setNf({ ...nf, headId: head.id, title: head.name, type: HEAD_TYPE_MAP(head.name), amount: head.defaultAmount ? String(head.defaultAmount) : nf.amount });
                else setNf({ ...nf, headId: "" });
              }}>
                <SelectTrigger className="rounded-xl"><SelectValue placeholder="Custom — pick from the chart (optional)" /></SelectTrigger>
                <SelectContent className="max-h-64">
                  {heads.map(h => <SelectItem key={h.id} value={h.id}>{h.code} · {h.name}{h.defaultAmount ? ` — ${pkrFull(h.defaultAmount)}` : ""}</SelectItem>)}
                  <SelectItem value="custom">Custom (no head)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1"><Label htmlFor="nf-title">Title</Label>
                <Input id="nf-title" value={nf.title} onChange={e => setNf({ ...nf, title: e.target.value })} className="rounded-xl" /></div>
              <div className="space-y-1"><Label>Type</Label>
                <Select value={nf.type} onValueChange={v => setNf({ ...nf, type: v })}>
                  <SelectTrigger className="rounded-xl"><SelectValue /></SelectTrigger>
                  <SelectContent>{FEE_TYPES.map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-1"><Label htmlFor="nf-amount">Amount (PKR) *</Label>
                <Input id="nf-amount" type="number" value={nf.amount} onChange={e => setNf({ ...nf, amount: e.target.value })} className="rounded-xl" /></div>
              <div className="space-y-1"><Label htmlFor="nf-disc">Discount</Label>
                <Input id="nf-disc" type="number" value={nf.discount} onChange={e => setNf({ ...nf, discount: e.target.value })} className="rounded-xl" /></div>
            </div>
            <div className="space-y-1"><Label htmlFor="nf-due">Due date</Label>
              <Input id="nf-due" type="date" value={nf.dueDate} onChange={e => setNf({ ...nf, dueDate: e.target.value })} className="rounded-xl" /></div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setNewOpen(false)} className="rounded-xl">Cancel</Button>
            <Button onClick={createFee} disabled={saving} className="rounded-xl bg-primary text-primary-foreground hover:bg-primary/90">{saving ? "Creating…" : "Create & issue voucher"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ================= edit fee dialog (CMS only) ================= */}
      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent className="max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle className="font-serif text-[18px]">Edit fee entry</DialogTitle>
            <DialogDescription>CMS entries only — ERP-synced rows stay untouched.</DialogDescription>
          </DialogHeader>
          {ef && (
            <div className="grid gap-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1"><Label htmlFor="ef-title">Title</Label>
                  <Input id="ef-title" value={ef.title} onChange={e => setEf({ ...ef, title: e.target.value })} className="rounded-xl" /></div>
                <div className="space-y-1"><Label>Type</Label>
                  <Select value={ef.type} onValueChange={v => setEf({ ...ef, type: v as Fee["type"] })}>
                    <SelectTrigger className="rounded-xl"><SelectValue /></SelectTrigger>
                    <SelectContent>{FEE_TYPES.map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <div className="space-y-1"><Label htmlFor="ef-amount">Amount (PKR)</Label>
                  <Input id="ef-amount" type="number" value={ef.amount} onChange={e => setEf({ ...ef, amount: e.target.value })} className="rounded-xl" /></div>
                <div className="space-y-1"><Label htmlFor="ef-disc">Discount</Label>
                  <Input id="ef-disc" type="number" value={ef.discount} onChange={e => setEf({ ...ef, discount: e.target.value })} className="rounded-xl" /></div>
                <div className="space-y-1"><Label htmlFor="ef-month">Billing month</Label>
                  <Input id="ef-month" type="month" value={ef.month} onChange={e => setEf({ ...ef, month: e.target.value })} className="rounded-xl" /></div>
                <div className="space-y-1"><Label htmlFor="ef-due">Due date</Label>
                  <Input id="ef-due" type="date" value={ef.dueDate} onChange={e => setEf({ ...ef, dueDate: e.target.value })} className="rounded-xl" /></div>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditOpen(false)} className="rounded-xl">Cancel</Button>
            <Button onClick={saveEdit} disabled={saving} className="rounded-xl bg-primary text-primary-foreground hover:bg-primary/90">{saving ? "Saving…" : "Save changes"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ================= add expense dialog ================= */}
      <Dialog open={expOpen} onOpenChange={setExpOpen}>
        <DialogContent className="max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle className="font-serif text-[18px]">Add expense</DialogTitle>
            <DialogDescription>Recorded as a CMS entry under the same categories the Phin-ERP vault uses.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-3.5">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1"><Label>Category *</Label>
                <Select value={ne.category} onValueChange={v => setNe({ ...ne, category: v })}>
                  <SelectTrigger className="rounded-xl"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {EXPENSE_CATEGORIES.map(c => <SelectItem key={c} value={c}>{categoryMeta(c).label}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1"><Label htmlFor="ne-amount">Amount (PKR) *</Label>
                <Input id="ne-amount" type="number" min="1" value={ne.amount} onChange={e => setNe({ ...ne, amount: e.target.value })} className="rounded-xl" /></div>
            </div>
            <div className="space-y-1"><Label htmlFor="ne-item">Item *</Label>
              <Input id="ne-item" value={ne.itemName} onChange={e => setNe({ ...ne, itemName: e.target.value })} placeholder="e.g. Paint for reception wall" className="rounded-xl" /></div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1"><Label htmlFor="ne-date">Spent on</Label>
                <Input id="ne-date" type="date" value={ne.spentOn} onChange={e => setNe({ ...ne, spentOn: e.target.value })} className="rounded-xl" /></div>
              <div className="space-y-1"><Label htmlFor="ne-note">Note</Label>
                <Input id="ne-note" value={ne.note} onChange={e => setNe({ ...ne, note: e.target.value })} className="rounded-xl" /></div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setExpOpen(false)} className="rounded-xl">Cancel</Button>
            <Button onClick={createExpense} disabled={saving} className="rounded-xl bg-primary text-primary-foreground hover:bg-primary/90">{saving ? "Recording…" : "Record expense"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ================= delete confirm ================= */}
      <Dialog open={!!confirmDel} onOpenChange={o => !o && setConfirmDel(null)}>
        <DialogContent className="max-w-sm rounded-2xl">
          <DialogHeader>
            <DialogTitle className="font-serif text-[18px]">Remove entry?</DialogTitle>
            <DialogDescription>
              {confirmDel?.kind === "fee" ? "This fee entry will be permanently removed from the ledger." : "This expense will be permanently removed from the ledger."}
            </DialogDescription>
          </DialogHeader>
          {confirmDel && (
            <p className="rounded-xl bg-secondary/70 px-3 py-2 text-[12.5px] font-semibold text-foreground">{confirmDel.label}</p>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmDel(null)} className="rounded-xl">Keep it</Button>
            <Button onClick={doDelete} className="rounded-xl bg-destructive text-white hover:bg-destructive/90">Remove</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PageFade>
  );
}
