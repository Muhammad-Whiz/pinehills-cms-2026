"use client";

// ============================================================
// PINE HILLS CMS 2026 — SETTINGS · Supreme control center
// Tabs: Profile · Appearance · Accounts (MD full / HR & Principal read-only)
//       · Head Permissions (MD only) · About & System
// Data: everything live from /api/auth/me · /api/settings · /api/accounts
//       · /api/dashboard — no fabricated numbers.
// ============================================================
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { useTheme } from "next-themes";
import { motion, MotionConfig, useReducedMotion } from "framer-motion";
import { toast } from "sonner";
import {
  Accessibility, BadgeCheck, Ban, Building2, CheckCheck, CheckCircle2, Crown, Eye, EyeOff,
  Info, KeyRound, Keyboard, Landmark, Lock, LogOut, Monitor, Moon, ScrollText, ShieldCheck,
  Sparkles, Sun, SunMoon, Trash2, UserPlus, Users,
} from "lucide-react";
import { ModuleHeader, PageFade } from "@/components/shell/kit";
import { DinoEyes } from "@/components/eyes";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { pkr, timeAgo, fmtDate, initials } from "@/lib/format";
import type { SessionUser } from "@/lib/auth";
import { MANAGEMENT_ROLES, MODULE_KEYS, MODULE_LABELS, ROLE_LABELS } from "@/lib/types";
import type { CmsSettings, ModuleKey, Role } from "@/lib/types";

// ------------------------------------------------------------
// Shared types & helpers
// ------------------------------------------------------------
type SafeUser = {
  id: string;
  email: string;
  name: string;
  role: Role;
  designation?: string;
  rollNo?: string;
  avatar?: string;
  active?: boolean;
  permissions?: string[];
  createdAt?: string;
};

type DashStats = {
  students: number;
  totalStudents: number;
  staff: number;
  collected: number;
  payroll: number;
};

type ApiResult<T> = { ok: boolean; status: number; data: T | null; error?: string };

const subscribeNoop = () => () => {};

async function api<T>(url: string, init?: RequestInit): Promise<ApiResult<T>> {
  try {
    const res = await fetch(url, init);
    const body = await res.json().catch(() => null);
    if (res.ok) return { ok: true, status: res.status, data: body as T };
    const msg = body && typeof body === "object" && "error" in body ? String((body as { error?: unknown }).error) : undefined;
    return { ok: false, status: res.status, data: null, error: msg };
  } catch {
    return { ok: false, status: 0, data: null };
  }
}

/** Role colour tints — gold · teal · amber · pine · slate (no purple, no blue) */
const ROLE_TINTS: Record<Role, { chip: string; avatar: string }> = {
  SUPREME_MD: {
    chip: "border-gold/30 bg-gold/10 text-gold",
    avatar: "border border-gold/30 bg-gradient-to-br from-gold/20 to-gold/5 text-gold",
  },
  HR: {
    chip: "border-teal-600/30 bg-teal-500/10 text-teal-700 dark:text-teal-300",
    avatar: "border border-teal-600/25 bg-teal-500/12 text-teal-700 dark:text-teal-300",
  },
  ADMISSION: {
    chip: "border-amber-600/30 bg-amber-500/10 text-amber-700 dark:text-amber-400",
    avatar: "border border-amber-600/25 bg-amber-500/12 text-amber-700 dark:text-amber-400",
  },
  ACCOUNTS: {
    chip: "border-primary/25 bg-primary/10 text-primary",
    avatar: "border border-primary/25 bg-primary/12 text-primary",
  },
  PRINCIPAL: {
    chip: "border-slate-500/30 bg-slate-500/10 text-slate-700 dark:text-slate-300",
    avatar: "border border-slate-500/25 bg-slate-500/12 text-slate-700 dark:text-slate-300",
  },
  TEACHER: {
    chip: "border-emerald-700/25 bg-emerald-600/10 text-emerald-800 dark:text-emerald-300",
    avatar: "border border-emerald-700/25 bg-emerald-600/12 text-emerald-800 dark:text-emerald-300",
  },
  STUDENT: {
    chip: "border-border bg-secondary text-secondary-foreground",
    avatar: "border border-border bg-secondary text-secondary-foreground",
  },
  PARENT: {
    chip: "border-border bg-secondary text-secondary-foreground",
    avatar: "border border-border bg-secondary text-secondary-foreground",
  },
};

function Avatar({ user, size = 40 }: { user: { name: string; role: Role }; size?: number }) {
  const tint = ROLE_TINTS[user.role] || ROLE_TINTS.STUDENT;
  return (
    <span
      aria-hidden
      style={{ width: size, height: size, fontSize: Math.round(size * 0.36) }}
      className={`flex shrink-0 items-center justify-center rounded-2xl font-bold ${tint.avatar}`}
    >
      {initials(user.name) || "PH"}
    </span>
  );
}

