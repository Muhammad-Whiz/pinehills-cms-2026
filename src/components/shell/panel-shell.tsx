"use client";

// ============================================================
// PINE HILLS CMS 2026 — Panel shell
// Refined sidebar, sticky topbar with Pico + island, sticky
// footer. Role-aware navigation, mobile-first responsive.
// ============================================================
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  LayoutDashboard, Users, Briefcase, BookOpenCheck, CalendarCheck,
  Wallet, CalendarRange, Radio, Building2, Settings, LogOut, Menu, X,
  Sparkles, ChevronDown, Layers, FileBarChart2,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DynamicIsland, type IslandNotification } from "@/components/island";
import { DinoEyes } from "@/components/eyes";
import { PicoPet } from "@/components/pico";
import type { SessionUser } from "@/lib/auth";

interface NavItem {
  href: string;
  label: string;
  icon: typeof Users;
  roles: string[];
  sub?: { label: string; href: string }[];
}

const NAV: NavItem[] = [
  { href: "/panel", label: "Dashboard", icon: LayoutDashboard, roles: ["SUPREME_MD", "HR", "ADMISSION", "ACCOUNTS", "PRINCIPAL", "TEACHER", "STUDENT", "PARENT"] },
  {
    href: "/panel/students", label: "Students", icon: Users,
    roles: ["SUPREME_MD", "HR", "ADMISSION", "ACCOUNTS", "PRINCIPAL", "TEACHER"],
    sub: [
      { label: "Overall Overview", href: "/panel/students?tab=overview" },
      { label: "Enrolled", href: "/panel/students?tab=enrolled" },
      { label: "New Admissions", href: "/panel/students?tab=admissions" },
      { label: "Results", href: "/panel/students?tab=results" },
      { label: "New Entry", href: "/panel/students?tab=new" },
    ],
  },
  {
    href: "/panel/staff", label: "Staff & HR", icon: Briefcase,
    roles: ["SUPREME_MD", "HR", "ACCOUNTS"],
    sub: [
      { label: "Overall", href: "/panel/staff?tab=overall" },
      { label: "Lecturers", href: "/panel/staff?tab=lecturer" },
      { label: "Class Four", href: "/panel/staff?tab=class-four" },
      { label: "Guards", href: "/panel/staff?tab=guard" },
      { label: "Employee Records", href: "/panel/staff?tab=records" },
      { label: "Attendance Logs", href: "/panel/staff?tab=attendance" },
      { label: "Leave Tracking", href: "/panel/staff?tab=leaves" },
      { label: "Recruitment", href: "/panel/staff?tab=recruitment" },
    ],
  },
  { href: "/panel/exams", label: "AI & Exams", icon: BookOpenCheck, roles: ["SUPREME_MD", "ADMISSION", "PRINCIPAL", "TEACHER", "STUDENT"] },
  { href: "/panel/attendance", label: "Attendance", icon: CalendarCheck, roles: ["SUPREME_MD", "HR", "ADMISSION", "PRINCIPAL", "TEACHER"] },
  { href: "/panel/finance", label: "Fees & Finance", icon: Wallet, roles: ["SUPREME_MD", "ACCOUNTS", "STUDENT", "PARENT"] },
  { href: "/panel/heads", label: "Fee Heads", icon: Layers, roles: ["SUPREME_MD", "ACCOUNTS"] },
  { href: "/panel/reports", label: "Reports & PDFs", icon: FileBarChart2, roles: ["SUPREME_MD", "ACCOUNTS", "PRINCIPAL", "HR"] },
  { href: "/panel/lms", label: "LMS & Timetable", icon: CalendarRange, roles: ["SUPREME_MD", "ADMISSION", "ACCOUNTS", "PRINCIPAL", "TEACHER", "STUDENT", "PARENT"] },
  { href: "/panel/comms", label: "Communication", icon: Radio, roles: ["SUPREME_MD", "HR", "ADMISSION", "ACCOUNTS", "PRINCIPAL"] },
  { href: "/panel/campus", label: "Campus Ops", icon: Building2, roles: ["SUPREME_MD", "HR", "ADMISSION", "ACCOUNTS"] },
  { href: "/panel/settings", label: "Settings", icon: Settings, roles: ["SUPREME_MD", "HR", "ADMISSION", "ACCOUNTS", "PRINCIPAL", "TEACHER", "STUDENT", "PARENT"] },
];

const mountedStore = {
  subscribe: () => () => {},
  getClient: () => true,
  getServer: () => false,
};

