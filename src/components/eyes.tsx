"use client";

// ============================================================
// PINE HILLS CMS 2026 — "Pico" the campus robot dino eyes
// v4 — SIGNATURE EYE SUITE
//  • DinoEyes      : glossy robot LED screens with a LIVING
//                    iris — a slowly rotating fiber ring, breathing
//                    pupil dilation, gaze tracking, specular glints,
//                    curved window reflection and organic blinking.
//  • GrandEye      : a large cinematic bio-eye (SVG) built for the
//                    sign-in stage — golden-hazel iris with 90+
//                    radial fibers, limbal ring, collarette, dual
//                    catchlights, eyelid shading and a gold halo.
// All decorative, reduced-motion safe, hydration-deterministic.
// API is stable: DinoEyes, DinoEyesMini, GrandEye, EyeMood.
// ============================================================
import { useEffect, useRef, useState } from "react";
import { motion, useMotionValue, useSpring, useReducedMotion } from "framer-motion";

export type EyeMood = "idle" | "happy" | "alert" | "sleep";

interface DinoEyesProps {
  size?: number;          // height of one eye in px
  mood?: EyeMood;
  className?: string;
  glow?: string;          // pupil glow color
  follow?: boolean;       // track cursor
  shine?: boolean;        // specular layers (default true)
}

