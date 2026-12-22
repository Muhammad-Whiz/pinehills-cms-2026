"use client";

// ============================================================
// PINE HILLS CMS 2026 — Dynamic Island
// A living command capsule: clock + Pico the robot dino + live
// notification feed. Morphs on hover/focus, tracks cursor with
// magnetic lift, keyboard accessible (Enter/Space/Esc), announces
// updates politely to screen readers, reduced-motion safe.
// ============================================================
import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useMotionValue, useReducedMotion, useSpring } from "framer-motion";
import { Bell, Check, ChevronDown, Megaphone, Wallet, BookOpenCheck, TriangleAlert, Info } from "lucide-react";
import { DinoEyes } from "./eyes";
import { timeAgo } from "@/lib/format";

export interface IslandNotification {
  id: string;
  title: string;
  body: string;
  type: "info" | "success" | "warning" | "fee" | "exam";
  read: boolean;
  createdAt: string;
}

interface DynamicIslandProps {
  notifications: IslandNotification[];
  onMarkRead?: (id: string) => void;
  onMarkAllRead?: () => void;
  variant?: "login" | "panel";
  subtitle?: string;
  onPicoPoke?: () => void;
}

const TYPE_META: Record<IslandNotification["type"], { icon: typeof Bell; color: string }> = {
  info: { icon: Info, color: "#3d7ea6" },
  success: { icon: Check, color: "#0d5c46" },
  warning: { icon: TriangleAlert, color: "#b08a2e" },
  fee: { icon: Wallet, color: "#0d5c46" },
  exam: { icon: BookOpenCheck, color: "#8a5a9e" },
};

