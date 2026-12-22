"use client";

// ============================================================
// PINE HILLS CMS 2026 — Fee Heads
// The chart of fee accounts. Heads mirror the live Phin-ERP
// fee items (Admission Fee, Tuition Fee are the ERP labels —
// vault receipts land against them automatically).
// Create / activate / deactivate heads, watch per-head collection.
// ============================================================
import { useCallback, useEffect, useMemo, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Layers, Plus, Wallet, TrendingUp, Search, Power, CircleSlash, CircleCheck, Landmark, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { ModuleHeader, PageFade, EmptyState, StatCard } from "@/components/shell/kit";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { pkr, pkrFull, timeAgo } from "@/lib/format";
import type { FeeHead } from "@/lib/types";

type HeadWithStats = FeeHead & {
  stats: { entries: number; billed: number; collected: number; pending: number };
};

export default function HeadsPage() {
  const reduced = useReducedMotion();
  const [heads, setHeads] = useState<HeadWithStats[] | null>(null);
  const [erpTitles, setErpTitles] = useState<Set<string>>(new Set());
  const [syncedAt, setSyncedAt] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [nf, setNf] = useState({ name: "", code: "", description: "", defaultAmount: "" });

  const load = useCallback(() => {
    fetch("/api/heads")
      .then(r => r.json())
      .then(d => setHeads(d.heads || []))
      .catch(() => setHeads([]));
    // real ERP titles — which head names actually carry vault receipts
    fetch("/api/fees").then(r => r.json()).then(d => {
      setErpTitles(new Set((d.fees || []).filter((f: { source?: string }) => f.source === "ERP").map((f: { title: string }) => f.title)));
    }).catch(() => {});
    fetch("/api/erp/sync").then(r => (r.ok ? r.json() : null)).then(d => setSyncedAt(d?.erpSync?.lastSyncAt || null)).catch(() => {});
  }, []);
  useEffect(() => { load(); }, [load]);

  async function create() {
    if (!nf.name.trim() || !nf.code.trim()) { toast.error("Name and code are required"); return; }
    setSaving(true);
    try {
      const res = await fetch("/api/heads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...nf, defaultAmount: Number(nf.defaultAmount) || 0 }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "Failed");
      toast.success(`Fee head "${d.head.name}" created`);
      setOpen(false);
      setNf({ name: "", code: "", description: "", defaultAmount: "" });
      load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed");
    }
    setSaving(false);
  }

  async function toggle(h: HeadWithStats) {
    setBusyId(h.id);
    const res = await fetch(`/api/heads/${h.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ active: !h.active }),
    });
    if (res.ok) {
      toast.success(`${h.name} ${h.active ? "deactivated" : "activated"}`);
      load();
    } else toast.error("Update failed");
    setBusyId(null);
  }

  const list = useMemo(() => (heads || []).filter(h =>
    !q || h.name.toLowerCase().includes(q.toLowerCase()) || h.code.toLowerCase().includes(q.toLowerCase()),
  ), [heads, q]);

  const totals = useMemo(() => (heads || []).reduce(
    (a, h) => ({
      entries: a.entries + h.stats.entries,
      collected: a.collected + h.stats.collected,
      pending: a.pending + h.stats.pending,
      active: a.active + (h.active ? 1 : 0),
    }),
    { entries: 0, collected: 0, pending: 0, active: 0 },
  ), [heads]);

  const erpAligned = useMemo(() => (heads || []).filter(h => erpTitles.has(h.name)), [heads, erpTitles]);

  /** collection progress vs expected (default amount × ledger entries) */
  const progressOf = (h: HeadWithStats): { pct: number; target: number } => {
    const target = h.defaultAmount * h.stats.entries;
    const pct = target > 0 ? Math.min(100, Math.round((h.stats.collected / target) * 100)) : h.stats.collected > 0 ? 100 : 0;
    return { pct, target };
  };

  return (
    <PageFade>
      <ModuleHeader title="Fee Heads" sub="The institute's chart of fee accounts — every rupee has a head it answers to.">
        {syncedAt && (
          <div className="flex items-center gap-1.5 rounded-full border border-primary/20 bg-primary/5 px-3 py-1.5 text-[11px] font-semibold text-primary">
            <RefreshCw size={11.5} aria-hidden /> ERP vault · synced {timeAgo(syncedAt)}
          </div>
        )}
        <Button onClick={() => setOpen(true)} className="rounded-xl bg-primary text-primary-foreground hover:bg-primary/90">
          <Plus size={15} className="mr-1.5" aria-hidden /> New fee head
        </Button>
      </ModuleHeader>

      {/* ---- stat header row ---- */}
      <div className="mb-5 grid gap-3 sm:grid-cols-3">
        <StatCard icon={Layers} label="Total heads" value={String(heads?.length ?? 0)}
          hint={heads ? `${totals.active} active · ${heads.length - totals.active} inactive` : undefined} tone="slate" />
        <StatCard icon={CircleCheck} label="Active heads" value={`${totals.active}`} tone="pine" delay={0.05} />
        <StatCard icon={Wallet} label="Collected across heads" value={pkr(totals.collected)}
          hint={totals.pending ? `${pkr(totals.pending)} pending · ${totals.entries} ledger entries` : `${totals.entries} ledger entries`} tone="gold" delay={0.1} />
      </div>

      {/* ---- ERP alignment note ---- */}
      <motion.div
        initial={reduced ? false : { opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35 }}
        className="mb-5 flex flex-col gap-3 rounded-2xl border border-gold/25 bg-gold/5 p-4 sm:flex-row sm:items-start sm:gap-4 sm:p-5"
      >
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-gold/30 bg-gold/10 text-gold">
          <Landmark size={17} aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[13.5px] font-bold text-foreground">ERP alignment — this chart mirrors the Phin-ERP fee items</p>
          <p className="mt-1 text-[12.5px] leading-relaxed text-muted-foreground">
            Every fee head here maps to a named account in the Phin-ERP vault. <span className="font-semibold text-foreground">Admission Fee (ADM)</span> and{" "}
            <span className="font-semibold text-foreground">Tuition Fee (TUI)</span> are the live ERP labels — vault receipts land against them automatically
            and stay immutable in the CMS. Custom heads below serve CMS-issued vouchers and local ledger entries.
          </p>
          {erpAligned.length > 0 && (
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {erpAligned.map(h => (
                <span key={h.id} className="inline-flex items-center gap-1.5 rounded-full border border-primary/20 bg-primary/5 px-2.5 py-1 text-[10.5px] font-bold text-primary">
                  <span className="h-1.5 w-1.5 rounded-full bg-primary" aria-hidden />{h.code} · {h.name} — ERP live
                </span>
              ))}
            </div>
          )}
        </div>
        <Badge variant="outline" className="shrink-0 self-start border-gold/30 text-gold"><TrendingUp size={11} className="mr-1" aria-hidden />{pkr(totals.collected)} mapped</Badge>
      </motion.div>

      {/* ---- search ---- */}
      <div className="mb-4 flex flex-wrap items-center gap-2.5">
        <div className="relative flex-1 sm:max-w-xs">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input value={q} onChange={e => setQ(e.target.value)} placeholder="Search heads…" aria-label="Search fee heads" className="h-10 rounded-xl bg-card pl-9" />
        </div>
        <Badge variant="outline" className="border-primary/25 text-primary"><Layers size={11} className="mr-1" aria-hidden />{list.length} heads</Badge>
      </div>

      {heads === null ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="rounded-2xl border border-border/70 bg-card p-4">
              <div className="flex items-center gap-2">
                <div className="h-5 w-12 animate-pulse rounded-md bg-muted" />
                <div className="h-5 w-16 animate-pulse rounded-md bg-muted" />
              </div>
              <div className="mt-3 h-4 w-2/3 animate-pulse rounded bg-muted" />
              <div className="mt-2 h-3 w-full animate-pulse rounded bg-muted" />
              <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl bg-secondary/60 p-2.5">
                {Array.from({ length: 3 }).map((_, j) => <div key={j} className="h-7 animate-pulse rounded bg-muted" />)}
              </div>
              <div className="mt-3 h-1.5 w-full animate-pulse rounded-full bg-muted" />
            </div>
          ))}
        </div>
      ) : list.length === 0 ? (
        heads.length === 0 ? (
          <EmptyState icon={Layers} title="No fee heads" sub="Create the first head — e.g. Admission Fee, code ADM. It will align with the Phin-ERP chart." />
        ) : (
          <EmptyState icon={Search} title="No heads match your search" sub="Try a different name or code." />
        )
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {list.map((h, i) => {
            const { pct, target } = progressOf(h);
            const erpLive = erpTitles.has(h.name);
            return (
              <motion.div
                key={h.id}
                initial={reduced ? false : { opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: Math.min(i * 0.05, 0.35), duration: 0.4 }}
                className={`group relative overflow-hidden rounded-2xl border bg-card p-4 shadow-[0_2px_10px_-6px_rgba(16,22,19,0.08)] transition-all hover:shadow-[0_14px_30px_-14px_rgba(11,61,46,0.35)] ${h.active ? "border-border/70" : "border-border/50 opacity-70"}`}
              >
                <span aria-hidden className="absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r from-primary via-gold to-primary opacity-70" />
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-md bg-primary/8 px-1.5 py-0.5 font-mono text-[10.5px] font-bold tracking-wider text-primary">{h.code}</span>
                      {h.active ? (
                        <Badge variant="outline" className="border-primary/25 text-[9.5px] text-primary"><CircleCheck size={9.5} className="mr-0.5" aria-hidden />Active</Badge>
                      ) : (
                        <Badge variant="outline" className="border-border text-[9.5px] text-muted-foreground"><CircleSlash size={9.5} className="mr-0.5" aria-hidden />Inactive</Badge>
                      )}
                      {erpLive && (
                        <span title="This label carries live Phin-ERP receipts" className="inline-flex items-center rounded border border-primary/20 bg-primary/10 px-1 py-px text-[8.5px] font-bold tracking-wider text-primary">
                          ERP
                        </span>
                      )}
                    </div>
                    <p className="mt-1.5 truncate text-[14px] font-bold text-foreground">{h.name}</p>
                    {h.description && <p className="mt-0.5 line-clamp-2 text-[11.5px] leading-snug text-muted-foreground">{h.description}</p>}
                  </div>
                  <Button
                    variant="outline" size="icon"
                    onClick={() => toggle(h)}
                    disabled={busyId === h.id}
                    aria-label={h.active ? `Deactivate ${h.name}` : `Activate ${h.name}`}
                    className="h-8 w-8 shrink-0 rounded-lg opacity-0 transition-opacity focus-visible:opacity-100 group-hover:opacity-100"
                  >
                    <Power size={13} aria-hidden />
                  </Button>
                </div>

                <div className="mt-3 grid grid-cols-3 gap-2 rounded-xl bg-secondary/60 p-2.5 text-center">
                  <div>
                    <p className="text-[9.5px] font-bold uppercase tracking-wider text-muted-foreground">Default</p>
                    <p className="text-[12px] font-bold tabular-nums">{h.defaultAmount ? pkrFull(h.defaultAmount) : "—"}</p>
                  </div>
                  <div>
                    <p className="text-[9.5px] font-bold uppercase tracking-wider text-muted-foreground">Collected</p>
                    <p className="text-[12px] font-bold tabular-nums text-primary">{h.stats.collected ? pkr(h.stats.collected) : "—"}</p>
                  </div>
                  <div>
                    <p className="text-[9.5px] font-bold uppercase tracking-wider text-muted-foreground">Pending</p>
                    <p className="text-[12px] font-bold tabular-nums text-gold">{h.stats.pending ? pkr(h.stats.pending) : "—"}</p>
                  </div>
                </div>

                {/* collection progress vs expected (default × entries) */}
                <div className="mt-3">
                  <div className="flex items-center justify-between text-[10px] font-medium text-muted-foreground">
                    <span>Collection vs expected{h.stats.entries ? ` (default × ${h.stats.entries})` : ""}</span>
                    <span className="tabular-nums">{h.stats.entries ? `${pct}%` : "—"}</span>
                  </div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-secondary" role="progressbar"
                    aria-valuemin={0} aria-valuemax={100} aria-valuenow={h.stats.entries ? pct : 0} aria-label={`${h.name} collection progress`}>
                    <div
                      className={`h-full rounded-full transition-[width] duration-700 ${pct >= 100 ? "bg-primary" : pct >= 60 ? "bg-primary/80" : "bg-gold"}`}
                      style={{ width: `${h.stats.entries ? pct : 0}%` }}
                    />
                  </div>
                </div>
                <p className="mt-2 text-right text-[10px] text-muted-foreground">
                  {h.stats.entries
                    ? `${h.stats.entries} ledger entr${h.stats.entries === 1 ? "y" : "ies"}${target > 0 ? ` · expected ${pkr(target)}` : ""}`
                    : "No ledger entries yet"}
                </p>
              </motion.div>
            );
          })}
        </div>
      )}

      {/* create dialog */}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle className="font-serif text-[18px]">New fee head</DialogTitle>
            <DialogDescription>A head is a named account in the fee chart — entries can be tagged to it. ERP-aligned labels (Admission Fee, Tuition Fee) already exist.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-3.5">
            <div className="grid grid-cols-[1fr_110px] gap-3">
              <div className="space-y-1"><Label htmlFor="h-name">Head name *</Label>
                <Input id="h-name" value={nf.name} onChange={e => setNf({ ...nf, name: e.target.value })} placeholder="e.g. Admission Fee" className="rounded-xl" /></div>
              <div className="space-y-1"><Label htmlFor="h-code">Code *</Label>
                <Input id="h-code" value={nf.code} onChange={e => setNf({ ...nf, code: e.target.value.toUpperCase() })} maxLength={6} placeholder="ADM" className="rounded-xl font-mono uppercase" /></div>
            </div>
            <div className="space-y-1"><Label htmlFor="h-desc">Description</Label>
              <Input id="h-desc" value={nf.description} onChange={e => setNf({ ...nf, description: e.target.value })} placeholder="What this head covers" className="rounded-xl" /></div>
            <div className="space-y-1"><Label htmlFor="h-amt">Default amount (PKR)</Label>
              <Input id="h-amt" type="number" value={nf.defaultAmount} onChange={e => setNf({ ...nf, defaultAmount: e.target.value })} className="rounded-xl" /></div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)} className="rounded-xl">Cancel</Button>
            <Button onClick={create} disabled={saving} className="rounded-xl bg-primary text-primary-foreground hover:bg-primary/90">{saving ? "Creating…" : "Create head"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PageFade>
  );
}