export function DinoEyes({ size = 22, mood = "idle", className, glow = "#8ff0c0", follow = true, shine = true }: DinoEyesProps) {
  const ref = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  const [blink, setBlink] = useState(false);
  const [moodBurst, setMoodBurst] = useState(false);

  // normalized cursor position (-1..1) relative to the eyes
  const mx = useMotionValue(0);
  const my = useMotionValue(0);
  const px = useSpring(mx, { stiffness: 120, damping: 14, mass: 0.6 });
  const py = useSpring(my, { stiffness: 120, damping: 14, mass: 0.6 });

  useEffect(() => {
    if (reduced || !follow) return;
    const onMove = (e: MouseEvent) => {
      const el = ref.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      const dx = Math.max(-1, Math.min(1, (e.clientX - cx) / 260));
      const dy = Math.max(-1, Math.min(1, (e.clientY - cy) / 260));
      mx.set(dx);
      my.set(dy);
    };
    window.addEventListener("mousemove", onMove, { passive: true });
    return () => window.removeEventListener("mousemove", onMove);
  }, [mx, my, reduced, follow]);

  // organic blinking — single + occasional double blink
  useEffect(() => {
    if (reduced || mood === "sleep") return;
    let alive = true;
    let timer: ReturnType<typeof setTimeout>;
    const schedule = () => {
      const delay = 2200 + Math.random() * 4200;
      timer = setTimeout(() => {
        if (!alive) return;
        setBlink(true);
        setTimeout(() => setBlink(false), 130);
        if (Math.random() > 0.72) {
          setTimeout(() => { setBlink(true); setTimeout(() => setBlink(false), 110); }, 240);
        }
        schedule();
      }, delay);
    };
    schedule();
    return () => { alive = false; clearTimeout(timer); };
  }, [reduced, mood]);

  // idle glance-around for personality
  useEffect(() => {
    if (reduced || mood !== "idle" || follow) return;
    const t = setInterval(() => {
      mx.set((Math.random() - 0.5) * 1.1);
      my.set((Math.random() - 0.5) * 0.5);
    }, 2600);
    return () => clearInterval(t);
  }, [mood, mx, my, reduced, follow]);

  useEffect(() => {
    if (mood === "happy" || mood === "alert") {
      setMoodBurst(true);
      const t = setTimeout(() => setMoodBurst(false), 900);
      return () => clearTimeout(t);
    }
  }, [mood]);

  const h = size;
  const w = h * 1.28;
  const gap = h * 0.42;
  const pupil = h * (mood === "alert" ? 0.40 : 0.34);
  const pupilRange = w * 0.16;

  const Eye = ({ side }: { side: -1 | 1 }) => {
    const lx = useSpring(0);
    const ly = useSpring(0);
    useEffect(() => {
      // reactively couple shared springs to per-eye offsets
      const ux = px.on("change", () => { if (!reduced) { lx.set(px.get() * pupilRange * (follow ? 1 : 0)); } });
      const uy = py.on("change", () => { if (!reduced) { ly.set(py.get() * h * 0.13 * (follow ? 1 : 0)); } });
      return () => { ux(); uy(); };
    }, [lx, ly, px, py, reduced, follow, pupilRange, h]);
    const happy = mood === "happy";
    return (
      <motion.div
        className="relative overflow-hidden"
        style={{
          width: w, height: h,
          borderRadius: Math.max(8, h * 0.62),
          // deep glossy LED screen — curved dark glass with a cool upper-left sheen pool
          background: "radial-gradient(130% 150% at 28% 14%, #26332c 0%, #161f1a 42%, #0a0e0c 100%)",
          // rim light + hairline bezel + soft brand glow under the panel
          boxShadow: `inset 0 0 ${h * 0.42}px rgba(0,0,0,0.85), inset 0 1.5px 0 rgba(255,255,255,0.10), inset 0 0 0 1px rgba(255,255,255,0.06), inset 0 -1px 0 rgba(0,0,0,0.6), 0 ${h * 0.10}px ${h * 0.36}px rgba(11,61,46,0.4)`,
        }}
        animate={happy
          ? { scaleY: 0.5, y: h * 0.16, borderRadius: h * 0.5 }
          : blink
            ? { scaleY: 0.06, y: h * 0.3 }
            : { scaleY: 1, y: 0, borderRadius: Math.max(8, h * 0.62) }}
        transition={{ type: "spring", stiffness: 420, damping: 26 }}
      >
        {/* curved window reflection — an off-center gloss pool like real glass */}
        {shine && (
          <div
            className="pointer-events-none absolute"
            style={{
              width: "62%", height: "46%", left: "6%", top: "-12%",
              borderRadius: "9999px",
              background: "linear-gradient(165deg, rgba(255,255,255,0.20) 0%, rgba(255,255,255,0.05) 55%, transparent 100%)",
              transform: "rotate(-14deg)",
            }}
          />
        )}
        {/* faint secondary sweep on the opposite corner */}
        {shine && (
          <div
            className="pointer-events-none absolute"
            style={{
              width: "34%", height: "26%", right: "4%", bottom: "2%",
              borderRadius: "9999px",
              background: "linear-gradient(145deg, transparent 0%, rgba(255,255,255,0.06) 60%, transparent 100%)",
              transform: "rotate(-12deg)",
            }}
          />
        )}

        {/* pupil — living core */}
        <motion.div
          className="absolute"
          style={{
            width: pupil, height: pupil,
            left: `calc(50% - ${pupil / 2}px)`,
            top: `calc(50% - ${pupil / 2}px)`,
            x: lx, y: ly,
            borderRadius: 9999,
            background: `radial-gradient(circle at 36% 30%, #ffffff 0%, #eafff4 10%, ${glow} 36%, rgba(23,94,66,0.95) 74%, rgba(9,42,30,0.96) 100%)`,
            boxShadow: `inset 0 0 ${Math.max(2, pupil * 0.26)}px ${glow}88, inset 0 0 0 1px ${glow}2e, 0 0 ${h * 0.55}px ${glow}59, 0 0 ${h}px ${glow}2b`,
            opacity: mood === "sleep" ? 0.25 : 1,
          }}
          animate={reduced ? {} : { scale: moodBurst && mood === "alert" ? 1.22 : [1, 1.07, 1] }}
          transition={moodBurst && mood === "alert" ? { type: "spring", stiffness: 300, damping: 18 } : { duration: 3.6, repeat: Infinity, ease: "easeInOut" }}
        >
          {/* breathing halo — softer outer glow that rides with the gaze */}
          {!reduced && (
            <motion.div
              className="pointer-events-none absolute rounded-full"
              style={{
                width: pupil * 2.7, height: pupil * 2.7,
                left: -pupil * 0.85, top: -pupil * 0.85,
                background: `radial-gradient(circle, ${glow}3d 0%, ${glow}17 44%, transparent 72%)`,
              }}
              animate={{ scale: [1, 1.05, 1], opacity: [0.85, 1, 0.85] }}
              transition={{ duration: 3.2, repeat: Infinity, ease: "easeInOut" }}
            />
          )}
          {/* LIVING IRIS — a slowly rotating fiber ring just outside the pupil edge */}
          {shine && !reduced && (
            <motion.div
              className="pointer-events-none absolute rounded-full"
              style={{
                width: pupil * 2.15, height: pupil * 2.15,
                left: -pupil * 0.575, top: -pupil * 0.575,
                background: `repeating-conic-gradient(from 0deg, ${glow}3c 0deg 5deg, transparent 5deg 11deg, rgba(255,255,255,0.22) 11deg 13deg, transparent 13deg 19deg)`,
                WebkitMaskImage: "radial-gradient(circle, transparent 44%, black 56%, black 88%, transparent 100%)",
                maskImage: "radial-gradient(circle, transparent 44%, black 56%, black 88%, transparent 100%)",
              }}
              animate={{ rotate: 360 }}
              transition={{ duration: 26, repeat: Infinity, ease: "linear" }}
            />
          )}
          {/* static iris texture for reduced-motion users */}
          {shine && reduced && (
            <div
              className="pointer-events-none absolute rounded-full"
              style={{
                inset: -pupil * 0.575,
                background: `repeating-conic-gradient(from 0deg, ${glow}30 0deg 5deg, transparent 5deg 11deg)`,
                WebkitMaskImage: "radial-gradient(circle, transparent 44%, black 56%, black 88%, transparent 100%)",
                maskImage: "radial-gradient(circle, transparent 44%, black 56%, black 88%, transparent 100%)",
              }}
            />
          )}
        </motion.div>

        {/* specular glints: key light + counter-glint */}
        {shine && (
          <>
            <motion.div
              className="pointer-events-none absolute rounded-full bg-white/90"
              style={{ width: pupil * 0.34, height: pupil * 0.34, left: `calc(50% - ${pupil * 0.1}px)`, top: `calc(50% - ${pupil * 0.46}px)`, filter: "blur(0.4px)" }}
              animate={reduced ? {} : { opacity: [0.85, 1, 0.85] }}
              transition={{ duration: 2.4, repeat: Infinity, ease: "easeInOut" }}
            />
            <div
              className="pointer-events-none absolute rounded-full bg-white/40"
              style={{ width: pupil * 0.15, height: pupil * 0.15, left: `calc(50% + ${pupil * 0.2}px)`, top: `calc(50% + ${pupil * 0.22}px)`, filter: "blur(0.6px)" }}
            />
          </>
        )}
        {/* bottom inner shadow — gives the screen a curved floor */}
        <div
          className="pointer-events-none absolute inset-x-0 bottom-0"
          style={{ height: "34%", background: "linear-gradient(to top, rgba(0,0,0,0.55), transparent)" }}
        />
        {side === 1 && mood === "alert" && (
          <div className="pointer-events-none absolute inset-0 animate-ping rounded-full" style={{ boxShadow: `0 0 0 1px ${glow}44` }} />
        )}
      </motion.div>
    );
  };

  return (
    <div ref={ref} className={`flex items-center ${className || ""}`} style={{ gap }} role="img" aria-label="Pico, the campus robot mascot" aria-hidden={false}>
      <Eye side={-1} />
      <Eye side={1} />
    </div>
  );
}

