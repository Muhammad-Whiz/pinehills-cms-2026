"use client";

// ============================================================
// PINE HILLS CMS 2026 — "Pico" the campus robot dino PET
// A real companion: full body, wagging tail, glowing antenna,
// blinking LED eyes that follow the cursor, idle hops, sleepy
// dozing, happy hearts when petted, and little speech bubbles.
// Purely decorative (aria-hidden) · reduced-motion safe.
// ============================================================
import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { DinoEyes } from "./eyes";

type Mood = "idle" | "happy" | "excited" | "sleepy";

const PET_MESSAGES = [
  "Hi! I'm Pico 👋",
  "Pico is watching the campus…",
  "All systems green!",
  "You're doing great today.",
  "Feed me a click? 🍪",
  "Pico loves Pine Hills!",
  "Every rupee remembers.",
  "Attendance looks shiny ✨",
  "Zzz… just resting my LEDs.",
];

const HAPPY_LINES = ["Hehe, that tickles!", "Woohoo!", "Pico is SO happy!", "Best human ever!", "Again! Again!"];

interface Heart {
  id: number;
  x: number;
  drift: number;
}

export function PicoPet({ size = 1 }: { size?: number }) {
  const reduced = useReducedMotion();
  const [mood, setMood] = useState<Mood>("idle");
  const [hearts, setHearts] = useState<Heart[]>([]);
  const [bubble, setBubble] = useState<string | null>(null);
  const [hopKey, setHopKey] = useState(0);
  const [wagFast, setWagFast] = useState(false);
  const lastMove = useRef(Date.now());
  const bubbleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const heartId = useRef(0);

  const say = useCallback((msg: string, ms = 3200) => {
    setBubble(msg);
    if (bubbleTimer.current) clearTimeout(bubbleTimer.current);
    bubbleTimer.current = setTimeout(() => setBubble(null), ms);
  }, []);

  // track last activity for dozy mode
  useEffect(() => {
    const mark = () => { lastMove.current = Date.now(); };
    window.addEventListener("mousemove", mark, { passive: true });
    window.addEventListener("keydown", mark);
    const t = setInterval(() => {
      if (Date.now() - lastMove.current > 45000 && mood !== "sleepy" && mood !== "happy") {
        setMood("sleepy");
        say("Zzz… wake me with a click.");
      } else if (Date.now() - lastMove.current < 45000 && mood === "sleepy") {
        setMood("idle");
      }
    }, 5000);
    return () => { window.removeEventListener("mousemove", mark); window.removeEventListener("keydown", mark); clearInterval(t); };
  }, [mood, say]);

  // ambient chatter
  useEffect(() => {
    if (reduced) return;
    let alive = true;
    let timer: ReturnType<typeof setTimeout>;
    const schedule = () => {
      timer = setTimeout(() => {
        if (!alive) return;
        if (mood === "idle") say(PET_MESSAGES[Math.floor(Math.random() * PET_MESSAGES.length)], 3600);
        schedule();
      }, 14000 + Math.random() * 18000);
    };
    schedule();
    return () => { alive = false; clearTimeout(timer); };
  }, [mood, reduced, say]);

  // idle hop + tail wag bursts
  useEffect(() => {
    if (reduced) return;
    let alive = true;
    let timer: ReturnType<typeof setTimeout>;
    const schedule = () => {
      timer = setTimeout(() => {
        if (!alive || mood !== "idle") { schedule(); return; }
        setHopKey(k => k + 1);
        setWagFast(true);
        setTimeout(() => setWagFast(false), 1400);
        schedule();
      }, 6500 + Math.random() * 9000);
    };
    schedule();
    return () => { alive = false; clearTimeout(timer); };
  }, [mood, reduced]);

  const pet = useCallback(() => {
    if (mood === "sleepy") {
      setMood("idle");
      say("*LEDs flicker on* …Pico is awake!", 2600);
      return;
    }
    setMood("happy");
    setWagFast(true);
    say(HAPPY_LINES[Math.floor(Math.random() * HAPPY_LINES.length)], 2600);
    if (!reduced) {
      setHopKey(k => k + 1);
      const burst: Heart[] = Array.from({ length: 5 }, (_, i) => ({
        id: ++heartId.current,
        x: 18 + Math.random() * 46,
        drift: -20 + Math.random() * 40,
      }));
      setHearts(prev => [...prev, ...burst]);
      setTimeout(() => setHearts(prev => prev.filter(h => !burst.some(b => b.id === h.id))), 1500);
    }
    setTimeout(() => { setMood("idle"); setWagFast(false); }, 3200);
  }, [mood, reduced, say]);

  const sleeping = mood === "sleepy";
  const happy = mood === "happy";

  return (
    <div
      className="pointer-events-none fixed bottom-4 right-4 z-40 select-none sm:bottom-5 sm:right-6"
      style={{ width: 132 * size, height: 150 * size }}
    >
      {/* boot-up pop — Pico springs to life on mount */}
      <motion.div
        aria-hidden
        className="absolute inset-0"
        initial={reduced ? false : { opacity: 0, scale: 0.55, y: 16 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ type: "spring", stiffness: 260, damping: 18, delay: 0.25 }}
      />
      <AnimatePresence>
        {bubble && (
          <motion.div
            key={bubble}
            initial={reduced ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            transition={{ type: "spring", stiffness: 380, damping: 24 }}
            className="absolute -top-10 left-1/2 z-10 w-max max-w-[190px] -translate-x-1/2"
          >
            <div className="relative rounded-2xl border border-border/60 bg-card/85 px-3 py-1.5 text-[11.5px] font-semibold text-foreground shadow-[0_14px_34px_-12px_rgba(16,22,19,0.45)] backdrop-blur-md">
              {bubble}
              {/* glass top-light */}
              <span aria-hidden className="pointer-events-none absolute inset-x-2 top-0 h-px rounded-full bg-white/60" />
              {/* bubble tail */}
              <span aria-hidden className="absolute -bottom-[5px] left-6 h-2.5 w-2.5 rotate-45 border-b border-l border-border/60 bg-card/85" />
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* happy sparkles — tiny stars twinkle around the head */}
      <AnimatePresence>
        {happy && !reduced && (
          <>
            {[
              { left: "2%", top: "18%", d: 0 },
              { left: "88%", top: "8%", d: 0.35 },
              { left: "74%", top: "30%", d: 0.65 },
            ].map((s, i) => (
              <motion.span
                key={`spark-${i}`}
                aria-hidden
                className="absolute text-[#d8c48a]"
                style={{ left: s.left, top: s.top, fontSize: 10 + i * 2, textShadow: "0 0 8px rgba(216,196,138,0.9)" }}
                initial={{ opacity: 0, scale: 0.2, rotate: -30 }}
                animate={{ opacity: [0, 1, 0.6, 0], scale: [0.2, 1.15, 0.9, 0.3], rotate: [0, 40, 90] }}
                exit={{ opacity: 0 }}
                transition={{ duration: 1.2, delay: s.d, repeat: Infinity, repeatDelay: 0.5 }}
              >
                ✦
              </motion.span>
            ))}
          </>
        )}
      </AnimatePresence>

      {/* hearts */}
      <AnimatePresence>
        {hearts.map(h => (
          <motion.span
            key={h.id}
            initial={{ opacity: 0, y: 10, x: 0, scale: 0.5 }}
            animate={{ opacity: [0, 1, 1, 0], y: -46, x: h.drift, scale: [0.5, 1.15, 1, 0.8], rotate: h.drift / 2 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 1.4, ease: "easeOut" }}
            className="absolute top-6 z-10 text-[13px]"
            style={{ left: `${h.x}%` }}
            aria-hidden
          >
            💚
          </motion.span>
        ))}
      </AnimatePresence>

      {/* the pet */}
      <motion.button
        type="button"
        onClick={pet}
        aria-label={`Pico the campus pet — ${mood}`}
        className="pointer-events-auto relative block h-full w-full cursor-pointer outline-none focus-visible:outline"
        whileHover={reduced ? undefined : { scale: 1.04 }}
        whileTap={{ scale: 0.94 }}
      >
        {/* shadow */}
        <motion.div
          aria-hidden
          className="absolute bottom-1 left-1/2 h-3 rounded-[50%] bg-black/22 blur-[3px]"
          style={{ width: 74 * size, x: "-50%" }}
          animate={reduced ? {} : { scaleX: [1, 0.86, 1], opacity: [0.8, 0.55, 0.8] }}
          transition={{ duration: 2.6, repeat: Infinity, ease: "easeInOut" }}
        />

        <motion.div
          key={hopKey}
          aria-hidden
          animate={reduced ? (sleeping ? { y: 2 } : {}) : sleeping ? { y: 2 } : happy
            ? { y: [0, -14, 0, -8, 0], rotate: [0, -3, 3, 0] }
            : { y: [0, -7, 0] }}
          transition={reduced ? undefined : { duration: happy ? 1.1 : 0.75, ease: "easeOut" }}
          className="relative h-full w-full"
        >
          {/* ---- tail ---- */}
          <motion.div
            aria-hidden
            className="absolute bottom-5 left-[2px] origin-right"
            style={{ width: 34 * size, height: 12 * size }}
            animate={reduced ? {} : { rotate: wagFast ? [0, -26, 12, -26, 12, 0] : [0, -12, 5, -12, 5, 0] }}
            transition={{ duration: wagFast ? 0.7 : 2.4, repeat: Infinity, repeatDelay: wagFast ? 0.6 : 1.4, ease: "easeInOut" }}
          >
            <div
              className="h-full w-full"
              style={{ background: "linear-gradient(90deg, #0b3d2e 0%, #14614a 70%, #b08a2e 100%)", borderRadius: "9999px 9999px 9999px 0", boxShadow: "inset 0 1px 0 rgba(255,255,255,0.18), 0 3px 8px -2px rgba(11,61,46,0.5)" }}
            >
              <div aria-hidden className="absolute left-1 top-[30%] h-[3px] w-[62%] rounded-full bg-white/14" />
            </div>
            <div className="absolute -right-1 top-1/2 h-3.5 w-3.5 -translate-y-1/2 rounded-full bg-[#d8c48a] shadow-[0_0_8px_rgba(216,196,138,0.8),inset_0_1px_0_rgba(255,255,255,0.6)]" />
          </motion.div>

          {/* ---- body ---- */}
          <motion.div
            aria-hidden
            className="absolute bottom-4 left-1/2 -translate-x-1/2"
            style={{ width: 64 * size, height: 62 * size }}
            animate={reduced ? {} : { scaleY: [1, 0.985, 1] }}
            transition={{ duration: 3.2, repeat: Infinity, ease: "easeInOut" }}
          >
            <div
              className="h-full w-full"
              style={{
                borderRadius: "46% 46% 42% 42% / 58% 58% 40% 40%",
                background: "linear-gradient(160deg, #1a6b52 0%, #0e4534 48%, #0b3d2e 100%)",
                boxShadow: "inset -6px -10px 16px rgba(0,0,0,0.32), inset 5px 8px 12px rgba(255,255,255,0.14), 0 10px 24px -10px rgba(11,61,46,0.55)",
              }}
            >
              {/* shell top rim light */}
              <div
                aria-hidden
                className="absolute left-[12%] top-[4%] h-[14%] w-[58%] rounded-[9999px]"
                style={{ background: "linear-gradient(175deg, rgba(255,255,255,0.30), rgba(255,255,255,0.04) 70%, transparent)", transform: "rotate(-8deg)" }}
              />
              {/* panel seams — the robot joints */}
              <div aria-hidden className="absolute left-[8%] top-[30%] h-px w-[22%] rounded-full bg-black/25" />
              <div aria-hidden className="absolute right-[8%] top-[34%] h-px w-[16%] rounded-full bg-black/20" />
              {/* belly panel */}
              <div
                className="absolute left-1/2 top-[56%] -translate-x-1/2"
                style={{
                  width: 38 * size, height: 30 * size, borderRadius: "48% 48% 44% 44% / 52% 52% 46% 46%",
                  background: "linear-gradient(165deg, #f0e4ba 0%, #cbb071 100%)",
                  boxShadow: "inset 0 -4px 8px rgba(0,0,0,0.18), inset 0 1px 0 rgba(255,255,255,0.55)",
                }}
              >
                {/* panel screws */}
                <span aria-hidden className="absolute left-1 top-1 h-1 w-1 rounded-full bg-[#8a6f2e] shadow-[inset_0_0.5px_1px_rgba(0,0,0,0.6)]" />
                <span aria-hidden className="absolute right-1 top-1 h-1 w-1 rounded-full bg-[#8a6f2e] shadow-[inset_0_0.5px_1px_rgba(0,0,0,0.6)]" />
                {/* chest LED */}
                <motion.div
                  className="absolute left-1/2 top-1/2 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full"
                  style={{ background: happy ? "#8ff0c0" : "#d8c48a", boxShadow: happy ? "0 0 10px rgba(143,240,192,1)" : "0 0 8px rgba(216,196,138,0.9)" }}
                  animate={reduced ? {} : { opacity: [1, 0.45, 1], scale: [1, 0.92, 1] }}
                  transition={{ duration: sleeping ? 3.4 : 1.6, repeat: Infinity, ease: "easeInOut" }}
                />
              </div>
            </div>

            {/* ---- feet ---- */}
            <div aria-hidden className="absolute -bottom-1.5 left-1 h-3.5 w-5 rounded-full bg-[#0a3527] shadow-[0_2px_4px_rgba(0,0,0,0.4)]" />
            <div aria-hidden className="absolute -bottom-1.5 right-1 h-3.5 w-5 rounded-full bg-[#0a3527] shadow-[0_2px_4px_rgba(0,0,0,0.4)]" />
          </motion.div>

          {/* ---- head ---- */}
          <motion.div
            aria-hidden
            className="absolute left-1/2 top-[6%] -translate-x-1/2"
            style={{ width: 76 * size, height: 58 * size }}
            animate={reduced ? {} : {
              rotate: happy ? [0, -6, 6, 0] : [0, 2.5, 0, -2.5, 0],
              y: sleeping ? 6 : 0,
            }}
            transition={{ duration: happy ? 0.9 : 4.2, repeat: happy ? 3 : Infinity, repeatDelay: 1.2, ease: "easeInOut" }}
          >
            <div
              className="relative h-full w-full"
              style={{
                borderRadius: "52% 52% 46% 46% / 60% 60% 40% 40%",
                background: "linear-gradient(155deg, #1d7458 0%, #10513d 55%, #0b3d2e 100%)",
                boxShadow: "inset -5px -8px 14px rgba(0,0,0,0.3), inset 4px 6px 10px rgba(255,255,255,0.16), 0 8px 20px -8px rgba(11,61,46,0.5)",
              }}
            >
              {/* head top gloss */}
              <div
                aria-hidden
                className="absolute left-[16%] top-[5%] h-[16%] w-[52%] rounded-[9999px]"
                style={{ background: "linear-gradient(170deg, rgba(255,255,255,0.34), rgba(255,255,255,0.05) 75%, transparent)", transform: "rotate(-6deg)" }}
              />
              {/* snout */}
              <div
                aria-hidden
                className="absolute -bottom-1 left-1/2 -translate-x-1/2"
                style={{
                  width: 26 * size, height: 15 * size, borderRadius: "0 0 9999px 9999px",
                  background: "linear-gradient(180deg, #e5d49c, #b08a2e)",
                  boxShadow: "inset 0 1.5px 0 rgba(255,255,255,0.5), 0 2px 5px rgba(0,0,0,0.25)",
                }}
              >
                {/* smile seam */}
                <div aria-hidden className="absolute left-1/2 top-[38%] h-px w-[55%] -translate-x-1/2 rounded-full bg-[#7a5c1d]/70" />
              </div>
              {/* nostrils */}
              <div aria-hidden className="absolute bottom-0.5 left-1/2 flex -translate-x-1/2 gap-1.5">
                <span className="h-1 w-1 rounded-full bg-[#5c4a17] shadow-[inset_0_0.5px_1px_rgba(0,0,0,0.7)]" />
                <span className="h-1 w-1 rounded-full bg-[#5c4a17] shadow-[inset_0_0.5px_1px_rgba(0,0,0,0.7)]" />
              </div>
              {/* happy cheek LEDs */}
              {happy && (
                <>
                  <motion.span aria-hidden className="absolute left-[8%] top-[46%] h-1.5 w-1.5 rounded-full bg-[#d8c48a]" initial={{ opacity: 0, scale: 0 }} animate={{ opacity: 0.85, scale: 1 }} style={{ boxShadow: "0 0 6px rgba(216,196,138,0.9)" }} />
                  <motion.span aria-hidden className="absolute right-[8%] top-[46%] h-1.5 w-1.5 rounded-full bg-[#d8c48a]" initial={{ opacity: 0, scale: 0 }} animate={{ opacity: 0.85, scale: 1 }} style={{ boxShadow: "0 0 6px rgba(216,196,138,0.9)" }} />
                </>
              )}

              {/* eyes — the signature DinoEyes */}
              <div className="absolute left-1/2 top-[38%] -translate-x-1/2 -translate-y-1/2">
                <DinoEyesLite sleeping={sleeping} happy={happy} size={Math.round(15 * size)} />
              </div>

              {/* antenna — sways gently, lamp breathes */}
              <motion.div
                aria-hidden
                className="absolute -top-4 left-1/2 h-5 w-0.5 -translate-x-1/2 bg-gradient-to-b from-[#0d4a38] to-[#14614a]"
                style={{ originY: 1 }}
                animate={reduced || sleeping ? {} : { rotate: [0, 7, -5, 0] }}
                transition={{ duration: 3.6, repeat: Infinity, ease: "easeInOut" }}
              >
                <motion.div
                  className="absolute -top-1.5 left-1/2 h-2.5 w-2.5 -translate-x-1/2 rounded-full"
                  style={{ background: sleeping ? "#3d5a4e" : "#8ff0c0", boxShadow: sleeping ? "none" : "0 0 12px rgba(143,240,192,1)" }}
                  animate={reduced || sleeping ? {} : { scale: [1, 1.32, 1], opacity: [0.9, 1, 0.9] }}
                  transition={{ duration: 1.5, repeat: Infinity, ease: "easeInOut" }}
                />
              </motion.div>
            </div>
          </motion.div>

          {/* sleepy ZZZ */}
          <AnimatePresence>
            {sleeping && !reduced && (
              <>
                {["z", "Z", "Z"].map((z, i) => (
                  <motion.span
                    key={i}
                    className="absolute font-bold text-[#8ff0c0]"
                    style={{ left: `${58 + i * 9}%`, top: `${16 - i * 4}%`, fontSize: 11 + i * 3 }}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: [0, 1, 0], y: -14 - i * 4 }}
                    transition={{ duration: 2.6, repeat: Infinity, delay: i * 0.7 }}
                    aria-hidden
                  >
                    {z}
                  </motion.span>
                ))}
              </>
            )}
          </AnimatePresence>
        </motion.div>
      </motion.button>
    </div>
  );
}

// lightweight inline eyes wrapper (full eyes live in ./eyes)
function DinoEyesLite({ sleeping, happy, size }: { sleeping: boolean; happy: boolean; size: number }) {
  if (sleeping) {
    return (
      <div className="flex" style={{ gap: size * 0.42 }}>
        {[0, 1].map(i => (
          <div
            key={i}
            className="rounded-full bg-[#0a100d]"
            style={{ width: size * 1.28, height: size * 0.22, boxShadow: "inset 0 1px 2px rgba(0,0,0,0.8)" }}
          />
        ))}
      </div>
    );
  }
  return <DinoEyes size={size} mood={happy ? "happy" : "idle"} follow />;
}