function RoleChip({ role, className = "" }: { role: Role; className?: string }) {
  const tint = ROLE_TINTS[role] || ROLE_TINTS.STUDENT;
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10.5px] font-bold uppercase tracking-wider ${tint.chip} ${className}`}>
      {role === "SUPREME_MD" && <Crown size={10} aria-hidden />}
      {ROLE_LABELS[role]}
    </span>
  );
}

/** Count of heads a role may open — moduleAccess[role] lists REVOKED keys; missing = all */
function grantedHeads(role: Role, ma: CmsSettings["moduleAccess"] | undefined): number {
  if (role === "SUPREME_MD") return MODULE_KEYS.length;
  const list = ma?.[role];
  if (!list) return MODULE_KEYS.length;
  const revoked = new Set(list);
  return MODULE_KEYS.filter(k => !revoked.has(k)).length;
}

// ------------------------------------------------------------
// PAGE
// ------------------------------------------------------------
export default function SettingsPage() {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [settings, setSettings] = useState<CmsSettings | null>(null);
  const [accounts, setAccounts] = useState<SafeUser[]>([]);
  const [accountsMeta, setAccountsMeta] = useState<{ readOnly: boolean; updatedAt?: string }>({ readOnly: true });
  const [stats, setStats] = useState<DashStats | null>(null);
  const [pico, setPico] = useState<"idle" | "happy">("idle");
  const router = useRouter();
  const reduced = useReducedMotion();

  const loadAccounts = useCallback(async () => {
    const res = await api<{ users: SafeUser[]; readOnly?: boolean; accountsUpdatedAt?: string }>("/api/accounts");
    if (res.ok && res.data) {
      setAccounts(res.data.users || []);
      setAccountsMeta({ readOnly: !!res.data.readOnly, updatedAt: res.data.accountsUpdatedAt });
    }
  }, []);

  useEffect(() => {
    (async () => {
      const me = await api<{ user: SessionUser | null }>("/api/auth/me");
      if (!me.data?.user) return;
      setUser(me.data.user);
      const canSeeAccounts = ["SUPREME_MD", "HR", "PRINCIPAL"].includes(me.data.user.role);
      const [s, a, d] = await Promise.all([
        api<{ settings: CmsSettings }>("/api/settings"),
        canSeeAccounts ? api<{ users: SafeUser[]; readOnly?: boolean; accountsUpdatedAt?: string }>("/api/accounts") : null,
        api<{ stats: DashStats }>("/api/dashboard"),
      ]);
      if (s.data?.settings) setSettings(s.data.settings);
      if (a && a.ok && a.data) {
        setAccounts(a.data.users || []);
        setAccountsMeta({ readOnly: !!a.data.readOnly, updatedAt: a.data.accountsUpdatedAt });
      }
      if (d.data?.stats) setStats(d.data.stats);
    })();
  }, []);

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    toast.success("Signed out");
    router.push("/");
    router.refresh();
  }

  const isMD = user?.role === "SUPREME_MD";
  const canSeeAccounts = isMD || user?.role === "HR" || user?.role === "PRINCIPAL";

  /** optimistic in-place patch of the accounts register (no refetch needed) */
  function patchAccountLocal(id: string, patch: Partial<SafeUser>) {
    setAccounts(prev => prev.map(a => (a.id === id ? { ...a, ...patch } : a)));
  }

  const stagger = { hidden: {}, show: { transition: { staggerChildren: reduced ? 0 : 0.07 } } };
  const rise = {
    hidden: { opacity: 0, y: 10 },
    show: { opacity: 1, y: 0, transition: { duration: 0.35 } },
  };

  if (!user) {
    return (
      <PageFade>
        <ModuleHeader title="Settings" sub="Supreme control center — profile, theme, accounts and head permissions." />
        <div className="grid gap-4 lg:grid-cols-2">
          <Skeleton className="h-64 rounded-2xl" />
          <Skeleton className="h-64 rounded-2xl" />
        </div>
      </PageFade>
    );
  }

  return (
    <MotionConfig reducedMotion="user">
      <PageFade>
        <ModuleHeader
          title="Settings"
          sub={isMD
            ? "Supreme control center — the whole campus answers to this screen."
            : "Profile, appearance and system information."}
        >
          {isMD && (
            <Badge className="gap-1 border-gold/30 bg-gold/10 text-gold hover:bg-gold/15">
              <Crown size={11} aria-hidden /> Supreme MD
            </Badge>
          )}
        </ModuleHeader>

        <Tabs defaultValue="profile" className="gap-5">
          <TabsList className="h-auto w-full justify-start gap-1 overflow-x-auto rounded-2xl border border-border/70 bg-card p-1.5">
            <TabsTrigger value="profile" className="gap-1.5 rounded-xl px-3.5 py-2 text-[12.5px]">
              <BadgeCheck size={13} aria-hidden /> Profile
            </TabsTrigger>
            <TabsTrigger value="appearance" className="gap-1.5 rounded-xl px-3.5 py-2 text-[12.5px]">
              <SunMoon size={13} aria-hidden /> Appearance
            </TabsTrigger>
            {canSeeAccounts && (
              <TabsTrigger value="accounts" className="gap-1.5 rounded-xl px-3.5 py-2 text-[12.5px]">
                <Users size={13} aria-hidden /> Accounts
                {!isMD && <Lock size={10} aria-hidden className="text-muted-foreground" />}
              </TabsTrigger>
            )}
            {isMD && (
              <TabsTrigger value="heads" className="gap-1.5 rounded-xl px-3.5 py-2 text-[12.5px]">
                <ShieldCheck size={13} aria-hidden /> Head Permissions
              </TabsTrigger>
            )}
            <TabsTrigger value="about" className="gap-1.5 rounded-xl px-3.5 py-2 text-[12.5px]">
              <Landmark size={13} aria-hidden /> About &amp; System
            </TabsTrigger>
          </TabsList>

          {/* ================= PROFILE ================= */}
          <TabsContent value="profile">
            <motion.div variants={stagger} initial="hidden" animate="show" className="grid gap-4 lg:grid-cols-2">
              <motion.div variants={rise} className="rounded-2xl border border-border/70 bg-card p-5">
                <div className="flex items-center gap-3.5">
                  <Avatar user={user} size={56} />
                  <div className="min-w-0">
                    <p className="truncate font-serif text-[18px] font-bold">{user.name}</p>
                    <p className="truncate font-mono text-[12px] text-muted-foreground">{user.email}</p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      <RoleChip role={user.role} />
                      {user.designation && (
                        <Badge variant="outline" className="font-normal text-muted-foreground">{user.designation}</Badge>
                      )}
                    </div>
                  </div>
                </div>
                <Separator className="my-4" />
                <div className="space-y-2.5 text-[12.5px]">
                  <div className="flex justify-between gap-3">
                    <span className="text-muted-foreground">Role</span>
                    <span className="font-semibold">{ROLE_LABELS[user.role]}</span>
                  </div>
                  {user.rollNo && (
                    <div className="flex justify-between gap-3">
                      <span className="text-muted-foreground">Linked roll no</span>
                      <span className="font-mono font-semibold text-primary">{user.rollNo}</span>
                    </div>
                  )}
                  <div className="flex justify-between gap-3">
                    <span className="text-muted-foreground">Session</span>
                    <span className="font-semibold">Signed cookie · HttpOnly · 14 days</span>
                  </div>
                  <div className="flex justify-between gap-3">
                    <span className="text-muted-foreground">Security</span>
                    <span className="font-semibold">HMAC-signed · SameSite=Lax</span>
                  </div>
                </div>
                <Button
                  variant="outline"
                  onClick={logout}
                  aria-label="Sign out of the CMS"
                  className="mt-5 w-full rounded-xl text-destructive hover:bg-destructive/8 hover:text-destructive"
                >
                  <LogOut size={14} className="mr-1.5" aria-hidden /> Sign out
                </Button>
              </motion.div>

              <motion.div variants={rise} className="space-y-4">
                <div className="rounded-2xl border border-border/70 bg-card p-5">
                  <h3 className="flex items-center gap-2 text-[14.5px] font-bold">
                    <ShieldCheck size={15} className="text-primary" aria-hidden /> Your standing
                  </h3>
                  <div className="mt-3 space-y-2.5 text-[12.5px]">
                    <div className="flex justify-between gap-3">
                      <span className="text-muted-foreground">Panel heads</span>
                      <span className="font-semibold">
                        {isMD ? "All 12 — supreme override" : canSeeAccounts ? "Management heads" : "Role-scoped heads"}
                      </span>
                    </div>
                    <div className="flex justify-between gap-3">
                      <span className="text-muted-foreground">Account state</span>
                      <span className="flex items-center gap-1.5 font-semibold text-primary">
                        <CheckCircle2 size={12} aria-hidden /> Active
                      </span>
                    </div>
                    <div className="flex justify-between gap-3">
                      <span className="text-muted-foreground">Password</span>
                      <span className="font-semibold">scrypt-hashed · salted</span>
                    </div>
                  </div>
                  {!isMD && settings && (
                    <p className="mt-3 rounded-xl bg-secondary px-3 py-2 text-[11.5px] text-muted-foreground">
                      Campus theme and head permissions are governed by the Supreme MD in Head Permissions.
                    </p>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setPico(p => (p === "happy" ? "idle" : "happy"))}
                  aria-label="Pico the campus dino — tap to make Pico smile"
                  className="flex w-full items-center justify-between rounded-2xl border border-border/70 bg-gradient-to-br from-[#0b3d2e] to-[#0d5c46] p-5 text-left text-white transition-transform hover:scale-[1.01] focus-visible:outline"
                >
                  <span>
                    <span className="block text-[14px] font-bold">Pico — your campus dino</span>
                    <span className="mt-0.5 block text-[11.5px] text-white/60">Tap to make Pico smile. Pico lives in the island up top.</span>
                  </span>
                  <DinoEyes size={20} mood={pico} glow={pico === "happy" ? "#ffd479" : "#8ff0c0"} />
                </button>
              </motion.div>
            </motion.div>
          </TabsContent>

          {/* ================= APPEARANCE ================= */}
          <TabsContent value="appearance">
            <AppearanceTab user={user} settings={settings} onSettings={setSettings} />
          </TabsContent>

          {/* ================= ACCOUNTS ================= */}
          {canSeeAccounts && (
            <TabsContent value="accounts">
              <AccountsTab
                user={user}
                accounts={accounts}
                settings={settings}
                accountsMeta={accountsMeta}
                readOnly={accountsMeta.readOnly}
                onOptim={patchAccountLocal}
                reload={loadAccounts}
              />
            </TabsContent>
          )}

          {/* ================= HEAD PERMISSIONS ================= */}
          {isMD && (
            <TabsContent value="heads">
              <HeadsTab settings={settings} onSettings={setSettings} />
            </TabsContent>
          )}

          {/* ================= ABOUT & SYSTEM ================= */}
          <TabsContent value="about">
            <motion.div variants={stagger} initial="hidden" animate="show" className="grid gap-4 lg:grid-cols-2">
              <motion.div variants={rise} className="rounded-2xl border border-border/70 bg-card p-5">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="font-serif text-[20px] font-bold tracking-tight">Pine Hills CMS</p>
                    <p className="mt-0.5 text-[12px] text-muted-foreground">Version CMS 2026 · real-data edition</p>
                  </div>
                  <Image src="/pinehills-logo.png" alt="Pine Hills crest" width={44} height={43} className="rounded-lg ring-1 ring-black/10" />
                </div>
                <Separator className="my-4" />
                <div className="space-y-2.5 text-[12.5px]">
                  <div className="flex justify-between gap-3">
                    <span className="text-muted-foreground">Platform</span><span className="font-semibold">Next.js 16 · App Router</span>
                  </div>
                  <div className="flex justify-between gap-3">
                    <span className="text-muted-foreground">Module heads</span><span className="font-semibold">12 — students to campus ops</span>
                  </div>
                  <div className="flex justify-between gap-3">
                    <span className="text-muted-foreground">AI engine</span>
                    <span className="flex items-center gap-1 font-semibold"><Sparkles size={11} className="text-gold" aria-hidden /> Generative paper setter</span>
                  </div>
                  <div className="flex justify-between gap-3">
                    <span className="text-muted-foreground">Documents</span><span className="font-semibold">Sealed vouchers · receipts · salary slips</span>
                  </div>
                </div>
              </motion.div>

              <motion.div variants={rise} className="rounded-2xl border border-border/70 bg-card p-5">
                <h3 className="flex items-center gap-2 text-[14.5px] font-bold">
                  <ScrollText size={15} className="text-primary" aria-hidden /> Data lineage
                </h3>
                <p className="mt-2 text-[12.5px] text-muted-foreground">
                  {stats
                    ? `Ledger synced from Phin-ERP · ${stats.students} enrolled · ${pkr(stats.collected)}`
                    : "Ledger synced from Phin-ERP — loading live figures…"}
                </p>
                <div className="mt-3 grid grid-cols-3 gap-2">
                  {[
                    { label: "Enrolled", value: stats ? String(stats.students) : "—" },
                    { label: "Collected", value: stats ? pkr(stats.collected) : "—" },
                    { label: "Active staff", value: stats ? String(stats.staff) : "—" },
                  ].map(s => (
                    <div key={s.label} className="rounded-xl border border-border/60 bg-secondary/50 p-2.5 text-center">
                      <p className="truncate font-serif text-[14px] font-bold">{s.value}</p>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">{s.label}</p>
                    </div>
                  ))}
                </div>
                <p className="mt-3 text-[11px] text-muted-foreground">
                  ERP-tagged records (students, fees, expenses) are mirrors of the live Phin-ERP vault and Entry Test results — immutable here, owned there.
                </p>
              </motion.div>

              <motion.div variants={rise} className="rounded-2xl border border-border/70 bg-card p-5">
                <h3 className="mb-1 flex items-center gap-2 text-[14.5px] font-bold">
                  <Building2 size={15} className="text-primary" aria-hidden /> Pine Hills software suite
                </h3>
                <div className="mt-3 grid gap-2 sm:grid-cols-3">
                  {[
                    { name: "Phin-ERP", sub: "Nursing College ERP", href: "https://phine-erp.vercel.app", live: true },
                    { name: "Entry Test", sub: "Admission testing", href: "https://pine-hills-entry-test.vercel.app", live: true },
                    { name: "School ERP", sub: "Schools & branches", href: null, live: false },
                  ].map(p => {
                    const inner = (
                      <>
                        <span className="relative shrink-0">
                          <Image src="/pinehills-logo.png" alt="" width={30} height={29} className="rounded-md ring-1 ring-black/10" />
                          <span
                            className={`absolute -bottom-0.5 -right-0.5 h-2 w-2 rounded-full border border-white ${p.live ? "bg-emerald-500" : "bg-slate-400"}`}
                            aria-hidden
                          />
                        </span>
                        <span className="min-w-0 flex-1 text-left">
                          <span className="block truncate text-[12px] font-bold leading-tight">{p.name}</span>
                          <span className="block truncate text-[10px] leading-tight text-muted-foreground">{p.sub}</span>
                        </span>
                        <span className={`shrink-0 rounded-full px-1.5 py-0.5 text-[8.5px] font-bold uppercase tracking-wider ${p.live ? "bg-primary/10 text-primary" : "bg-secondary text-muted-foreground"}`}>
                          {p.live ? "Live" : "Soon"}
                        </span>
                      </>
                    );
                    return p.href ? (
                      <a
                        key={p.name}
                        href={p.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`Open ${p.name} — ${p.sub} (opens in a new tab)`}
                        className="flex items-center gap-2.5 rounded-xl border border-border/80 bg-white/70 p-2.5 transition-all hover:border-primary/30 hover:shadow-[0_8px_22px_-12px_rgba(11,61,46,0.4)] dark:bg-white/5"
                      >
                        {inner}
                      </a>
                    ) : (
                      <div key={p.name} role="note" aria-label={`${p.name} — ${p.sub} (coming soon)`} className="flex items-center gap-2.5 rounded-xl border border-border/80 bg-white/70 p-2.5 dark:bg-white/5">
                        {inner}
                      </div>
                    );
                  })}
                </div>
              </motion.div>

              <motion.div variants={rise} className="rounded-2xl border border-border/70 bg-card p-5">
                <h3 className="flex items-center gap-2 text-[14.5px] font-bold">
                  <Accessibility size={15} className="text-primary" aria-hidden /> Accessibility statement
                </h3>
                <div className="mt-3 space-y-2.5 text-[12.5px]">
                  <div className="flex justify-between gap-3">
                    <span className="flex items-center gap-1.5 text-muted-foreground"><Keyboard size={12} aria-hidden /> Keyboard</span>
                    <span className="font-semibold">Island: Enter / Space / Esc</span>
                  </div>
                  <div className="flex justify-between gap-3">
                    <span className="flex items-center gap-1.5 text-muted-foreground"><SunMoon size={12} aria-hidden /> Motion</span>
                    <span className="font-semibold">Honors reduced-motion</span>
                  </div>
                  <div className="flex justify-between gap-3">
                    <span className="text-muted-foreground">Screen readers</span><span className="font-semibold">Live regions on feeds</span>
                  </div>
                  <div className="flex justify-between gap-3">
                    <span className="text-muted-foreground">Focus</span><span className="font-semibold">Visible rings on every control</span>
                  </div>
                  <div className="flex justify-between gap-3">
                    <span className="text-muted-foreground">Contrast</span><span className="font-semibold">AA — pine on parchment</span>
                  </div>
                </div>
              </motion.div>
            </motion.div>
          </TabsContent>
        </Tabs>

        <p className="mt-6 text-center font-script text-[1.6rem] text-primary/70">Pine Hills Institute · CMS 2026</p>
      </PageFade>
    </MotionConfig>
  );
}

// ------------------------------------------------------------
// APPEARANCE TAB — theme picker wired to next-themes + /api/settings
// ------------------------------------------------------------
function AppearanceTab({ user, settings, onSettings }: { user: SessionUser; settings: CmsSettings | null; onSettings: (s: CmsSettings) => void }) {
  const { theme, setTheme } = useTheme();
  // hydration-safe "mounted" flag without setState-in-effect
  const mounted = useSyncExternalStore(subscribeNoop, () => true, () => false);
  const [saving, setSaving] = useState(false);
  const reduced = useReducedMotion();
  const isMD = user.role === "SUPREME_MD";

  const options: { value: "light" | "dark" | "system"; label: string; icon: typeof Sun; hint: string }[] = [
    { value: "light", label: "Light", icon: Sun, hint: "Parchment & pine daylight" },
    { value: "dark", label: "Dark", icon: Moon, hint: "Midnight campus" },
    { value: "system", label: "System", icon: Monitor, hint: "Follows the device" },
  ];

  async function pick(v: "light" | "dark" | "system") {
    setTheme(v);
    if (!isMD) {
      toast.success(`Theme applied on this device`, { description: "The Supreme MD governs the campus-wide default." });
      return;
    }
    setSaving(true);
    const res = await api<{ settings: CmsSettings }>("/api/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ theme: v }),
    });
    setSaving(false);
    if (!res.ok) {
      toast.error(res.error || "Could not save the campus theme", { description: res.status === 403 ? "Only the Supreme MD may change system settings." : undefined });
      return;
    }
    if (res.data?.settings) onSettings(res.data.settings);
    toast.success(`Campus theme set to ${v === "system" ? "System" : v === "dark" ? "Dark" : "Light"}`, {
      description: "Saved to system settings for the whole institute.",
    });
  }

  const stagger = { hidden: {}, show: { transition: { staggerChildren: reduced ? 0 : 0.08 } } };
  const rise = { hidden: { opacity: 0, y: 10 }, show: { opacity: 1, y: 0, transition: { duration: 0.35 } } };
  const current = mounted ? theme : undefined;

  return (
    <motion.div variants={stagger} initial="hidden" animate="show" className="space-y-4">
      <motion.div variants={rise} className="rounded-2xl border border-border/70 bg-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-[14.5px] font-bold">Theme</h3>
            <p className="mt-0.5 text-[12px] text-muted-foreground">
              {isMD ? "Your choice becomes the campus-wide default." : "Personal preference for this device — the campus default is set by the Supreme MD."}
            </p>
          </div>
          {isMD && settings && (
            <Badge variant="outline" className="gap-1 font-normal text-muted-foreground">
              <CheckCircle2 size={11} className="text-primary" aria-hidden /> Campus default: {settings.theme === "system" ? "System" : settings.theme === "dark" ? "Dark" : "Light"}
            </Badge>
          )}
          {saving && <span className="text-[11.5px] text-muted-foreground" role="status">Saving…</span>}
        </div>

        <div role="radiogroup" aria-label="Campus theme" className="mt-4 grid gap-3 sm:grid-cols-3">
          {options.map(o => {
            const selected = current === o.value;
            const Icon = o.icon;
            return (
              <button
                key={o.value}
                type="button"
                role="radio"
                aria-checked={selected}
                aria-label={`${o.label} theme — ${o.hint}`}
                onClick={() => pick(o.value)}
                className={`group relative rounded-2xl border p-3 text-left transition-all focus-visible:outline ${
                  selected
                    ? "border-primary bg-primary/5 ring-2 ring-primary/60"
                    : "border-border/80 bg-card hover:border-primary/40 hover:bg-primary/4"
                }`}
              >
                <ThemePreview kind={o.value} />
                <div className="mt-2.5 flex items-center justify-between px-0.5">
                  <span className="flex items-center gap-1.5 text-[12.5px] font-bold">
                    <Icon size={13} aria-hidden className={selected ? "text-primary" : "text-muted-foreground"} />
                    {o.label}
                  </span>
                  {selected && <CheckCircle2 size={14} className="text-primary" aria-hidden />}
                </div>
                <p className="mt-0.5 px-0.5 text-[11px] text-muted-foreground">{o.hint}</p>
              </button>
            );
          })}
        </div>
      </motion.div>

      <motion.div variants={rise} className="rounded-2xl border border-border/70 bg-card p-5">
        <h3 className="flex items-center gap-2 text-[14.5px] font-bold">
          <Sparkles size={15} className="text-gold" aria-hidden /> What theme changes
        </h3>
        <div className="mt-3 grid gap-2.5 text-[12.5px] sm:grid-cols-2">
          <div className="flex justify-between gap-3 rounded-xl bg-secondary/50 px-3 py-2">
            <span className="text-muted-foreground">Panel &amp; login</span><span className="font-semibold">Immediate</span>
          </div>
          <div className="flex justify-between gap-3 rounded-xl bg-secondary/50 px-3 py-2">
            <span className="text-muted-foreground">PDFs &amp; slips</span><span className="font-semibold">Always parchment print</span>
          </div>
          <div className="flex justify-between gap-3 rounded-xl bg-secondary/50 px-3 py-2">
            <span className="text-muted-foreground">Persistence</span>
            <span className="font-semibold">{isMD ? "System settings (campus)" : "This browser"}</span>
          </div>
          <div className="flex justify-between gap-3 rounded-xl bg-secondary/50 px-3 py-2">
            <span className="text-muted-foreground">Transition</span><span className="font-semibold">No-flash class swap</span>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}

/** Mini browser-chrome previews for the theme cards */
function ThemePreview({ kind }: { kind: "light" | "dark" | "system" }) {
  const dot = "h-1 w-1 rounded-full";
  return (
    <div className="relative h-16 overflow-hidden rounded-lg border border-border/70" aria-hidden>
      {kind === "system" ? (
        <div className="grid h-full grid-cols-2">
          <div className="flex flex-col gap-1.5 bg-white p-2">
            <span className="h-2 rounded-sm bg-[#0b3d2e]" />
            <span className="h-1.5 w-3/4 rounded-sm bg-black/10" />
            <span className="h-1.5 w-1/2 rounded-sm bg-black/10" />
            <span className="mt-auto h-1.5 w-5 rounded-sm bg-gold-soft" />
          </div>
          <div className="flex flex-col gap-1.5 bg-[#0c100e] p-2">
            <span className="h-2 rounded-sm bg-[#7fa893]/50" />
            <span className="h-1.5 w-3/4 rounded-sm bg-white/12" />
            <span className="h-1.5 w-1/2 rounded-sm bg-white/12" />
            <span className="mt-auto h-1.5 w-5 rounded-sm bg-[#d8c48a]" />
          </div>
        </div>
      ) : kind === "light" ? (
        <div className="flex h-full flex-col gap-1.5 bg-white p-2">
          <div className="flex items-center justify-between">
            <span className="h-2 w-10 rounded-sm bg-[#0b3d2e]" />
            <span className="flex gap-1">
              <span className={`${dot} bg-[#0b3d2e]`} />
              <span className={`${dot} bg-[#b08a2e]`} />
              <span className={`${dot} bg-[#d8c48a]`} />
            </span>
          </div>
          <span className="h-1.5 w-3/4 rounded-sm bg-black/10" />
          <span className="h-1.5 w-1/2 rounded-sm bg-black/10" />
          <div className="mt-auto flex gap-1.5">
            <span className="h-4 flex-1 rounded-md bg-[#0b3d2e]/8" />
            <span className="h-4 flex-1 rounded-md bg-gold/12" />
            <span className="h-4 flex-1 rounded-md bg-[#0b3d2e]/8" />
          </div>
        </div>
      ) : (
        <div className="flex h-full flex-col gap-1.5 bg-[#0c100e] p-2">
          <div className="flex items-center justify-between">
            <span className="h-2 w-10 rounded-sm bg-[#7fa893]/50" />
            <span className="flex gap-1">
              <span className={`${dot} bg-[#7fa893]`} />
              <span className={`${dot} bg-[#d8c48a]`} />
              <span className={`${dot} bg-[#4b5a51]`} />
            </span>
          </div>
          <span className="h-1.5 w-3/4 rounded-sm bg-white/12" />
          <span className="h-1.5 w-1/2 rounded-sm bg-white/12" />
          <div className="mt-auto flex gap-1.5">
            <span className="h-4 flex-1 rounded-md bg-white/8" />
            <span className="h-4 flex-1 rounded-md bg-gold/15" />
            <span className="h-4 flex-1 rounded-md bg-white/8" />
          </div>
        </div>
      )}
    </div>
  );
}

