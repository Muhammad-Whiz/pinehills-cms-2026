"use client";

// ============================================================
// PINE HILLS CMS 2026 — Dashboard
// Command center: personalized greeting, ERP-pipeline KPIs,
// module interlinking quick actions, real-time feeds.
// ============================================================
import { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, Legend,
} from "recharts";
import {
  Users, Briefcase, CalendarCheck, Wallet, BookOpenCheck, Megaphone,
  TriangleAlert, Pin, Sparkles, ArrowUpRight, ClipboardList, UserPlus,
  Trophy, RefreshCw, Building2, FileBarChart2, CalendarRange, Radio,
  Settings, Landmark, TrendingUp, ArrowDownToLine,
} from "lucide-react";
import { StatCard, PageFade } from "@/components/shell/kit";
import { pkr, pkrFull, timeAgo } from "@/lib/format";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import type { SessionUser } from "@/lib/auth";

interface DashData {
  stats: {
    students: number; totalStudents: number; staff: number; attendanceToday: number;
    attendanceDate: string; collected: number; pending: number; overdue: number;
    payroll: number; programs: number; tests: number; pendingLeaves: number; visitorsToday: number;
    spent: number; net: number; entryTests: number; newAdmissions: number; erpSyncedAt: string | null;
  };
  trend: { date: string; rate: number }[];
  byProgram: { name: string; value: number; color: string }[];
  lowStock: { id: string; item: string; qty: number; minQty: number; unit: string }[];
  announcements: { id: string; title: string; body: string; pinned: boolean; audience: string; createdAt: string }[];
  recentFees: { id: string; studentName: string; amount: number; receiptNo?: string; paidAt?: string; method?: string }[];
  topCandidates: { name: string; percentage: number; ref: string }[];
  portal?: {
    child?: string; program: string; semester: string; attendanceRate: number; feesDue: number;
    recentResults?: { id: string; score: number; total: number; submittedAt: string }[];
    myAnnouncements?: { id: string; title: string; body: string }[];
  };
}

const QUICK_LINKS = [
  { href: "/panel/students?tab=new", label: "New entry", icon: UserPlus, hint: "Admit a student" },
  { href: "/panel/students", label: "Students", icon: Users, hint: "Roll & records" },
  { href: "/panel/exams", label: "AI & Exams", icon: BookOpenCheck, hint: "Entry test live" },
  { href: "/panel/attendance", label: "Attendance", icon: CalendarCheck, hint: "ZKTeco ready" },
  { href: "/panel/finance", label: "Finance", icon: Wallet, hint: "ERP ledger" },
  { href: "/panel/reports", label: "Reports", icon: FileBarChart2, hint: "Sealed PDFs" },
  { href: "/panel/lms", label: "LMS", icon: CalendarRange, hint: "Timetable" },
  { href: "/panel/campus", label: "Campus", icon: Building2, hint: "Operations" },
] as const;