export function DynamicIsland({ notifications, onMarkRead, onMarkAllRead, variant = "login", subtitle, onPicoPoke }: DynamicIslandProps) {
  const [open, setOpen] = useState(false);
  const [now, setNow] = useState<Date | null>(null);
  const [picoMood, setPicoMood] = useState<"idle" | "happy" | "alert">("idle");
  const reduced = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);

  // clock
  useEffect(() => {
    const tick = () => setNow(new Date());
    const raf = requestAnimationFrame(tick);
    const t = setInterval(tick, 15000);
    return () => { cancelAnimationFrame(raf); clearInterval(t); };
  }, []);

  // magnetic lift on proximity
  const lift = useMotionValue(0);
  const liftSpring = useSpring(lift, { stiffness: 200, damping: 20 });
  useEffect(() => {
    if (reduced) return;
    const onMove = (e: MouseEvent) => {
      const el = ref.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const dist = Math.abs(e.clientY - (r.top + r.height / 2)) + Math.abs(e.clientX - cx) * 0.6;
      lift.set(dist < 160 ? -3 * (1 - dist / 160) : 0);
    };
    window.addEventListener("mousemove", onMove, { passive: true });
    return () => window.removeEventListener("mousemove", onMove);
  }, [lift, reduced]);

  const unread = notifications.filter(n => !n.read).length;

  useEffect(() => {
    if (unread <= 0) return;
    const t = setTimeout(() => setPicoMood("alert"), 300);
    return () => clearTimeout(t);
  }, [unread]);

  const poke = useCallback(() => {
    setPicoMood(m => (m === "happy" ? "idle" : "happy"));
    onPicoPoke?.();
  }, [onPicoPoke]);

  // Esc closes, focus-out closes
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    const onClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousedown", onClick);
    return () => { window.removeEventListener("keydown", onKey); window.removeEventListener("mousedown", onClick); };
  }, [open]);

  const timeStr = now ? now.toLocaleTimeString("en-PK", { hour: "2-digit", minute: "2-digit", hour12: true }) : "--:--";

  return (
    <div className="pointer-events-none fixed inset-x-0 top-3 z-50 flex justify-center px-4" role="region" aria-label="Notifications and campus assistant">
      <motion.div
        ref={ref}
        className="pointer-events-auto relative"
        style={reduced ? undefined : { y: liftSpring }}
        initial={false}
        animate={{ width: open ? "min(560px, calc(100vw - 2rem))" : "auto" }}
        transition={{ type: reduced ? "tween" : "spring", stiffness: 260, damping: 26 }}
      >
        <motion.div
          layout
          className="relative overflow-hidden rounded-[26px] border border-white/10 bg-[#0b0f0d]/95 text-white shadow-[0_18px_50px_-12px_rgba(0,0,0,0.55)] backdrop-blur-xl"
          data-open={open}
        >
          {/* aurora edge */}
          <div aria-hidden className="pointer-events-none absolute inset-0 opacity-60" style={{ background: "radial-gradient(120% 90% at 50% -30%, rgba(13,92,70,0.55), transparent 55%), radial-gradient(60% 60% at 110% 120%, rgba(176,138,46,0.28), transparent 60%)" }} />

          {/* collapsed bar */}
          <div className="relative flex h-[52px] items-center gap-3 pl-4 pr-3">
            <button
              type="button"
              onClick={poke}
              aria-label="Say hello to Pico, the campus assistant"
              className="rounded-full outline-offset-2 transition-transform hover:scale-105 active:scale-95 focus-visible:outline"
            >
              <DinoEyes size={16} mood={picoMood} glow={picoMood === "alert" ? "#ffd479" : "#8ff0c0"} />
            </button>

            <span className="hidden items-center gap-2 text-[13px] font-medium tracking-wide text-white/85 sm:flex" aria-hidden={open}>
              <span className="tabular-nums">{timeStr}</span>
              <span className="h-3 w-px bg-white/15" />
              <span className="max-w-[220px] truncate">{subtitle || (variant === "login" ? "Pine Hills CMS 2026" : "Campus live")}</span>
            </span>

            <div className="ml-auto flex items-center gap-2">
              <button
                type="button"
                aria-expanded={open}
                aria-haspopup="true"
                onClick={() => setOpen(o => !o)}
                className="group flex h-9 items-center gap-2 rounded-full bg-white/8 px-3 text-[12.5px] font-medium text-white/90 outline-offset-2 transition-colors hover:bg-white/14 focus-visible:outline"
              >
                <span className="relative">
                  <Bell size={15} strokeWidth={2.1} aria-hidden />
                  {unread > 0 && (
                    <span
                      className="absolute -right-1.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#d8c48a] px-1 text-[9.5px] font-bold text-[#0b0f0d]"
                      aria-hidden
                    >
                      {unread}
                    </span>
                  )}
                </span>
                <span className="hidden sm:inline">{unread > 0 ? `${unread} update${unread > 1 ? "s" : ""}` : "All clear"}</span>
                <motion.span animate={{ rotate: open ? 180 : 0 }} transition={{ duration: 0.2 }} aria-hidden>
                  <ChevronDown size={13} className="opacity-60" />
                </motion.span>
              </button>
            </div>
          </div>

          {/* expanded panel */}
          <AnimatePresence initial={false}>
            {open && (
              <motion.div
                key="feed"
                initial={reduced ? { opacity: 0 } : { height: 0, opacity: 0 }}
                animate={reduced ? { opacity: 1 } : { height: "auto", opacity: 1 }}
                exit={reduced ? { opacity: 0 } : { height: 0, opacity: 0 }}
                transition={{ duration: reduced ? 0.12 : 0.28, ease: [0.32, 0.72, 0, 1] }}
              >
                <div className="border-t border-white/10 px-4 pb-3 pt-3" aria-live="polite" aria-relevant="additions">
                  <div className="mb-2 flex items-center justify-between px-1">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-white/45">Campus feed</p>
                    {onMarkAllRead && unread > 0 && (
                      <button
                        type="button"
                        onClick={onMarkAllRead}
                        className="rounded-full px-2 py-1 text-[11px] font-medium text-[#8ff0c0] outline-offset-2 transition-colors hover:bg-white/10 focus-visible:outline"
                      >
                        Mark all read
                      </button>
                    )}
                  </div>
                  <div className="max-h-[300px] overflow-y-auto pr-1 cms-scroll-light" role="list">
                    {notifications.length === 0 && (
                      <p className="px-1 py-6 text-center text-[13px] text-white/45">Nothing yet — the campus is quiet.</p>
                    )}
                    {notifications.map(n => {
                      const Meta = TYPE_META[n.type] || TYPE_META.info;
                      const Icon = Meta.icon;
                      return (
                        <div
                          key={n.id}
                          role="listitem"
                          className={`group flex items-start gap-3 rounded-2xl px-3 py-2.5 transition-colors hover:bg-white/6 ${n.read ? "opacity-55" : ""}`}
                        >
                          <span
                            className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full"
                            style={{ background: `${Meta.color}26`, color: Meta.color === "#b08a2e" ? "#ffd479" : undefined }}
                          >
                            <Icon size={13.5} aria-hidden />
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-[13px] font-semibold text-white/92">{n.title}</p>
                            <p className="mt-0.5 line-clamp-2 text-[12px] leading-snug text-white/55">{n.body}</p>
                            <p className="mt-1 text-[10.5px] font-medium uppercase tracking-wider text-white/35">{timeAgo(n.createdAt)}</p>
                          </div>
                          {!n.read && onMarkRead && (
                            <button
                              type="button"
                              onClick={() => onMarkRead(n.id)}
                              aria-label={`Mark "${n.title}" as read`}
                              className="mt-1 rounded-full p-1 text-white/40 opacity-0 outline-offset-2 transition hover:bg-white/10 hover:text-white focus-visible:opacity-100 focus-visible:outline group-hover:opacity-100"
                            >
                              <Check size={13} aria-hidden />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>

        {/* live region for SR updates */}
        <span className="sr-only" aria-live="polite">
          {unread > 0 ? `${unread} new campus notifications` : "No new notifications"}
        </span>
      </motion.div>
    </div>
  );
}
