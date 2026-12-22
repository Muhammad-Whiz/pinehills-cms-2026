"use client";

// ============================================================
// PINE HILLS CMS 2026 — Pine Hills Software Suite badges
// Cross-links the institution's software family: every product's
// login page shows the OTHER products as crest + name badges.
//  • Pine Hills CMS 2026      → pinehills-cms-2026.vercel.app
//  • Phin-ERP (Nursing ERP)   → phine-erp.vercel.app
//  • School ERP               → rolling out
// ============================================================
import Image from "next/image";
import { motion, useReducedMotion } from "framer-motion";

export interface SuiteProduct {
  name: string;
  sub: string;
  logo: string;
  href: string | null;
  state?: "live" | "current" | "soon";
}

export const SUITE: SuiteProduct[] = [
  { name: "Pine Hills CMS", sub: "Campus Management 2026", logo: "/pinehills-logo.png", href: "https://pinehills-cms-2026.vercel.app", state: "live" },
  { name: "Phin-ERP", sub: "Nursing College ERP", logo: "/pinehills-logo.png", href: "https://phine-erp.vercel.app", state: "live" },
  { name: "School ERP", sub: "Schools & branches", logo: "/pinehills-logo.png", href: null, state: "soon" },
];

const STATE_META: Record<NonNullable<SuiteProduct["state"]>, { label: string; dot: string; ring: string }> = {
  current: { label: "You are here", dot: "#d8c48a", ring: "rgba(216,196,138,0.55)" },
  live: { label: "Live", dot: "#34d399", ring: "rgba(52,211,153,0.4)" },
  soon: { label: "Soon", dot: "#9ca3af", ring: "rgba(156,163,175,0.35)" },
};

export function SuiteBadges({
  exclude,
  tone = "light",
  title = "The Pine Hills Software Suite",
}: {
  exclude?: string; // hide the product you're currently on
  tone?: "light" | "dark";
  title?: string;
}) {
  const reduced = useReducedMotion();
  const products = SUITE.filter(p => p.name !== exclude);
  const isDark = tone === "dark";

  return (
    <div aria-label="Pine Hills software suite">
      <p className={`mb-2.5 flex items-center gap-2 text-[10.5px] font-bold uppercase tracking-[0.18em] ${isDark ? "text-white/45" : "text-foreground/45"}`}>
        <span className={`h-px w-5 ${isDark ? "bg-white/25" : "bg-foreground/20"}`} aria-hidden />
        {title}
      </p>
      <div className="grid gap-2 sm:grid-cols-2">
        {products.map((p, i) => {
          const meta = STATE_META[p.state || "live"];
          const clickable = !!p.href && p.state !== "soon";
          const cls = `group flex w-full items-center gap-2.5 rounded-xl border px-2.5 py-2 backdrop-blur transition-all focus-visible:outline ${
            isDark
              ? "border-white/12 bg-white/6 hover:border-white/25 hover:bg-white/10"
              : "border-border/80 bg-white/70 hover:border-primary/30 hover:bg-white hover:shadow-[0_8px_22px_-12px_rgba(11,61,46,0.4)]"
          }`;
          const inner = (
            <>
              <span className="relative shrink-0">
                <Image src={p.logo} alt="" width={30} height={29} className="rounded-md ring-1 ring-black/10" />
                <span
                  className="absolute -bottom-0.5 -right-0.5 h-2 w-2 rounded-full border border-white"
                  style={{ background: meta.dot, boxShadow: `0 0 6px ${meta.ring}` }}
                  aria-hidden
                />
              </span>
              <span className="min-w-0 flex-1 text-left">
                <span className={`block truncate text-[12px] font-bold leading-tight ${isDark ? "text-white/90" : "text-foreground/90"}`}>{p.name}</span>
                <span className={`block truncate text-[10px] leading-tight ${isDark ? "text-white/45" : "text-muted-foreground"}`}>{p.sub}</span>
              </span>
              <span className={`shrink-0 rounded-full px-1.5 py-0.5 text-[8.5px] font-bold uppercase tracking-wider ${isDark ? "bg-white/10 text-white/60" : "bg-secondary text-muted-foreground"}`}>
                {meta.label}
              </span>
            </>
          );
          const anim = reduced ? {} : {
            initial: { opacity: 0, y: 10 },
            animate: { opacity: 1, y: 0 },
            transition: { delay: 0.55 + i * 0.09, duration: 0.5 },
          };
          return clickable ? (
            <motion.a key={p.name} href={p.href || "#"} target="_blank" rel="noopener noreferrer" className={cls} aria-label={`Open ${p.name} — ${p.sub}`} {...anim}>
              {inner}
            </motion.a>
          ) : (
            <motion.div key={p.name} className={cls} role="note" aria-label={`${p.name} — ${p.sub} (${meta.label})`} {...anim}>
              {inner}
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}
