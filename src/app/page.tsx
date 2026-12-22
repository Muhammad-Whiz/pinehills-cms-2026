"use client";

// ============================================================
// PINE HILLS CMS 2026 — Sign-in
// Cinematic slideshow stage built around 6 REAL 1080p stock
// films (Coverr — free license, no watermarks) + real estate /
// campus / car / penthouse photography, Samsung-minimal card,
// Dynamic Island and software-suite badges.
// Performance rules of the stage:
//   • ONLY the active film is mounted & playing (others unmount)
//   • films pause when the tab hides (visibilitychange)
//   • reduced-motion users get the poster JPG as a still slide
//   • per-slide hold time (short pool clip holds only 5.5s)
// ============================================================
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowRight, ChevronLeft, ChevronRight, GraduationCap, ShieldCheck, Sparkles, Users } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DynamicIsland, type IslandNotification } from "@/components/island";
import { GrandEye } from "@/components/eyes";
import { SuiteBadges } from "@/components/suite-badges";

const DEMO = [
  { email: "md@pinehills.edu.pk", pass: "md2026", label: "Supreme MD" },
  { email: "hr@pinehills.edu.pk", pass: "hr2026", label: "HR" },
  { email: "admissions@pinehills.edu.pk", pass: "admission2026", label: "Admission" },
  { email: "accounts@pinehills.edu.pk", pass: "accounts2026", label: "Accounts" },
  { email: "principal@pinehills.edu.pk", pass: "principal2026", label: "Principal" },
  { email: "student@pinehills.edu.pk", pass: "student2026", label: "Student" },
];

const FADE_STATS = [
  { icon: Users, value: "760+", label: "Students & alumni" },
  { icon: GraduationCap, value: "7", label: "Degree programs" },
  { icon: ShieldCheck, value: "100%", label: "Digital records" },
];

type Slide =
  | { kind: "video"; src: string; poster: string; kicker: string; title: string; sub: string; ms: number }
  | { kind: "image"; src: string; kicker: string; title: string; sub: string; ms: number };

// 6 real Coverr films first, then real photography interleaved.
// ms = hold time per slide (video length + 1s, capped at 12s;
// the 3.2s pool clip holds only 5.5s so the loop never drags).
const SLIDES: Slide[] = [
  {
    kind: "video", src: "/slides/film-villa.mp4", poster: "/slides/poster-villa.jpg",
    kicker: "The estate", title: "Where ambition lives.", ms: 12000,
    sub: "A working estate in the pine hills — warm, guarded, and going places.",
  },
  {
    kind: "video", src: "/slides/film-chandelier.mp4", poster: "/slides/poster-chandelier.jpg",
    kicker: "The standard", title: "Every detail, considered.", ms: 12000,
    sub: "From the chandelier to the ledger, nothing here is left to chance.",
  },
  {
    kind: "video", src: "/slides/film-porsche.mp4", poster: "/slides/poster-porsche.jpg",
    kicker: "The drive", title: "Earn the keys.", ms: 12000,
    sub: "Every rupee remembered, every milestone earned.",
  },
  {
    kind: "video", src: "/slides/film-pool-party.mp4", poster: "/slides/poster-pool-party.jpg",
    kicker: "The lifestyle", title: "Evenings worth working for.", ms: 5500,
    sub: "The rewards of discipline, pooled at dusk.",
  },
  {
    kind: "video", src: "/slides/film-woman.mp4", poster: "/slides/poster-woman.jpg",
    kicker: "The professional", title: "Lead the ward. Lead the world.", ms: 10000,
    sub: "Pine Hills graduates walk into the ward like they own the shift.",
  },
  {
    kind: "video", src: "/slides/film-lakehouse.mp4", poster: "/slides/poster-lakehouse.jpg",
    kicker: "The retreat", title: "Rest like you mean it.", ms: 12000,
    sub: "Work like it matters all week. Arrive somewhere still on the weekend.",
  },
  {
    kind: "image", src: "/slides/photo-mansion.jpg",
    kicker: "Pine Hills Estate", title: "Success begins at home.", ms: 6500,
    sub: "Hillside residences above the pine valley of Abbottabad.",
  },
  {
    kind: "image", src: "/slides/photo-campus.jpg",
    kicker: "The campus", title: "Where healers are made.", ms: 6500,
    sub: "KMU-affiliated programs, real clinical rotations, seven ways into healthcare.",
  },
  {
    kind: "image", src: "/slides/photo-car.jpg",
    kicker: "The arrival", title: "Pull up like you planned it.", ms: 6500,
    sub: "Because at Pine Hills, every step is scheduled — even this one.",
  },
  {
    kind: "image", src: "/slides/photo-penthouse.jpg",
    kicker: "The view", title: "Built for the one percent of effort.", ms: 6500,
    sub: "Height, light, and a skyline that answers to no one.",
  },
];

