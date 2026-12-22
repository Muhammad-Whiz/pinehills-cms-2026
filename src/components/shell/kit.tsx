"use client";

// Small shared kit for consistent module pages
import { motion } from "framer-motion";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export function ModuleHeader({ title, sub, children }: { title: string; sub?: string; children?: React.ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h2 className="font-serif text-[21px] font-bold tracking-tight text-foreground">{title}</h2>
        {sub && <p className="mt-0.5 text-[12.5px] text-muted-foreground">{sub}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  );
}

export function StatCard({
  icon: Icon, label, value, hint, tone = "pine", delay = 0,
}: {
  icon: LucideIcon; label: string; value: string; hint?: string; tone?: "pine" | "gold" | "rose" | "slate"; delay?: number;
}) {
  const tones: Record<string, string> = {
    pine: "text-primary bg-primary/8 border-primary/12",
    gold: "text-gold bg-gold/10 border-gold/20",
    rose: "text-destructive bg-destructive/8 border-destructive/15",
    slate: "text-foreground/70 bg-secondary border-border",
  };
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay, duration: 0.35 }}
      className="rounded-2xl border border-border/70 bg-card p-4 shadow-[0_2px_12px_-6px_rgba(16,22,19,0.08)]"
    >
      <div className="flex items-center justify-between">
        <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-muted-foreground">{label}</p>
        <span className={cn("flex h-8 w-8 items-center justify-center rounded-full border", tones[tone])}>
          <Icon size={14.5} aria-hidden />
        </span>
      </div>
      <p className="mt-2 font-serif text-[24px] font-bold tracking-tight text-foreground">{value}</p>
      {hint && <p className="mt-0.5 text-[11.5px] text-muted-foreground">{hint}</p>}
    </motion.div>
  );
}

export function PageFade({ children }: { children: React.ReactNode }) {
  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }}>
      {children}
    </motion.div>
  );
}

export const STATUS_STYLES: Record<string, string> = {
  PAID: "bg-primary/10 text-primary border-primary/20",
  PENDING: "bg-gold/10 text-gold border-gold/25",
  OVERDUE: "bg-destructive/10 text-destructive border-destructive/20",
  Active: "bg-primary/10 text-primary border-primary/20",
  "On Leave": "bg-gold/10 text-gold border-gold/25",
  Resigned: "bg-destructive/10 text-destructive border-destructive/20",
  Approved: "bg-primary/10 text-primary border-primary/20",
  Rejected: "bg-destructive/10 text-destructive border-destructive/20",
  Pending: "bg-gold/10 text-gold border-gold/25",
  PRESENT: "bg-primary/10 text-primary border-primary/20",
  ABSENT: "bg-destructive/10 text-destructive border-destructive/20",
  LEAVE: "bg-[#3d7ea6]/10 text-[#3d7ea6] border-[#3d7ea6]/20",
  LATE: "bg-gold/10 text-gold border-gold/25",
  Published: "bg-primary/10 text-primary border-primary/20",
  Draft: "bg-muted text-muted-foreground border-border",
  Closed: "bg-secondary text-muted-foreground border-border",
  Available: "bg-primary/10 text-primary border-primary/20",
  Full: "bg-destructive/10 text-destructive border-destructive/20",
  Maintenance: "bg-gold/10 text-gold border-gold/25",
};

export function StatusChip({ status }: { status: string }) {
  return (
    <span className={cn("inline-flex items-center rounded-full border px-2.5 py-0.5 text-[10.5px] font-bold uppercase tracking-wider", STATUS_STYLES[status] || "bg-muted text-muted-foreground border-border")}>
      {status}
    </span>
  );
}

export function EmptyState({ icon: Icon, title, sub }: { icon: LucideIcon; title: string; sub?: string }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-card/50 px-6 py-12 text-center">
      <span className="flex h-11 w-11 items-center justify-center rounded-full bg-secondary text-muted-foreground">
        <Icon size={18} aria-hidden />
      </span>
      <p className="mt-3 text-[14px] font-semibold text-foreground">{title}</p>
      {sub && <p className="mt-1 max-w-sm text-[12.5px] text-muted-foreground">{sub}</p>}
    </div>
  );
}