export default function DashboardPage() {
  const [data, setData] = useState<DashData | null>(null);
  const [me, setMe] = useState<SessionUser | null>(null);
  const [insight, setInsight] = useState<string | null>(null);
  const [insightLoading, setInsightLoading] = useState(false);

  useEffect(() => {
    fetch("/api/dashboard").then(r => r.json()).then(setData).catch(() => {});
    fetch("/api/auth/me").then(r => (r.ok ? r.json() : null)).then(d => setMe(d?.user || null)).catch(() => {});
  }, []);

  async function loadInsight() {
    setInsightLoading(true);
    try {
      const r = await fetch("/api/ai/insight");
      const d = await r.json();
      setInsight(d.insight || "AI insight is resting — try again in a moment.");
    } catch { setInsight(null); }
    setInsightLoading(false);
  }

  if (!data) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-9 w-64" />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[...Array(4)].map((_, i) => <Skeleton key={i} className="h-28 rounded-2xl" />)}
        </div>
        <div className="grid gap-4 lg:grid-cols-5">
          <Skeleton className="h-72 rounded-2xl lg:col-span-3" />
          <Skeleton className="h-72 rounded-2xl lg:col-span-2" />
        </div>
      </div>
    );
  }

  const { stats, trend, byProgram, lowStock, announcements, recentFees, portal, topCandidates } = data;
  const isPortal = !!portal;
  const isManagement = !isPortal;
  const firstName = (me?.name || "friend").split(" ")[0];

  return (
    <PageFade>
      {/* greeting banner */}
      <div className="relative mb-6 overflow-hidden rounded-3xl border border-border/60 bg-gradient-to-br from-[#0b3d2e] via-[#0d5c46] to-[#0b3d2e] p-6 text-white sm:p-7">
        <div className="absolute inset-0 bg-grain opacity-60" aria-hidden />
        <div className="relative flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="font-script text-[1.9rem] leading-none text-gold-soft">Good day, {isPortal ? "scholar" : firstName}</p>
            <h2 className="mt-1.5 font-serif text-[19px] font-semibold">Here is the campus, right now.</h2>
            <p className="mt-1 text-[12.5px] text-white/60">
              {stats.programs} KMU-affiliated programs · ledger synced from Phin-ERP
              {stats.erpSyncedAt ? ` · ${timeAgo(stats.erpSyncedAt)}` : ""}
            </p>
          </div>
          <button
            type="button"
            onClick={loadInsight}
            disabled={insightLoading}
            className="group flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-4 py-2.5 text-[12.5px] font-semibold text-white backdrop-blur transition hover:bg-white/18 focus-visible:outline disabled:opacity-60"
          >
            <Sparkles size={14} className="text-gold-soft" aria-hidden />
            {insightLoading ? "Thinking…" : insight ? "Refresh AI insight" : "AI campus insight"}
          </button>
        </div>
        {insight && (
          <div className="relative mt-4 rounded-2xl border border-white/15 bg-black/25 p-4 text-[13px] leading-relaxed text-white/85 backdrop-blur" aria-live="polite">
            <span className="mr-1.5 font-semibold text-gold-soft">AI:</span>{insight}
          </div>
        )}
      </div>

      {/* portal view for students/parents */}
      {isPortal && portal && (
        <div className="mb-6 grid gap-4 sm:grid-cols-3">
          <StatCard icon={CalendarCheck} label="My attendance" value={`${portal.attendanceRate}%`} hint="This semester" tone="pine" delay={0} />
          <StatCard icon={Wallet} label="Fees due" value={pkr(portal.feesDue)} hint="Contact accounts for vouchers" tone={portal.feesDue > 0 ? "rose" : "pine"} delay={0.05} />
          <StatCard icon={BookOpenCheck} label="Program" value={portal.semester} hint={portal.program} tone="gold" delay={0.1} />
          {portal.child && <StatCard icon={Users} label="Ward" value={portal.child} hint="Guardian view" tone="slate" delay={0.15} />}
        </div>
      )}

      {/* KPIs — the real pipeline */}
      {isManagement && (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard icon={Users} label="Enrolled students" value={String(stats.students)} hint={`${stats.totalStudents} total on roll · ${stats.newAdmissions} new admissions`} tone="pine" delay={0} />
          <StatCard icon={Wallet} label="Fees collected" value={pkr(stats.collected)} hint={stats.erpSyncedAt ? `Phin-ERP synced · ${timeAgo(stats.erpSyncedAt)}` : "ERP ledger"} tone="gold" delay={0.05} />
          <StatCard icon={TrendingUp} label="Net position" value={pkr(stats.net)} hint={`${pkr(stats.spent)} spent · ${pkr(stats.pending)} pending`} tone={stats.net >= 0 ? "pine" : "rose"} delay={0.1} />
          <StatCard icon={Trophy} label="Entry-test candidates" value={String(stats.entryTests)} hint={topCandidates[0] ? `Top: ${topCandidates[0].name} · ${topCandidates[0].percentage}%` : "Sync from Entry Test"} tone="slate" delay={0.15} />
        </div>
      )}

      {/* quick actions — everything links with everything */}
      {isManagement && (
        <div className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-4 xl:grid-cols-8" aria-label="Quick module actions">
          {QUICK_LINKS.map(q => (
            <Link
              key={q.href}
              href={q.href}
              className="group flex flex-col items-start gap-1.5 rounded-2xl border border-border/70 bg-card p-3.5 transition-all hover:-translate-y-0.5 hover:border-primary/35 hover:shadow-[0_10px_24px_-14px_rgba(11,61,46,0.4)] focus-visible:outline"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-primary/8 text-primary transition-colors group-hover:bg-primary group-hover:text-primary-foreground" aria-hidden>
                <q.icon size={15} />
              </span>
              <span className="text-[12.5px] font-bold leading-tight">{q.label}</span>
              <span className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">{q.hint}</span>
            </Link>
          ))}
        </div>
      )}

      {/* charts */}
      <div className="mt-5 grid gap-4 lg:grid-cols-5">
        <div className="rounded-2xl border border-border/70 bg-card p-5 lg:col-span-3">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-[14.5px] font-bold">Attendance trend</h3>
              <p className="text-[11.5px] text-muted-foreground">Last 14 campus sessions — present + late rate</p>
            </div>
            {trend.length > 0
              ? <Badge variant="outline" className="border-primary/25 text-primary">Live</Badge>
              : <Badge variant="outline" className="border-border text-muted-foreground">Awaiting first roll</Badge>}
          </div>
          {trend.length > 0 ? (
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={trend} margin={{ top: 4, right: 8, left: -18, bottom: 0 }}>
                  <defs>
                    <linearGradient id="att" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#0d5c46" stopOpacity={0.32} />
                      <stop offset="100%" stopColor="#0d5c46" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e4e6e0" vertical={false} />
                  <XAxis dataKey="date" tick={{ fontSize: 10.5, fill: "#5d6660" }} axisLine={false} tickLine={false} interval="preserveStartEnd" />
                  <YAxis tick={{ fontSize: 10.5, fill: "#5d6660" }} axisLine={false} tickLine={false} domain={[0, 100]} unit="%" />
                  <Tooltip
                    contentStyle={{ borderRadius: 12, border: "1px solid #e4e6e0", fontSize: 12, boxShadow: "0 8px 24px -12px rgba(0,0,0,0.2)" }}
                    formatter={(v: number) => [`${v}%`, "Attendance"]}
                  />
                  <Area type="monotone" dataKey="rate" stroke="#0d5c46" strokeWidth={2.2} fill="url(#att)" dot={false} activeDot={{ r: 4 }} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="flex h-56 flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border bg-background/50 text-center">
              <CalendarCheck size={22} className="text-muted-foreground/50" aria-hidden />
              <p className="text-[12.5px] font-semibold text-foreground/70">No attendance taken yet</p>
              <p className="max-w-[240px] text-[11.5px] text-muted-foreground">Take the first roll — marks appear here as a live trend. ZKTeco punches flow in automatically.</p>
              <Link href="/panel/attendance" className="inline-flex items-center gap-1.5 rounded-full bg-primary px-3.5 py-1.5 text-[11.5px] font-semibold text-primary-foreground transition hover:bg-primary/90 focus-visible:outline">
                Take attendance <ArrowUpRight size={12} aria-hidden />
              </Link>
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-border/70 bg-card p-5 lg:col-span-2">
          <h3 className="text-[14.5px] font-bold">Students by program</h3>
          <p className="text-[11.5px] text-muted-foreground">{stats.totalStudents} on roll · {stats.programs} degree tracks</p>
          <div className="mt-2 h-56">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={byProgram} dataKey="value" nameKey="name" innerRadius="52%" outerRadius="80%" paddingAngle={2} strokeWidth={0}>
                  {byProgram.map(p => <Cell key={p.name} fill={p.color} />)}
                </Pie>
                <Tooltip
                  contentStyle={{ borderRadius: 12, border: "1px solid #e4e6e0", fontSize: 12 }}
                  formatter={(v: number, n: string) => [`${v} students`, n]}
                />
                <Legend
                  layout="horizontal"
                  iconType="circle" iconSize={7}
                  formatter={(value: string) => <span style={{ fontSize: 10.5, color: "#5d6660" }}>{value.replace(" (", " · ").replace(")", "")}</span>}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* feeds */}
      <div className="mt-5 grid gap-4 lg:grid-cols-3">
        {/* entry-test spotlight — module interlink */}
        {isManagement && (
          <div className="rounded-2xl border border-border/70 bg-card p-5">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Trophy size={15} className="text-gold" aria-hidden />
                <h3 className="text-[14px] font-bold">Entry-test merit</h3>
              </div>
              <Link href="/panel/exams" aria-label="Open AI and Exams" className="rounded-full p-1 text-muted-foreground transition hover:bg-secondary hover:text-foreground focus-visible:outline">
                <ArrowUpRight size={14} aria-hidden />
              </Link>
            </div>
            {topCandidates.length > 0 ? (
              <div className="space-y-2.5">
                {topCandidates.map((c, i) => (
                  <div key={c.ref} className="flex items-center gap-3 rounded-xl border border-border/50 bg-background/50 px-3 py-2.5">
                    <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-black ${
                      i === 0 ? "bg-[#b08a2e] text-white" : i === 1 ? "bg-[#9aa3a0] text-white" : "bg-[#b08a5a]/40 text-[#6b4f2a]"
                    }`} aria-hidden>{i + 1}</span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[12.5px] font-semibold">{c.name}</p>
                      <p className="font-mono text-[10px] text-muted-foreground">{c.ref}</p>
                    </div>
                    <span className="shrink-0 text-[13px] font-black text-primary">{c.percentage}%</span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="py-6 text-center text-[12.5px] text-muted-foreground">Sync the Entry Test to see merit</p>
            )}
          </div>
        )}

        <div className="rounded-2xl border border-border/70 bg-card p-5">
          <div className="mb-3 flex items-center gap-2">
            <Megaphone size={15} className="text-primary" aria-hidden />
            <h3 className="text-[14px] font-bold">Announcements</h3>
          </div>
          <div className="max-h-72 space-y-2.5 overflow-y-auto pr-1">
            {announcements.map(a => (
              <div key={a.id} className="rounded-xl border border-border/60 bg-background/60 p-3">
                <div className="flex items-center gap-1.5">
                  {a.pinned && <Pin size={10.5} className="text-gold" aria-hidden />}
                  <p className="truncate text-[12.5px] font-semibold">{a.title}</p>
                </div>
                <p className="mt-1 line-clamp-2 text-[11.5px] leading-snug text-muted-foreground">{a.body}</p>
                <p className="mt-1.5 text-[10px] font-medium uppercase tracking-wider text-muted-foreground/70">
                  {a.audience} · {timeAgo(a.createdAt)}
                </p>
              </div>
            ))}
            {!announcements.length && (
              <div className="flex flex-col items-center gap-2 py-8 text-center">
                <Megaphone size={20} className="text-muted-foreground/40" aria-hidden />
                <p className="text-[12px] text-muted-foreground">No announcements yet</p>
                <Link href="/panel/comms" className="text-[11.5px] font-semibold text-primary hover:underline focus-visible:outline">Publish the first one</Link>
              </div>
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-border/70 bg-card p-5">
          <div className="mb-3 flex items-center gap-2">
            <Wallet size={15} className="text-primary" aria-hidden />
            <h3 className="text-[14px] font-bold">Recent payments</h3>
            <Link href="/panel/finance" aria-label="Open Fees and Finance" className="ml-auto rounded-full p-1 text-muted-foreground transition hover:bg-secondary hover:text-foreground focus-visible:outline">
              <ArrowUpRight size={14} aria-hidden />
            </Link>
          </div>
          <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
            {recentFees.map(f => (
              <div key={f.id} className="flex items-center justify-between rounded-xl border border-border/50 bg-background/50 px-3 py-2.5">
                <div className="min-w-0">
                  <p className="truncate text-[12.5px] font-semibold">{f.studentName}</p>
                  <p className="font-mono text-[10.5px] text-muted-foreground">{f.receiptNo} · {f.paidAt ? timeAgo(f.paidAt) : ""}</p>
                </div>
                <p className="ml-2 shrink-0 text-[12.5px] font-bold text-primary">{pkrFull(f.amount - 0)}</p>
              </div>
            ))}
            {!recentFees.length && <p className="py-8 text-center text-[12.5px] text-muted-foreground">No payments yet</p>}
          </div>
        </div>
      </div>

      {/* brand strip — real campus photography */}
      <div className="mt-6 overflow-hidden rounded-2xl border border-border/60">
        <div className="relative h-28 sm:h-32">
          <Image src="/slides/photo-campus.jpg" alt="Pine Hills Institute nursing students in clinical training" fill className="object-cover" sizes="(max-width: 640px) 100vw, 900px" />
          <div className="absolute inset-0 bg-gradient-to-r from-[#0b3d2e]/90 via-[#0b3d2e]/50 to-transparent" />
          <div className="absolute inset-0 flex items-center justify-between px-6">
            <div>
              <p className="font-script text-[1.7rem] leading-none text-gold-soft">Pine Hills Institute</p>
              <p className="mt-1 text-[12px] text-white/70">Mandian, Abbottabad — KMU affiliated, recognized, digital.</p>
            </div>
            <div className="hidden items-center gap-2 sm:flex">
              <a href="https://phine-erp.vercel.app" target="_blank" rel="noreferrer" className="rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-[11px] font-semibold text-white backdrop-blur transition hover:bg-white/20 focus-visible:outline">
                <Landmark size={11} className="mr-1 inline" aria-hidden />Phin-ERP
              </a>
              <a href="https://pine-hills-entry-test.vercel.app" target="_blank" rel="noreferrer" className="rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-[11px] font-semibold text-white backdrop-blur transition hover:bg-white/20 focus-visible:outline">
                <ArrowDownToLine size={11} className="mr-1 inline" aria-hidden />Entry Test
              </a>
              <Link href="/panel/settings" className="rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-[11px] font-semibold text-white backdrop-blur transition hover:bg-white/20 focus-visible:outline">
                <Settings size={11} className="mr-1 inline" aria-hidden />Settings
              </Link>
            </div>
          </div>
        </div>
      </div>
    </PageFade>
  );
}