export default function LoginPage() {
  const router = useRouter();
  const reduced = useReducedMotion();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [poked, setPoked] = useState(false);
  const [notifs, setNotifs] = useState<IslandNotification[]>([]);
  const [slide, setSlide] = useState(0);
  const [paused, setPaused] = useState(false);
  const [tabHidden, setTabHidden] = useState(false);
  // Low-data mode: Data Saver users and 2G-class networks get the poster
  // photography only (Ken-Burns stills, ~30-240KB each) — never a film.
  const [lowData, setLowData] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stageRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const c = (navigator as unknown as { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
    if (c && (c.saveData || /2g$/.test(c.effectiveType || ""))) setLowData(true);
  }, []);

  useEffect(() => {
    fetch("/api/notifications")
      .then(r => (r.ok ? r.json() : null))
      .then(d => { if (d?.notifications) setNotifs(d.notifications.slice(0, 6)); })
      .catch(() => {});
  }, []);

  // pause the whole stage when the tab is hidden (films + rotation)
  useEffect(() => {
    const onVis = () => setTabHidden(document.hidden);
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);

  // slideshow rotation — per-slide hold time; paused on hover,
  // when the tab hides, or entirely for reduced-motion users
  const go = useCallback((i: number) => setSlide(((i % SLIDES.length) + SLIDES.length) % SLIDES.length), []);
  useEffect(() => {
    if (reduced || paused || tabHidden) return;
    timer.current = setTimeout(() => go(slide + 1), SLIDES[slide].ms);
    return () => { if (timer.current) clearTimeout(timer.current); };
  }, [slide, paused, tabHidden, reduced, go]);

  // films roll only while their slide is active — any mounted
  // video (including one mid-exit) pauses the moment it retires
  useEffect(() => {
    const vids = Array.from(stageRef.current?.querySelectorAll("video") ?? []);
    const shouldPlay = SLIDES[slide].kind === "video" && !reduced && !paused && !tabHidden && !lowData;
    vids.forEach(v => { if (shouldPlay) { v.play().catch(() => {}); } else { v.pause(); } });
  }, [slide, paused, tabHidden, reduced, lowData]);

  async function submit(e?: React.FormEvent) {
    e?.preventDefault();
    if (loading) return;
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Sign-in failed");
      toast.success(`Welcome back, ${data.user.name.split(" ")[0]}`);
      router.push("/panel");
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Sign-in failed");
      setLoading(false);
    }
  }

  const markRead = (id: string) => setNotifs(ns => ns.map(n => (n.id === id ? { ...n, read: true } : n)));
  const markAll = () => setNotifs(ns => ns.map(n => ({ ...n, read: true })));
  const active = SLIDES[slide];

  return (
    <div className="flex min-h-screen flex-col bg-[#0b0f0d]">
      <DynamicIsland
        variant="login"
        notifications={notifs}
        onMarkRead={markRead}
        onMarkAllRead={markAll}
        subtitle={poked ? "Pico says: hello, human." : "Pine Hills CMS 2026"}
        onPicoPoke={() => setPoked(true)}
      />

      <main className="flex flex-1 flex-col lg:flex-row">
        {/* ================= LEFT — cinematic stage ================= */}
        <section
          ref={stageRef}
          className="relative min-h-[88vh] flex-1 overflow-hidden lg:min-h-screen"
          aria-label="Pine Hills Institute atmosphere — real footage of the estate, campus and the finer things"
          onMouseEnter={() => setPaused(true)}
          onMouseLeave={() => setPaused(false)}
        >
          <div className="absolute inset-0" aria-hidden>
            {/* --- the stage: only the ACTIVE slide mounts, so only one film ever plays --- */}
            <AnimatePresence initial={false}>
              {SLIDES.map((s, i) => {
                if (slide !== i) return null;
                const film = s.kind === "video" && !reduced && !lowData;
                return (
                  <motion.div
                    key={s.src}
                    className="absolute inset-0"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: reduced ? 0.25 : 1.4, ease: [0.32, 0.72, 0, 1] }}
                  >
                    <motion.div
                      className="absolute inset-0"
                      initial={reduced ? undefined : { scale: film ? 1.045 : 1.1, x: film ? 0 : 12 }}
                      animate={reduced ? undefined : { scale: 1, x: 0 }}
                      transition={{ duration: (s.ms + 1500) / 1000, ease: "easeOut" }}
                    >
                      {film ? (
                        <video
                          className="h-full w-full object-cover"
                          src={s.src}
                          poster={s.poster}
                          autoPlay
                          muted
                          loop
                          playsInline
                          preload="metadata"
                        />
                      ) : (
                        /* photos — and the poster still that stands in for films under reduced motion */
                        <Image
                          src={s.kind === "video" ? s.poster : s.src}
                          alt=""
                          fill
                          priority={i === 0}
                          sizes="(max-width: 1023px) 100vw, 60vw"
                          className="object-cover"
                        />
                      )}
                    </motion.div>
                  </motion.div>
                );
              })}
            </AnimatePresence>

            {/* cinematic grade */}
            <div className="absolute inset-0 bg-gradient-to-t from-[#050807] via-[#0508072e] to-[#05080766]" />
            <div className="absolute inset-0 bg-gradient-to-r from-[#05080766] via-transparent to-[#0b0f0d]" />
            <div className="absolute inset-0 bg-grain opacity-70" />
            {!reduced && (
              <div className="absolute inset-y-0 w-1/3 animate-sheen bg-gradient-to-r from-transparent via-white/5 to-transparent" />
            )}
          </div>

          {/* brand block */}
          <div className="relative z-10 flex h-full flex-col justify-between p-8 pt-16 sm:p-12 sm:pt-12">
            <div className="flex items-center gap-3">
              <Image src="/pinehills-logo.png" alt="Pine Hills Institute crest" width={44} height={43} className="rounded-lg shadow-lg ring-1 ring-white/20" />
              <div>
                <p className="font-serif text-[15px] font-semibold tracking-wide text-white">PINE HILLS</p>
                <p className="text-[9.5px] font-bold uppercase tracking-[0.22em] text-white/60">Institute of Nursing &amp; Allied Health Sciences</p>
              </div>
            </div>

            <div className="max-w-lg">
              {/* slide caption */}
              <AnimatePresence mode="wait">
                <motion.div
                  key={slide}
                  initial={reduced ? false : { opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reduced ? { opacity: 0 } : { opacity: 0, y: -10 }}
                  transition={{ duration: 0.5 }}
                >
                  <p className="mb-2.5 flex items-center gap-2 text-[10.5px] font-bold uppercase tracking-[0.32em] text-[#d8c48a]">
                    <span className="inline-block h-1 w-1 rounded-full bg-[#d8c48a] shadow-[0_0_8px_rgba(216,196,138,0.8)]" aria-hidden />
                    {active.kicker}
                  </p>
                  <p className="font-script text-[clamp(2.6rem,5.2vw,4.6rem)] leading-none text-[#e6d296] [text-shadow:0_2px_30px_rgba(0,0,0,0.5)]">
                    {active.title}
                  </p>
                  <p className="mt-3 max-w-md text-[14px] leading-relaxed text-white/60">{active.sub}</p>
                </motion.div>
              </AnimatePresence>

              <motion.div
                initial={reduced ? false : { opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.55, duration: 0.6 }}
                className="mt-7 flex flex-wrap gap-x-8 gap-y-3"
              >
                {FADE_STATS.map(s => (
                  <div key={s.label} className="flex items-center gap-2.5">
                    <span className="flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-white/8 text-[#8ff0c0]">
                      <s.icon size={14} aria-hidden />
                    </span>
                    <div>
                      <p className="text-[15px] font-bold text-white">{s.value}</p>
                      <p className="text-[10.5px] uppercase tracking-wider text-white/45">{s.label}</p>
                    </div>
                  </div>
                ))}
              </motion.div>

              {/* progress + controls */}
              <div className="mt-8 flex items-center gap-3">
                <div className="flex flex-1 items-center gap-1.5" role="tablist" aria-label="Slideshow progress">
                  {SLIDES.map((s, i) => (
                    <button
                      key={s.src}
                      type="button"
                      role="tab"
                      aria-selected={slide === i}
                      aria-label={`Show slide ${i + 1}: ${s.kicker}`}
                      onClick={() => go(i)}
                      className="group relative h-1 flex-1 overflow-hidden rounded-full bg-white/15 transition-colors focus-visible:outline"
                    >
                      {slide === i && !reduced && !paused && !tabHidden && (
                        <motion.span
                          key={`bar-${slide}`}
                          className="absolute inset-y-0 left-0 rounded-full bg-[#d8c48a]"
                          initial={{ width: "0%" }}
                          animate={{ width: "100%" }}
                          transition={{ duration: s.ms / 1000, ease: "linear" }}
                        />
                      )}
                      {slide === i && (reduced || paused || tabHidden) && <span className="absolute inset-y-0 left-0 w-full rounded-full bg-[#d8c48a]" />}
                    </button>
                  ))}
                </div>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => go(slide - 1)}
                    aria-label="Previous slide"
                    className="rounded-full border border-white/15 bg-white/5 p-1.5 text-white/70 transition-colors hover:bg-white/15 hover:text-white focus-visible:outline"
                  >
                    <ChevronLeft size={14} aria-hidden />
                  </button>
                  <button
                    type="button"
                    onClick={() => go(slide + 1)}
                    aria-label="Next slide"
                    className="rounded-full border border-white/15 bg-white/5 p-1.5 text-white/70 transition-colors hover:bg-white/15 hover:text-white focus-visible:outline"
                  >
                    <ChevronRight size={14} aria-hidden />
                  </button>
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              <p className="text-[10.5px] uppercase tracking-[0.28em] text-white/30">Mandian · Abbottabad · Khyber Pakhtunkhwa</p>
              {/* honesty credit — the films are real stock, not AI */}
              <p className="text-[10px] uppercase tracking-[0.22em] text-white/25">Real footage · Coverr</p>
            </div>
          </div>
        </section>

        {/* ================= RIGHT — minimal sign-in ================= */}
        <section className="relative flex flex-1 items-center justify-center bg-[#f7f7f4] px-6 py-14 lg:max-w-[560px] lg:flex-none lg:px-12" aria-label="Sign in">
          <motion.div
            initial={reduced ? false : { opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.2 }}
            className="w-full max-w-[400px]"
          >
            <div className="mb-9 flex justify-center lg:hidden">
              <Image src="/pinehills-logo.png" alt="Pine Hills Institute crest" width={54} height={53} className="rounded-xl shadow-md ring-1 ring-black/5" />
            </div>

            {/* the signature eye — watches over the campus, greets you */}
            <div className="mb-5 flex justify-center">
              <GrandEye width={216} mood={poked ? "happy" : "idle"} />
            </div>

            <div className="text-center">
              <p className="font-script text-[2.1rem] leading-none text-[#0b3d2e]">Welcome back</p>
              <h2 className="mt-2 text-[22px] font-bold tracking-tight text-foreground">Sign in to CMS 2026</h2>
              <p className="mt-1.5 text-[13.5px] text-muted-foreground">Your campus, live — students, fees, exams &amp; more.</p>
            </div>

            <form onSubmit={submit} className="mt-8 space-y-4" aria-describedby="demo-help">
              <div className="space-y-1.5">
                <Label htmlFor="email" className="text-[12.5px] font-semibold text-foreground/80">Email</Label>
                <Input
                  id="email"
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  required
                  placeholder="you@pinehills.edu.pk"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  className="h-11 rounded-xl border-border bg-white/70 px-4 text-[14px] shadow-sm transition-shadow focus:shadow-[0_0_0_3px_rgba(11,61,46,0.10)]"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="password" className="text-[12.5px] font-semibold text-foreground/80">Password</Label>
                <Input
                  id="password"
                  type="password"
                  autoComplete="current-password"
                  required
                  placeholder="••••••••"
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  className="h-11 rounded-xl border-border bg-white/70 px-4 text-[14px] shadow-sm transition-shadow focus:shadow-[0_0_0_3px_rgba(11,61,46,0.10)]"
                />
              </div>

              <Button
                type="submit"
                disabled={loading}
                className="group relative flex h-12 w-full items-center justify-center gap-2 overflow-hidden rounded-xl bg-primary text-[14.5px] font-semibold tracking-wide text-primary-foreground shadow-[0_10px_26px_-10px_rgba(11,61,46,0.55)] transition-all hover:shadow-[0_14px_30px_-10px_rgba(11,61,46,0.65)] active:scale-[0.99] disabled:opacity-60"
              >
                {!loading && !reduced && (
                  <span aria-hidden className="absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/12 to-transparent transition-transform duration-700 group-hover:translate-x-full" />
                )}
                {loading ? (
                  <span className="h-4.5 w-4.5 animate-spin rounded-full border-2 border-primary-foreground/30 border-t-primary-foreground" aria-hidden />
                ) : (
                  <>
                    Sign in to campus
                    <ArrowRight size={16} className="transition-transform group-hover:translate-x-0.5" aria-hidden />
                  </>
                )}
              </Button>
            </form>

            {/* demo accounts — mirrors DEMO_ACCOUNTS in src/lib/seed.ts */}
            <div id="demo-help" className="mt-8 rounded-2xl border border-border/70 bg-white/60 p-4">
              <div className="flex items-center gap-2">
                <Sparkles size={13} className="text-[#b08a2e]" aria-hidden />
                <p className="text-[11.5px] font-bold uppercase tracking-[0.14em] text-foreground/60">Try a live role — one tap</p>
              </div>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {DEMO.map(d => (
                  <button
                    key={d.email}
                    type="button"
                    onClick={() => { setEmail(d.email); setPassword(d.pass); toast.info(`${d.label} credentials filled — hit Sign in`); }}
                    className="rounded-full border border-border bg-background px-3 py-1.5 text-[12px] font-medium text-foreground/75 transition-all hover:border-primary/40 hover:bg-primary/5 hover:text-primary focus-visible:outline"
                  >
                    {d.label}
                  </button>
                ))}
              </div>
            </div>

            {/* software suite — crest + name badges */}
            <div className="mt-7">
              <SuiteBadges exclude="Pine Hills CMS" />
            </div>

            <p className="mt-6 text-center text-[11.5px] leading-relaxed text-muted-foreground">
              Protected campus system · Pine Hills Institute of Nursing &amp; Allied Health Sciences
            </p>
          </motion.div>
        </section>
      </main>

      {/* sticky footer */}
      <footer className="relative z-10 mt-auto border-t border-white/10 bg-[#0b0f0d]/95 py-3.5 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-6 text-[11px] text-white/40">
          <p>© 2026 Pine Hills Institute of Nursing &amp; Allied Health Sciences, Abbottabad</p>
          <p className="flex items-center gap-1.5">
            Powered by <span className="font-script text-[15px] leading-none text-[#d8c48a]">CMS 2026</span>
          </p>
        </div>
      </footer>
    </div>
  );
}