// ------------------------------------------------------------
// ACCOUNTS TAB — management register (MD manages, HR/Principal read)
// ------------------------------------------------------------
function AccountsTab({
  user, accounts, settings, accountsMeta, readOnly, onOptim, reload,
}: {
  user: SessionUser;
  accounts: SafeUser[];
  settings: CmsSettings | null;
  accountsMeta: { readOnly: boolean; updatedAt?: string };
  readOnly: boolean;
  onOptim: (id: string, patch: Partial<SafeUser>) => void;
  reload: () => Promise<void>;
}) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [resetTarget, setResetTarget] = useState<SafeUser | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<SafeUser | null>(null);
  const reduced = useReducedMotion();
  const isMD = user.role === "SUPREME_MD";
  const rows = accounts;

  async function toggleActive(u: SafeUser, next: boolean) {
    setBusyId(u.id);
    onOptim(u.id, { active: next });
    const res = await api<{ user: SafeUser }>(`/api/accounts/${u.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ active: next }),
    });
    setBusyId(null);
    if (!res.ok || !res.data?.user) {
      onOptim(u.id, { active: !next });
      toast.error(res.error || "Could not update the account");
      return;
    }
    toast.success(next ? `${u.name} reactivated` : `${u.name} deactivated`, {
      description: next ? "They can manage their heads again." : "Their management heads are paused.",
    });
  }

  async function removeAccount(u: SafeUser) {
    setBusyId(u.id);
    const res = await api<{ ok: boolean }>(`/api/accounts/${u.id}`, { method: "DELETE" });
    setBusyId(null);
    if (!res.ok) {
      toast.error(res.error || "Could not delete the account");
      return;
    }
    setDeleteTarget(null);
    toast.success(`${u.name} removed`, { description: "The account can no longer sign in." });
    await reload();
  }

  const stagger = { hidden: {}, show: { transition: { staggerChildren: reduced ? 0 : 0.06 } } };
  const rise = { hidden: { opacity: 0, y: 10 }, show: { opacity: 1, y: 0, transition: { duration: 0.3 } } };

  return (
    <motion.div variants={stagger} initial="hidden" animate="show" className="space-y-4">
      <motion.div variants={rise} className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="flex items-center gap-2 text-[14.5px] font-bold">
            <Users size={15} className="text-primary" aria-hidden /> Management register
            {readOnly && (
              <Badge variant="outline" className="gap-1 font-normal text-muted-foreground">
                <Lock size={10} aria-hidden /> Read-only
              </Badge>
            )}
          </h3>
          <p className="mt-0.5 text-[12px] text-muted-foreground">
            {accounts.length} account{accounts.length === 1 ? "" : "s"}
            {accountsMeta.updatedAt ? ` · register updated ${timeAgo(accountsMeta.updatedAt)}` : ""}
            {readOnly ? " · managed by the Supreme MD" : ""}
          </p>
        </div>
        {isMD && (
          <Button onClick={() => setAddOpen(true)} aria-label="Add a new management account" className="rounded-xl">
            <UserPlus size={14} className="mr-1.5" aria-hidden /> Add account
          </Button>
        )}
      </motion.div>

      <motion.div variants={rise} className="overflow-hidden rounded-2xl border border-border/70 bg-card">
        <div className="max-h-[560px] overflow-auto">
          <Table className="min-w-[760px]">
            <TableHeader className="sticky top-0 z-10 bg-card">
              <TableRow className="hover:bg-transparent">
                <TableHead>Account</TableHead>
                <TableHead>Role</TableHead>
                <TableHead>Head access</TableHead>
                <TableHead>Added</TableHead>
                {!readOnly && <TableHead className="text-center">Active</TableHead>}
                {!readOnly && <TableHead className="text-right">Actions</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map(u => {
                const granted = grantedHeads(u.role, settings?.moduleAccess);
                const self = u.id === user.id;
                return (
                  <TableRow key={u.id} className={u.active === false ? "opacity-55" : undefined}>
                    <TableCell>
                      <div className="flex items-center gap-2.5">
                        <Avatar user={u} size={34} />
                        <div className="min-w-0">
                          <p className="flex items-center gap-1.5 truncate text-[13px] font-bold">
                            {u.name}
                            {self && <span className="rounded-full bg-secondary px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-muted-foreground">You</span>}
                          </p>
                          <p className="truncate font-mono text-[11px] text-muted-foreground">{u.email}</p>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <RoleChip role={u.role} />
                      {u.designation && <p className="mt-1 text-[10.5px] text-muted-foreground">{u.designation}</p>}
                    </TableCell>
                    <TableCell>
                      {granted === MODULE_KEYS.length ? (
                        <Badge variant="outline" className="border-primary/25 bg-primary/8 font-semibold text-primary" aria-label={`All ${MODULE_KEYS.length} heads granted`}>
                          <BadgeCheck size={10} className="mr-1" aria-hidden /> All heads
                        </Badge>
                      ) : (
                        <Badge variant="outline" className="border-gold/30 bg-gold/10 font-semibold text-gold" aria-label={`${granted} of ${MODULE_KEYS.length} heads granted`}>
                          {granted} head{granted === 1 ? "" : "s"}
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-[11.5px] text-muted-foreground">
                      {u.createdAt ? fmtDate(u.createdAt) : "—"}
                    </TableCell>
                    {!readOnly && (
                      <TableCell className="text-center">
                        <Switch
                          checked={u.active !== false}
                          disabled={self || busyId === u.id}
                          onCheckedChange={v => toggleActive(u, v)}
                          aria-label={`${u.active !== false ? "Deactivate" : "Activate"} ${u.name}`}
                        />
                      </TableCell>
                    )}
                    {!readOnly && (
                      <TableCell>
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            variant="ghost" size="sm"
                            onClick={() => setResetTarget(u)}
                            disabled={busyId === u.id}
                            aria-label={`Reset password for ${u.name}`}
                            title="Reset password"
                            className="h-8 w-8 p-0 text-muted-foreground hover:text-primary"
                          >
                            <KeyRound size={14} aria-hidden />
                          </Button>
                          <Button
                            variant="ghost" size="sm"
                            onClick={() => setDeleteTarget(u)}
                            disabled={self || busyId === u.id}
                            aria-label={`Delete ${u.name}${self ? " — disabled, this is your own account" : ""}`}
                            title={self ? "You cannot delete your own account" : "Delete account"}
                            className="h-8 w-8 p-0 text-muted-foreground hover:text-destructive disabled:opacity-35"
                          >
                            <Trash2 size={14} aria-hidden />
                          </Button>
                        </div>
                      </TableCell>
                    )}
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      </motion.div>

      {readOnly && (
        <motion.p variants={rise} className="flex items-start gap-2 rounded-xl border border-border/70 bg-secondary/50 p-3 text-[12px] text-muted-foreground" role="note">
          <Info size={13} className="mt-0.5 shrink-0" aria-hidden />
          You are viewing the register read-only. Activation, passwords and deletions belong to the Supreme MD.
        </motion.p>
      )}

      <AddAccountDialog open={addOpen} onOpenChange={setAddOpen} reload={reload} />
      <ResetPasswordDialog
        key={resetTarget?.id ?? "none"}
        target={resetTarget}
        onClose={() => setResetTarget(null)}
        reload={reload}
      />
      <DeleteAccountDialog target={deleteTarget} onClose={() => setDeleteTarget(null)} onConfirm={removeAccount} busy={!!deleteTarget && busyId === deleteTarget.id} />
    </motion.div>
  );
}

// ---- Add account dialog (MD only) ----
function AddAccountDialog({ open, onOpenChange, reload }: { open: boolean; onOpenChange: (v: boolean) => void; reload: () => Promise<void> }) {
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [role, setRole] = useState<string>("");
  const [password, setPassword] = useState("");
  const [designation, setDesignation] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  function close() {
    onOpenChange(false);
    setEmail(""); setName(""); setRole(""); setPassword(""); setDesignation(""); setErr(null); setShow(false);
  }

  async function submit() {
    setErr(null);
    if (!email.trim() || !name.trim() || !role || password.length < 6) {
      setErr("Fill every required field — password needs 6+ characters.");
      return;
    }
    setBusy(true);
    const res = await api<{ user: SafeUser }>("/api/accounts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, name, role, password, designation }),
    });
    setBusy(false);
    if (!res.ok) {
      if (res.status === 409) setErr("An account with this email already exists.");
      else setErr(res.error || "Could not create the account.");
      return;
    }
    toast.success(`${name} joined the register`, { description: `${ROLE_LABELS[role as Role]} · ${email} · share the password securely.` });
    close();
    await reload();
  }

  return (
    <Dialog open={open} onOpenChange={v => (v ? onOpenChange(true) : close())}>
      <DialogContent className="rounded-2xl sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-serif">Add management account</DialogTitle>
          <DialogDescription>Creates a sign-in for one of the five management desks or a teacher.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3.5">
          <div className="grid gap-1.5">
            <Label htmlFor="acc-email">Email *</Label>
            <Input id="acc-email" type="email" placeholder="name@pinehills.edu.pk" value={email} onChange={e => setEmail(e.target.value)} autoComplete="off" aria-required />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="acc-name">Full name *</Label>
            <Input id="acc-name" placeholder="e.g. Ayesha Khan" value={name} onChange={e => setName(e.target.value)} aria-required />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="acc-role">Role *</Label>
            <Select value={role} onValueChange={setRole}>
              <SelectTrigger id="acc-role" aria-label="Account role" className="w-full">
                <SelectValue placeholder="Select a role" />
              </SelectTrigger>
              <SelectContent>
                {MANAGEMENT_ROLES.map(r => (
                  <SelectItem key={r} value={r}>{ROLE_LABELS[r]}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="acc-password">Password * <span className="font-normal text-muted-foreground">(min 6)</span></Label>
            <div className="relative">
              <Input
                id="acc-password" type={show ? "text" : "password"} value={password}
                onChange={e => setPassword(e.target.value)} autoComplete="new-password" aria-required className="pr-10"
              />
              <button
                type="button" onClick={() => setShow(s => !s)}
                aria-label={show ? "Hide password" : "Show password"}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              >
                {show ? <EyeOff size={15} aria-hidden /> : <Eye size={15} aria-hidden />}
              </button>
            </div>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="acc-designation">Designation <span className="font-normal text-muted-foreground">(optional)</span></Label>
            <Input id="acc-designation" placeholder="e.g. Exam Controller" value={designation} onChange={e => setDesignation(e.target.value)} />
          </div>
          {err && <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-[12px] font-semibold text-destructive">{err}</p>}
        </div>
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={close} className="rounded-xl">Cancel</Button>
          <Button onClick={submit} disabled={busy} className="rounded-xl">
            {busy ? "Creating…" : "Create account"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ---- Reset password dialog (MD only) — remounted per target via key ----
function ResetPasswordDialog({ target, onClose, reload }: { target: SafeUser | null; onClose: () => void; reload: () => Promise<void> }) {
  const [pw, setPw] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function submit() {
    if (!target) return;
    if (pw.length < 6) { setErr("Password needs at least 6 characters."); return; }
    setBusy(true);
    const res = await api<{ user: SafeUser }>(`/api/accounts/${target.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password: pw }),
    });
    setBusy(false);
    if (!res.ok) {
      setErr(res.error || "Could not reset the password.");
      return;
    }
    toast.success(`Password reset for ${target.name}`, { description: "Share it through a secure channel." });
    onClose();
    await reload();
  }

  return (
    <Dialog open={!!target} onOpenChange={v => (!v ? onClose() : undefined)}>
      <DialogContent className="rounded-2xl sm:max-w-sm">
        <DialogHeader>
          <DialogTitle className="font-serif">Reset password</DialogTitle>
          <DialogDescription>
            {target ? `${target.name} · ${target.email}` : ""} — signs in with the new password immediately.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-1.5">
          <Label htmlFor="reset-pw">New password *</Label>
          <div className="relative">
            <Input
              id="reset-pw" type={show ? "text" : "password"} value={pw}
              onChange={e => { setPw(e.target.value); setErr(null); }}
              autoComplete="new-password" aria-required className="pr-10"
            />
            <button
              type="button" onClick={() => setShow(s => !s)}
              aria-label={show ? "Hide password" : "Show password"}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
            >
              {show ? <EyeOff size={15} aria-hidden /> : <Eye size={15} aria-hidden />}
            </button>
          </div>
          {err && <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-[12px] font-semibold text-destructive">{err}</p>}
        </div>
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={onClose} className="rounded-xl">Cancel</Button>
          <Button onClick={submit} disabled={busy} className="rounded-xl">{busy ? "Resetting…" : "Reset password"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ---- Delete account confirm (MD only) ----
function DeleteAccountDialog({ target, onClose, onConfirm, busy }: { target: SafeUser | null; onClose: () => void; onConfirm: (u: SafeUser) => void; busy: boolean }) {
  return (
    <Dialog open={!!target} onOpenChange={v => (!v ? onClose() : undefined)}>
      <DialogContent className="rounded-2xl sm:max-w-sm">
        <DialogHeader>
          <DialogTitle className="font-serif">Delete account</DialogTitle>
          <DialogDescription>
            {target ? `${target.name} (${ROLE_LABELS[target.role]}) will permanently lose sign-in. This cannot be undone.` : ""}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={onClose} className="rounded-xl">Keep account</Button>
          <Button
            variant="destructive"
            onClick={() => target && onConfirm(target)}
            disabled={busy}
            aria-label={`Confirm deletion of ${target?.name || "account"}`}
            className="rounded-xl"
          >
            {busy ? "Deleting…" : "Delete forever"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ------------------------------------------------------------
// HEAD PERMISSIONS TAB — 5 roles × 12 module heads (MD only)
// moduleAccess[role] = REVOKED head keys · missing role = full access
// ------------------------------------------------------------
function HeadsTab({ settings, onSettings }: { settings: CmsSettings | null; onSettings: (s: CmsSettings) => void }) {
  // optimistic override over the server truth — null = render server settings as-is
  const [override, setOverride] = useState<Partial<Record<Role, string[]>> | null>(null);
  const [busy, setBusy] = useState(false);
  const reduced = useReducedMotion();
  const access = override ?? settings?.moduleAccess ?? {};

  const allowed = useCallback(
    (role: Role, key: ModuleKey) => role === "SUPREME_MD" || !(access[role] || []).includes(key),
    [access],
  );

  async function patch(next: Partial<Record<Role, string[]>>, msg?: string) {
    setOverride(next);
    setBusy(true);
    const res = await api<{ settings: CmsSettings }>("/api/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ moduleAccess: next }),
    });
    setBusy(false);
    if (!res.ok) {
      setOverride(null); // fall back to the last server truth
      toast.error(res.error || "Could not save head access");
      return;
    }
    if (res.data?.settings) onSettings(res.data.settings);
    setOverride(null); // server truth now flows through props
    toast.success(msg || "Head access updated");
  }

  function toggle(role: Role, key: ModuleKey) {
    const list = access[role] || [];
    const nextList = list.includes(key) ? list.filter(k => k !== key) : [...list, key];
    const verb = list.includes(key) ? "granted" : "revoked";
    patch({ ...access, [role]: nextList }, `${MODULE_LABELS[key]} ${verb} for ${ROLE_LABELS[role]}`);
  }

  function setAll(role: Role, grant: boolean) {
    const next: Partial<Record<Role, string[]>> = { ...access, [role]: grant ? [] : [...MODULE_KEYS] };
    patch(next, grant ? `All heads granted to ${ROLE_LABELS[role]}` : `All heads revoked from ${ROLE_LABELS[role]}`);
  }

  const stagger = { hidden: {}, show: { transition: { staggerChildren: reduced ? 0 : 0.03 } } };
  const rise = { hidden: { opacity: 0, y: 8 }, show: { opacity: 1, y: 0, transition: { duration: 0.25 } } };

  return (
    <motion.div variants={stagger} initial="hidden" animate="show" className="space-y-4">
      <motion.div
        variants={rise}
        role="note"
        className="flex items-start gap-2.5 rounded-xl border border-gold/25 bg-gold/8 p-3 text-[12px] text-foreground/85"
      >
        <Info size={14} className="mt-0.5 shrink-0 text-gold" aria-hidden />
        <p>
          Head access applies to API gates — sidebar filtering arrives with role sessions refresh.
          A missing role means full access; each switch below revokes or restores that single head.
        </p>
      </motion.div>

      <motion.div variants={rise} className="overflow-hidden rounded-2xl border border-border/70 bg-card">
        <div className="overflow-x-auto">
          <Table className="min-w-[680px]">
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="w-[200px]">Module head</TableHead>
                {MANAGEMENT_ROLES.map(role => {
                  const granted = grantedHeads(role, access);
                  const mdCol = role === "SUPREME_MD";
                  return (
                    <TableHead key={role} className="text-center">
                      <div className="flex flex-col items-center gap-1">
                        <span className={`flex items-center gap-1 text-[11px] font-bold ${mdCol ? "text-gold" : ""}`}>
                          {mdCol && <Crown size={11} aria-hidden />}
                          {ROLE_LABELS[role]}
                          {mdCol && <Lock size={9} aria-hidden />}
                        </span>
                        <span className="text-[10px] font-semibold text-muted-foreground" aria-label={`${granted} of ${MODULE_KEYS.length} heads granted`}>
                          {granted}/{MODULE_KEYS.length}
                        </span>
                        {!mdCol && (
                          <span className="flex gap-1">
                            <Button
                              variant="ghost" size="sm"
                              onClick={() => setAll(role, true)} disabled={busy}
                              aria-label={`Grant all heads to ${ROLE_LABELS[role]}`} title="Grant all"
                              className="h-6 w-6 p-0 text-muted-foreground hover:bg-primary/10 hover:text-primary"
                            >
                              <CheckCheck size={12} aria-hidden />
                            </Button>
                            <Button
                              variant="ghost" size="sm"
                              onClick={() => setAll(role, false)} disabled={busy}
                              aria-label={`Revoke all heads from ${ROLE_LABELS[role]}`} title="Revoke all"
                              className="h-6 w-6 p-0 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                            >
                              <Ban size={12} aria-hidden />
                            </Button>
                          </span>
                        )}
                      </div>
                    </TableHead>
                  );
                })}
              </TableRow>
            </TableHeader>
            <TableBody>
              {MODULE_KEYS.map(key => (
                <TableRow key={key}>
                  <TableCell>
                    <p className="text-[13px] font-bold">{MODULE_LABELS[key]}</p>
                    <p className="font-mono text-[10px] text-muted-foreground">{key}</p>
                  </TableCell>
                  {MANAGEMENT_ROLES.map(role => {
                    const on = allowed(role, key);
                    const locked = role === "SUPREME_MD";
                    return (
                      <TableCell key={role} className="text-center">
                        <Switch
                          checked={on}
                          disabled={locked || busy}
                          onCheckedChange={() => toggle(role, key)}
                          aria-label={`${MODULE_LABELS[key]} — ${locked ? "always granted for the Supreme MD" : `${on ? "granted" : "revoked"} for ${ROLE_LABELS[role]}`}`}
                          className={locked ? "cursor-not-allowed opacity-90 data-[state=checked]:bg-gold" : undefined}
                        />
                      </TableCell>
                    );
                  })}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </motion.div>

      <motion.p variants={rise} className="flex items-start gap-2 rounded-xl border border-border/70 bg-secondary/50 p-3 text-[12px] text-muted-foreground" role="note">
        <ShieldCheck size={13} className="mt-0.5 shrink-0 text-primary" aria-hidden />
        The Supreme MD always holds full access — that column is locked on for safety, and system settings stay MD-gated regardless of this matrix.
      </motion.p>
    </motion.div>
  );
}