export function PanelShell({ user, children }: { user: SessionUser; children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifs, setNotifs] = useState<IslandNotification[]>([]);
  const [pico, setPico] = useState<"idle" | "happy">("idle");
  const reduced = useReducedMotion();
  const mounted = useSyncExternalStore(mountedStore.subscribe, mountedStore.getClient, mountedStore.getServer);

  const loadNotifs = useCallback(() => {
    fetch("/api/notifications")
      .then(r => (r.ok ? r.json() : null))
      .then(d => { if (d?.notifications) setNotifs(d.notifications); })
      .catch(() => {});
  }, []);

  useEffect(() => { loadNotifs(); const t = setInterval(loadNotifs, 45000); return () => clearInterval(t); }, [loadNotifs]);

  const markRead = async (id: string) => {
    setNotifs(ns => ns.map(n => (n.id === id ? { ...n, read: true } : n)));
    await fetch("/api/notifications", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id }) }).catch(() => {});
  };
  const markAll = async () => {
    setNotifs(ns => ns.map(n => ({ ...n, read: true })));
    await fetch("/api/notifications", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ all: true }) }).catch(() => {});
  };

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    toast.success("Signed out — see you soon");
    router.push("/");
    router.refresh();
  }

  const nav = NAV.filter(n => n.roles.includes(user.role));
  const active = nav.find(n => (n.href === "/panel" ? pathname === "/panel" : pathname.startsWith(n.href)));
  // current tab (query) — drives the expanded sub-head highlight
  const searchParams = useSearchParams();
  const activeSubKey = `${pathname}${searchParams.toString() ? `?${searchParams.toString()}` : ""}`;

  const SidebarContent = (
    <nav aria-label="Primary" className="flex h-full flex-col">
      <div className="flex items-center gap-2.5 px-5 pb-5 pt-6">
        <Image src="/pinehills-logo.png" alt="Pine Hills crest" width={34} height={33} className="rounded-lg ring-1 ring-black/5" />
        <div className="leading-tight">
          <p className="font-serif text-[14.5px] font-bold text-foreground">PINE HILLS</p>
          <p className="text-[8.5px] font-bold uppercase tracking-[0.2em] text-muted-foreground">CMS 2026</p>
        </div>
      </div>

      <div className="mx-4 mb-3 rounded-2xl border border-border/70 bg-gradient-to-br from-primary/6 to-gold/10 p-3.5">
        <div className="flex items-center justify-between">
          <div className="min-w-0">
            <p className="truncate text-[13px] font-bold text-foreground">{user.name}</p>
            <p className="truncate text-[10.5px] font-medium uppercase tracking-wider text-muted-foreground">
              {user.designation || user.role}
            </p>
          </div>
          <DinoEyes size={12} mood={pico} />
        </div>
      </div>

      <div className="flex-1 space-y-0.5 overflow-y-auto px-3 pb-4">
        {nav.map(item => {
          const isActive = item.href === "/panel" ? pathname === "/panel" : pathname.startsWith(item.href);
          const expanded = isActive && !!item.sub;
          return (
            <div key={item.href}>
              <Link
                href={item.href}
                onClick={() => setMobileOpen(false)}
                aria-current={isActive ? "page" : undefined}
                className={`group relative flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-[13.5px] font-medium transition-all focus-visible:outline ${
                  isActive
                    ? "bg-primary text-primary-foreground shadow-[0_8px_20px_-8px_rgba(11,61,46,0.5)]"
                    : "text-foreground/70 hover:bg-secondary hover:text-foreground"
                }`}
              >
                <item.icon size={16.5} strokeWidth={2} aria-hidden className={isActive ? "" : "text-muted-foreground group-hover:text-foreground"} />
                {item.label}
                {item.sub && (
                  <ChevronDown
                    size={13}
                    aria-hidden
                    className={`ml-auto transition-transform duration-200 ${expanded ? "rotate-180" : ""} ${isActive ? "text-primary-foreground/70" : "text-muted-foreground/50"}`}
                  />
                )}
              </Link>
              <AnimatePresence initial={false}>
                {expanded && item.sub && (
                  <motion.div
                    initial={reduced ? false : { height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.22, ease: "easeOut" }}
                    className="overflow-hidden"
                  >
                    <div className="ml-5 mt-0.5 space-y-px border-l-2 border-border/80 pl-3">
                      {item.sub.map(s => {
                        const subActive = activeSubKey === s.href;
                        return (
                          <Link
                            key={s.href}
                            href={s.href}
                            onClick={() => setMobileOpen(false)}
                            aria-current={subActive ? "true" : undefined}
                            className={`block rounded-lg px-2.5 py-[7px] text-[12px] font-medium transition-all focus-visible:outline ${
                              subActive
                                ? "bg-primary/8 text-primary"
                                : "text-foreground/55 hover:bg-secondary hover:text-foreground"
                            }`}
                          >
                            {s.label}
                          </Link>
                        );
                      })}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          );
        })}
      </div>

      <div className="border-t border-border/70 p-3">
        <button
          type="button"
          onClick={logout}
          className="flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-[13.5px] font-medium text-foreground/60 transition-colors hover:bg-destructive/8 hover:text-destructive focus-visible:outline"
        >
          <LogOut size={16} aria-hidden />
          Sign out
        </button>
      </div>
    </nav>
  );

  return (
    <div className="flex min-h-screen flex-col bg-background">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[248px] border-r border-border/70 bg-card lg:block">
        {SidebarContent}
      </aside>

      {/* Mobile drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <>
            <motion.div
              className="fixed inset-0 z-40 bg-black/40 lg:hidden"
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              onClick={() => setMobileOpen(false)}
              aria-hidden
            />
            <motion.aside
              className="fixed inset-y-0 left-0 z-50 w-[270px] bg-card shadow-2xl lg:hidden"
              initial={{ x: -280 }} animate={{ x: 0 }} exit={{ x: -280 }}
              transition={{ type: "spring", stiffness: 300, damping: 30 }}
              aria-label="Primary mobile navigation"
            >
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="absolute right-3 top-4 rounded-full p-2 text-muted-foreground hover:bg-secondary focus-visible:outline"
                aria-label="Close menu"
              >
                <X size={16} />
              </button>
              {SidebarContent}
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      {/* Pico — the campus pet */}
      <PicoPet />

      {/* Island */}
      <DynamicIsland
        variant="panel"
        notifications={notifs}
        onMarkRead={markRead}
        onMarkAllRead={markAll}
        subtitle={active ? active.label : "Campus live"}
        onPicoPoke={() => { setPico("happy"); setTimeout(() => setPico("idle"), 2400); toast("Pico is happy", { description: "The campus robot dino appreciates you." }); }}
      />

      {/* Main column */}
      <div className="flex flex-1 flex-col lg:pl-[248px]">
        {/* Topbar */}
        <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-border/60 bg-background/85 px-4 backdrop-blur-md sm:px-6">
          <Button
            variant="ghost" size="icon" className="lg:hidden"
            onClick={() => setMobileOpen(true)}
            aria-label="Open menu"
          >
            <Menu size={18} />
          </Button>
          <div className="flex min-w-0 items-center gap-2">
            {active && <active.icon size={16} className="text-primary" aria-hidden />}
            <h1 className="truncate text-[14.5px] font-bold tracking-tight">{active?.label || "Panel"}</h1>
          </div>
          <div className="ml-auto flex items-center gap-2">
            <span className="hidden items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1.5 text-[11px] font-semibold text-muted-foreground sm:flex">
              <Sparkles size={11} className="text-gold" aria-hidden />
              CMS 2026 · Live
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-primary text-[11px] font-bold text-primary-foreground" aria-hidden>
              {user.name.split(" ").map(w => w[0]).slice(0, 2).join("")}
            </span>
          </div>
        </header>

        {/* Page */}
        <main className="flex-1 px-4 pb-10 pt-5 sm:px-6 lg:px-8" id="main-content">
          {mounted ? children : (
            <div className="flex min-h-[50vh] flex-col items-center justify-center gap-4" aria-busy="true" aria-label="Loading campus panel">
              <Image src="/pinehills-logo.png" alt="" width={56} height={55} className="animate-pulse rounded-xl shadow-md ring-1 ring-black/5" />
              <p className="font-script text-[2rem] leading-none text-primary">Pine Hills</p>
              <p className="text-[11px] font-bold uppercase tracking-[0.24em] text-muted-foreground">Preparing your campus…</p>
            </div>
          )}
        </main>

        {/* Sticky footer */}
        <footer className="mt-auto border-t border-border/60 bg-card/60 py-3">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 text-[10.5px] text-muted-foreground sm:px-6">
            <p>© 2026 Pine Hills Institute of Nursing &amp; Allied Health Sciences · Mandian, Abbottabad</p>
            <p className="flex items-center gap-1.5">
              Crafted with
              <span className="font-script text-[14px] leading-none text-primary">CMS 2026</span>
              · All modules live
            </p>
          </div>
        </footer>
      </div>
    </div>
  );
}