/** Minimal text-free version for tight spaces (topbar) */
export function DinoEyesMini({ size = 13, mood = "idle" }: { size?: number; mood?: EyeMood }) {
  return <DinoEyes size={size} mood={mood} follow />;
}

// ============================================================
// GrandEye — the cinematic sign-in eye
// Golden-hazel iris, 96 deterministic radial fibers, limbal ring,
// collarette, dual catchlights, eyelid shading, gold halo.
// Tracks the cursor with spring physics; blinks organically;
// pupil dilates on a slow breathing loop. `mood="happy"` squints.
// ============================================================

// deterministic PRNG — identical on server & client (no hydration drift)
function mulberry32(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Fiber = { x1: number; y1: number; x2: number; y2: number; wdt: number; op: number; c: string };

const r3 = (n: number) => Math.round(n * 1000) / 1000; // pin precision — identical strings on server & client

// built once at module scope — stable across renders & SSR
const FIBERS: Fiber[] = (() => {
  const rnd = mulberry32(20260214);
  const out: Fiber[] = [];
  const GOLD = ["#e8d190", "#d8c48a", "#c3a655", "#b08a2e"];
  const MOSS = ["#9db87a", "#7a9a5c", "#5c7a44"];
  for (let i = 0; i < 96; i++) {
    const a = (i / 96) * Math.PI * 2 + (rnd() - 0.5) * 0.06;
    const goldish = rnd() > 0.3;
    const pal = goldish ? GOLD : MOSS;
    const r0 = 15 + rnd() * 5;
    const r1 = 40 + rnd() * 5;
    out.push({
      x1: r3(Math.cos(a) * r0),
      y1: r3(Math.sin(a) * r0),
      x2: r3(Math.cos(a) * r1),
      y2: r3(Math.sin(a) * r1),
      wdt: r3(0.5 + rnd() * 1.1),
      op: r3(0.28 + rnd() * 0.5),
      c: pal[Math.floor(rnd() * pal.length)],
    });
  }
  // a few brighter gold flecks near the collarette
  for (let i = 0; i < 10; i++) {
    const a = rnd() * Math.PI * 2;
    const r0 = 17 + rnd() * 4;
    const r1 = 24 + rnd() * 5;
    out.push({ x1: r3(Math.cos(a) * r0), y1: r3(Math.sin(a) * r0), x2: r3(Math.cos(a) * r1), y2: r3(Math.sin(a) * r1), wdt: 1.4, op: r3(0.55 + rnd() * 0.3), c: "#f4e6b4" });
  }
  return out;
})();

const ALMOND = "M12,66 C58,8 182,8 228,66 C182,124 58,124 12,66 Z";

export function GrandEye({
  width = 216,
  mood = "idle",
  className,
}: {
  width?: number;
  mood?: EyeMood;
  className?: string;
}) {
  const reduced = useReducedMotion();
  const [blink, setBlink] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  // gaze tracking
  const mx = useMotionValue(0);
  const my = useMotionValue(0);
  const gx = useSpring(mx, { stiffness: 90, damping: 15, mass: 0.7 });
  const gy = useSpring(my, { stiffness: 90, damping: 15, mass: 0.7 });

  useEffect(() => {
    if (reduced) return;
    const onMove = (e: MouseEvent) => {
      const el = wrapRef.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      mx.set(Math.max(-1, Math.min(1, (e.clientX - cx) / 300)));
      my.set(Math.max(-1, Math.min(1, (e.clientY - cy) / 300)));
    };
    window.addEventListener("mousemove", onMove, { passive: true });
    return () => window.removeEventListener("mousemove", onMove);
  }, [mx, my, reduced]);

  // organic blinking (double-blink chance)
  useEffect(() => {
    if (reduced) return;
    let alive = true;
    let timer: ReturnType<typeof setTimeout>;
    const schedule = () => {
      timer = setTimeout(() => {
        if (!alive) return;
        setBlink(true);
        setTimeout(() => setBlink(false), 140);
        if (Math.random() > 0.7) {
          setTimeout(() => { setBlink(true); setTimeout(() => setBlink(false), 120); }, 260);
        }
        schedule();
      }, 3400 + Math.random() * 4600);
    };
    schedule();
    return () => { alive = false; clearTimeout(timer); };
  }, [reduced]);

  const height = width * (132 / 240);
  const happy = mood === "happy";

  return (
    <motion.div
      ref={wrapRef}
      className={`relative select-none ${className || ""}`}
      style={{ width, height }}
      role="img"
      aria-label="The Pine Hills eye — watching over the campus with care"
      initial={reduced ? false : { opacity: 0, scale: 0.86, filter: "blur(6px)" }}
      animate={{ opacity: 1, scale: 1, filter: "blur(0px)" }}
      transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
    >
      <motion.svg
        viewBox="0 0 240 132"
        className="h-full w-full overflow-visible"
        animate={reduced ? {} : blink ? { scaleY: 0.08 } : happy ? { scaleY: 0.86 } : { scaleY: 1 }}
        transition={{ type: "spring", stiffness: 380, damping: 24 }}
        style={{ originY: "66px" }}
      >
        <defs>
          {/* gold halo behind everything */}
          <radialGradient id="ge-halo" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#d8c48a" stopOpacity="0.30" />
            <stop offset="46%" stopColor="#d8c48a" stopOpacity="0.12" />
            <stop offset="100%" stopColor="#d8c48a" stopOpacity="0" />
          </radialGradient>
          {/* sclera — warm ivory with soft edge shading */}
          <radialGradient id="ge-sclera" cx="50%" cy="46%" r="62%">
            <stop offset="0%" stopColor="#fffef8" />
            <stop offset="55%" stopColor="#f7f1e2" />
            <stop offset="86%" stopColor="#e4dcc6" />
            <stop offset="100%" stopColor="#cdc4ab" />
          </radialGradient>
          {/* iris body — golden hazel */}
          <radialGradient id="ge-iris" cx="50%" cy="46%" r="55%">
            <stop offset="0%" stopColor="#f4e6b4" />
            <stop offset="26%" stopColor="#dcc489" />
            <stop offset="52%" stopColor="#bd9a48" />
            <stop offset="76%" stopColor="#8a6c26" />
            <stop offset="94%" stopColor="#4a3a12" />
            <stop offset="100%" stopColor="#241c08" />
          </radialGradient>
          {/* pupil — near-black with a soft amber rim */}
          <radialGradient id="ge-pupil" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#120e06" />
            <stop offset="72%" stopColor="#0a0803" />
            <stop offset="92%" stopColor="#2e2209" />
            <stop offset="100%" stopColor="#5c4a17" stopOpacity="0.6" />
          </radialGradient>
          {/* eyelid shadow bands */}
          <linearGradient id="ge-lidTop" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#3d3420" stopOpacity="0.38" />
            <stop offset="100%" stopColor="#3d3420" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="ge-lidBot" x1="0" y1="1" x2="0" y2="0">
            <stop offset="0%" stopColor="#3d3420" stopOpacity="0.26" />
            <stop offset="100%" stopColor="#3d3420" stopOpacity="0" />
          </linearGradient>
          <clipPath id="ge-clip">
            <path d={ALMOND} />
          </clipPath>
        </defs>

        {/* halo */}
        <ellipse cx="120" cy="66" rx="118" ry="64" fill="url(#ge-halo)" />

        <g clipPath="url(#ge-clip)">
          {/* sclera */}
          <rect x="0" y="0" width="240" height="132" fill="url(#ge-sclera)" />

          {/* iris + pupil group — tracks the cursor */}
          <motion.g
            style={{ x: gx, y: gy }}
            animate={reduced ? {} : happy ? { scale: 0.96 } : { scale: 1 }}
            transition={{ type: "spring", stiffness: 200, damping: 20 }}
          >
            <g transform="translate(120 66)">
              {/* iris disc */}
              <circle r="46" fill="url(#ge-iris)" />
              {/* radial fibers */}
              <g strokeLinecap="round">
                {FIBERS.map((f, i) => (
                  <line
                    key={i}
                    x1={f.x1}
                    y1={f.y1}
                    x2={f.x2}
                    y2={f.y2}
                    stroke={f.c}
                    strokeWidth={f.wdt}
                    opacity={f.op}
                  />
                ))}
              </g>
              {/* collarette ring */}
              <circle r="25" fill="none" stroke="#6b5417" strokeOpacity="0.4" strokeWidth="5" />
              <circle r="25" fill="none" stroke="#f4e6b4" strokeOpacity="0.25" strokeWidth="1.2" />
              {/* limbal ring — deep edge that melts into the sclera */}
              <circle r="45.4" fill="none" stroke="#1c1608" strokeOpacity="0.72" strokeWidth="4.6" />
              <circle r="43" fill="none" stroke="#1c1608" strokeOpacity="0.30" strokeWidth="7" />
              {/* pupil — slow breathing dilation */}
              <motion.circle
                fill="url(#ge-pupil)"
                animate={reduced ? {} : happy ? { r: 16.5 } : { r: [14.2, 15.6, 14.2] }}
                transition={happy ? { duration: 0.4 } : { duration: 4.2, repeat: Infinity, ease: "easeInOut" }}
              />
              {/* catchlights — a window and a lamp */}
              <ellipse cx="-13" cy="-15" rx="7.2" ry="4.9" fill="#ffffff" opacity="0.95" transform="rotate(-22 -13 -15)" />
              <circle cx="13.5" cy="11" r="2.6" fill="#ffffff" opacity="0.5" />
              <circle cx="-22" cy="8" r="1.4" fill="#ffffff" opacity="0.35" />
            </g>
          </motion.g>

          {/* eyelid shading — the almond's curved lids cast soft shadow */}
          <rect x="0" y="0" width="240" height="46" fill="url(#ge-lidTop)" />
          <rect x="0" y="92" width="240" height="40" fill="url(#ge-lidBot)" />

          {/* inner glow bloom on the iris (gold spill onto sclera) */}
          <circle cx="120" cy="66" r="52" fill="#d8c48a" opacity="0.10" />
        </g>

        {/* liner — the almond edge, drawn twice for depth */}
        <path d={ALMOND} fill="none" stroke="#0b3d2e" strokeWidth="2.6" strokeOpacity="0.92" strokeLinejoin="round" />
        <path d={ALMOND} fill="none" stroke="#b08a2e" strokeWidth="1" strokeOpacity="0.55" strokeLinejoin="round" transform="scale(1.028)" style={{ transformOrigin: "120px 66px" }} />

        {/* lower lash accent — a delicate gold glint on the outer corner */}
        <path d="M204,84 C214,80 222,74 227,66" fill="none" stroke="#d8c48a" strokeWidth="1.6" strokeOpacity="0.8" strokeLinecap="round" />
      </motion.svg>

      {/* ambient gold shimmer under the eye */}
      {!reduced && (
        <motion.div
          aria-hidden
          className="pointer-events-none absolute inset-x-8 -bottom-3 h-4 rounded-[50%]"
          style={{ background: "radial-gradient(50% 50% at 50% 50%, rgba(176,138,46,0.20), transparent 70%)", filter: "blur(3px)" }}
          animate={{ opacity: [0.5, 1, 0.5], scaleX: [0.94, 1.04, 0.94] }}
          transition={{ duration: 4.4, repeat: Infinity, ease: "easeInOut" }}
        />
      )}
    </motion.div>
  );
}
