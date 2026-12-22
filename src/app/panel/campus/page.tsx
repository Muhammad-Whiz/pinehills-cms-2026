"use client";

// ============================================================
// CAMPUS OPERATIONS — inventory, vendors, hostel, transport,
// front desk visitors. Tabbed luxury layout.
// APIs (contracts preserved verbatim):
//   GET/POST /api/inventory, PATCH /api/inventory/:id {delta}
//   GET/POST /api/vendors
//   GET/POST /api/hostel
//   GET/POST /api/transport
//   GET/POST /api/visitors, PATCH /api/visitors/:id (check-out)
// ============================================================
import { useCallback, useEffect, useMemo, useState } from "react";
import { motion, MotionConfig, useReducedMotion } from "framer-motion";
import {
  UserCheck, BedDouble, Bus, LogOut, Plus, Clock, Package, TriangleAlert,
  Store, Phone, Mail, Users, Loader2, Boxes, Minus, History, DoorOpen,
} from "lucide-react";
import { toast } from "sonner";
import { ModuleHeader, PageFade, EmptyState, StatusChip, StatCard } from "@/components/shell/kit";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ScrollArea } from "@/components/ui/scroll-area";
import { timeAgo, todayISO } from "@/lib/format";
import type { LucideIcon } from "lucide-react";
import type { Visitor, HostelRoom, TransportRoute, InventoryItem, Vendor } from "@/lib/types";

const FACILITY_ROLES = ["SUPREME_MD", "ACCOUNTS", "HR"];

function SectionEmpty({ icon: Icon, title, sub, action }: {
  icon: LucideIcon;
  title: string; sub?: string; action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center">
      <EmptyState icon={Icon} title={title} sub={sub} />
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

function RowSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="space-y-2" aria-busy="true">
      {Array.from({ length: rows }).map((_, i) => <Skeleton key={i} className="h-[52px] rounded-xl" />)}
    </div>
  );
}

export default function CampusPage() {
  const [visitors, setVisitors] = useState<Visitor[] | null>(null);
  const [rooms, setRooms] = useState<HostelRoom[] | null>(null);
  const [routes, setRoutes] = useState<TransportRoute[] | null>(null);
  const [inventory, setInventory] = useState<InventoryItem[] | null>(null);
  const [vendors, setVendors] = useState<Vendor[] | null>(null);
  const [role, setRole] = useState("");
  const [showEarlier, setShowEarlier] = useState(false);

  const [vOpen, setVOpen] = useState(false);
  const [iOpen, setIOpen] = useState(false);
  const [dOpen, setDOpen] = useState(false);
  const [rOpen, setROpen] = useState(false);
  const [tOpen, setTOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const [nv, setNv] = useState({ name: "", phone: "", purpose: "", personToMeet: "Front Desk" });
  const [ni, setNi] = useState({ item: "", category: "General", qty: "", unit: "pcs", minQty: "", location: "Store" });
  const [nd, setNd] = useState({ name: "", category: "General", phone: "", email: "", note: "" });
  const [nr, setNr] = useState({ roomNo: "", block: "Block A", capacity: "2", occupied: "0" });
  const [nt, setNt] = useState({ name: "", vehicleNo: "", driver: "", phone: "", seats: "20", stops: "" });

  const reduced = useReducedMotion();
  const stagger = (i: number) => ({ delay: reduced ? 0 : i * 0.045, duration: 0.3 });

  const loadVisitors = useCallback(() => {
    fetch("/api/visitors").then(r => r.json()).then(d => setVisitors(d.visitors || [])).catch(() => setVisitors([]));
  }, []);
  const loadRooms = useCallback(() => {
    fetch("/api/hostel").then(r => r.json()).then(d => setRooms(d.rooms || [])).catch(() => setRooms([]));
  }, []);
  const loadRoutes = useCallback(() => {
    fetch("/api/transport").then(r => r.json()).then(d => setRoutes(d.routes || [])).catch(() => setRoutes([]));
  }, []);
  const loadInventory = useCallback(() => {
    fetch("/api/inventory").then(r => r.json()).then(d => setInventory(d.inventory || [])).catch(() => setInventory([]));
  }, []);
  const loadVendors = useCallback(() => {
    fetch("/api/vendors").then(r => r.json()).then(d => setVendors(d.vendors || [])).catch(() => setVendors([]));
  }, []);

  useEffect(() => {
    loadVisitors(); loadRooms(); loadRoutes(); loadInventory(); loadVendors();
    fetch("/api/auth/me").then(r => (r.ok ? r.json() : null)).then(d => setRole(d?.user?.role || "")).catch(() => {});
  }, [loadVisitors, loadRooms, loadRoutes, loadInventory, loadVendors]);

  const canManageFacilities = FACILITY_ROLES.includes(role);

  // ------------------------------------------------------------- actions
  async function checkIn() {
    if (!nv.name.trim()) { toast.error("Visitor name required"); return; }
    setSaving(true);
    const res = await fetch("/api/visitors", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(nv) });
    setSaving(false);
    if (res.ok) { toast.success("Visitor checked in"); setVOpen(false); setNv({ name: "", phone: "", purpose: "", personToMeet: "Front Desk" }); loadVisitors(); }
    else toast.error("Could not check in the visitor");
  }

  async function checkOut(v: Visitor) {
    const res = await fetch(`/api/visitors/${v.id}`, { method: "PATCH" });
    if (res.ok) { toast.success(`${v.name} checked out`); loadVisitors(); }
    else toast.error("Could not check out");
  }

  async function addItem() {
    if (!ni.item.trim()) { toast.error("Item name required"); return; }
    setSaving(true);
    const res = await fetch("/api/inventory", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...ni, qty: Number(ni.qty) || 0, minQty: Number(ni.minQty) || 0 }),
    });
    setSaving(false);
    if (res.ok) {
      toast.success("Item added to the store");
      setIOpen(false); setNi({ item: "", category: "General", qty: "", unit: "pcs", minQty: "", location: "Store" });
      loadInventory();
    } else toast.error(res.status === 403 ? "Your role can't manage inventory" : "Could not add the item");
  }

  async function adjustQty(item: InventoryItem, delta: number) {
    // optimistic — rollback via reload if the server refuses
    setInventory(prev => (prev ? prev.map(i => (i.id === item.id ? { ...i, qty: Math.max(0, i.qty + delta) } : i)) : prev));
    const res = await fetch(`/api/inventory/${item.id}`, {
      method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ delta }),
    });
    if (!res.ok) { toast.error("Could not update stock"); loadInventory(); }
  }

  async function addVendor() {
    if (!nd.name.trim()) { toast.error("Vendor name required"); return; }
    setSaving(true);
    const res = await fetch("/api/vendors", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(nd) });
    setSaving(false);
    if (res.ok) {
      toast.success("Vendor saved to the directory");
      setDOpen(false); setNd({ name: "", category: "General", phone: "", email: "", note: "" });
      loadVendors();
    } else toast.error(res.status === 403 ? "Your role can't manage vendors" : "Could not save the vendor");
  }

  async function addRoom() {
    if (!nr.roomNo.trim()) { toast.error("Room number required"); return; }
    setSaving(true);
    const res = await fetch("/api/hostel", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...nr, capacity: Number(nr.capacity) || 2, occupied: Number(nr.occupied) || 0 }),
    });
    setSaving(false);
    if (res.ok) {
      toast.success("Room added");
      setROpen(false); setNr({ roomNo: "", block: "Block A", capacity: "2", occupied: "0" });
      loadRooms();
    } else toast.error(res.status === 403 ? "Your role can't manage the hostel" : "Could not add the room");
  }

  async function addRoute() {
    if (!nt.name.trim()) { toast.error("Route name required"); return; }
    setSaving(true);
    const res = await fetch("/api/transport", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...nt, seats: Number(nt.seats) || 20 }),
    });
    setSaving(false);
    if (res.ok) {
      toast.success("Route added");
      setTOpen(false); setNt({ name: "", vehicleNo: "", driver: "", phone: "", seats: "20", stops: "" });
      loadRoutes();
    } else toast.error(res.status === 403 ? "Your role can't manage transport" : "Could not add the route");
  }

  // ------------------------------------------------------------- derived
  const today = todayISO();
  const todayVisitors = useMemo(() => (visitors || []).filter(v => v.checkIn.slice(0, 10) === today), [visitors, today]);
  const earlierVisitors = useMemo(() => (visitors || []).filter(v => v.checkIn.slice(0, 10) !== today), [visitors, today]);
  const insideNow = (visitors || []).filter(v => !v.checkOut).length;

  const beds = (rooms || []).reduce((a, r) => a + r.capacity, 0);
  const occupied = (rooms || []).reduce((a, r) => a + r.occupied, 0);
  const occupancyPct = beds > 0 ? Math.round((occupied / beds) * 100) : 0;

  const lowStock = useMemo(() => (inventory || []).filter(i => i.qty < i.minQty), [inventory]);
  const sortedInventory = useMemo(
    () => [...(inventory || [])].sort((a, b) => (a.qty < a.minQty ? 0 : 1) - (b.qty < b.minQty ? 0 : 1) || a.item.localeCompare(b.item)),
    [inventory],
  );

  return (
    <MotionConfig reducedMotion="user">
      <PageFade>
        <ModuleHeader title="Campus Operations" sub="Store, vendors, hostel, transport and the front-desk register — the operational heartbeat.">
          <Button onClick={() => setVOpen(true)} className="rounded-xl bg-primary text-primary-foreground hover:bg-primary/90">
            <UserCheck size={15} className="mr-1.5" aria-hidden /> Check in visitor
          </Button>
        </ModuleHeader>

        {/* stat header — every figure from live records */}
        <div className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard icon={Boxes} label="Items tracked" value={inventory === null ? "—" : String(inventory.length)} hint="inventory catalog" tone="pine" />
          <StatCard icon={TriangleAlert} label="Low stock" value={inventory === null ? "—" : String(lowStock.length)}
            hint={lowStock.length ? "reorder soon" : "all above minimum"} tone={lowStock.length ? "rose" : "gold"} delay={0.05} />
          <StatCard icon={BedDouble} label="Hostel occupancy" value={rooms === null ? "—" : beds ? `${occupancyPct}%` : "—"}
            hint={rooms === null ? undefined : beds ? `${occupied} of ${beds} beds · ${rooms.length} rooms` : "no rooms yet"} tone="gold" delay={0.1} />
          <StatCard icon={UserCheck} label="Visitors today" value={visitors === null ? "—" : String(todayVisitors.length)}
            hint={`${insideNow} on campus now`} tone="slate" delay={0.15} />
        </div>

        <Tabs defaultValue="inventory">
          <TabsList className="rounded-xl bg-secondary p-1">
            <TabsTrigger value="inventory" className="rounded-lg text-[12.5px] font-semibold">Inventory</TabsTrigger>
            <TabsTrigger value="vendors" className="rounded-lg text-[12.5px] font-semibold">Vendors</TabsTrigger>
            <TabsTrigger value="hostel" className="rounded-lg text-[12.5px] font-semibold">Hostel</TabsTrigger>
            <TabsTrigger value="transport" className="rounded-lg text-[12.5px] font-semibold">Transport</TabsTrigger>
            <TabsTrigger value="desk" className="rounded-lg text-[12.5px] font-semibold">Visitors</TabsTrigger>
          </TabsList>

          {/* ------------------------------------------------ INVENTORY */}
          <TabsContent value="inventory" className="space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-[12px] text-muted-foreground">
                {inventory !== null && inventory.length > 0 && (
                  <><span className="font-semibold text-foreground">{inventory.length}</span> items · minimum levels watched automatically</>
                )}
              </p>
              <Button variant="outline" size="sm" onClick={() => setIOpen(true)} className="rounded-xl">
                <Plus size={13} className="mr-1" aria-hidden /> Add item
              </Button>
            </div>
            {inventory === null ? (
              <RowSkeleton rows={6} />
            ) : inventory.length === 0 ? (
              <SectionEmpty
                icon={Package} title="The store register is empty"
                sub="Add the first item — stock levels turn amber the moment quantity dips below minimum."
                action={<Button onClick={() => setIOpen(true)} className="rounded-xl bg-primary text-primary-foreground hover:bg-primary/90"><Plus size={14} className="mr-1.5" aria-hidden /> Add the first inventory item</Button>}
              />
            ) : (
              <div className="overflow-hidden rounded-2xl border border-border/70 bg-card">
                <ScrollArea className="max-h-[54vh]">
                  <Table>
                    <TableHeader className="sticky top-0 z-10 bg-card shadow-[0_1px_0_0_var(--border)]">
                      <TableRow>
                        <TableHead>Item</TableHead>
                        <TableHead className="w-[190px]">Stock level</TableHead>
                        <TableHead className="hidden sm:table-cell">Minimum</TableHead>
                        <TableHead className="hidden md:table-cell">Location</TableHead>
                        <TableHead className="text-right">Adjust</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {sortedInventory.map((it, i) => {
                        const low = it.qty < it.minQty;
                        const target = Math.max(it.minQty * 2, it.qty, 1);
                        const fill = Math.min(100, Math.round((it.qty / target) * 100));
                        return (
                          <motion.tr
                            key={it.id}
                            initial={reduced ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={stagger(i)}
                            className={low ? "bg-gold/[0.045]" : undefined}
                          >
                            <TableCell>
                              <p className="flex items-center gap-2 text-[13px] font-semibold">
                                {it.item}
                                {low && <Badge variant="outline" className="border-gold/30 bg-gold/10 text-[9px] text-gold">Low stock</Badge>}
                              </p>
                              <p className="text-[10.5px] text-muted-foreground">{it.category}</p>
                            </TableCell>
                            <TableCell>
                              <div className="flex items-center gap-2">
                                <div className="h-1.5 w-20 overflow-hidden rounded-full bg-secondary" role="img" aria-label={`${it.item} stock ${it.qty} of target ${target}`}>
                                  <div className={`h-full rounded-full ${low ? "bg-gold" : "bg-primary"}`} style={{ width: `${fill}%` }} />
                                </div>
                                <span className={`whitespace-nowrap text-[12px] font-bold ${low ? "text-gold" : ""}`}>
                                  {it.qty} <span className="font-medium text-muted-foreground">{it.unit}</span>
                                </span>
                              </div>
                            </TableCell>
                            <TableCell className="hidden text-[12px] text-muted-foreground sm:table-cell">{it.minQty} {it.unit}</TableCell>
                            <TableCell className="hidden text-[12px] text-muted-foreground md:table-cell">{it.location}</TableCell>
                            <TableCell className="text-right">
                              <div className="inline-flex items-center gap-1">
                                <Button variant="outline" size="icon" className="h-7 w-7 rounded-lg" onClick={() => adjustQty(it, -1)} aria-label={`Remove one ${it.item}`}>
                                  <Minus size={12} aria-hidden />
                                </Button>
                                <Button variant="outline" size="icon" className="h-7 w-7 rounded-lg" onClick={() => adjustQty(it, 1)} aria-label={`Add one ${it.item}`}>
                                  <Plus size={12} aria-hidden />
                                </Button>
                              </div>
                            </TableCell>
                          </motion.tr>
                        );
                      })}
                    </TableBody>
                  </Table>
                </ScrollArea>
              </div>
            )}
          </TabsContent>

          {/* -------------------------------------------------- VENDORS */}
          <TabsContent value="vendors" className="space-y-3">
            <div className="flex items-center justify-end">
              {canManageFacilities && (
                <Button variant="outline" size="sm" onClick={() => setDOpen(true)} className="rounded-xl">
                  <Plus size={13} className="mr-1" aria-hidden /> Add vendor
                </Button>
              )}
            </div>
            {vendors === null ? (
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3" aria-busy="true">
                {[0, 1, 2].map(i => <Skeleton key={i} className="h-[132px] rounded-2xl" />)}
              </div>
            ) : vendors.length === 0 ? (
              <SectionEmpty
                icon={Store} title="No vendors in the directory"
                sub="Lab suppliers, pharmacists, caterers — save the contacts your campus runs on."
                action={canManageFacilities && (
                  <Button onClick={() => setDOpen(true)} className="rounded-xl bg-primary text-primary-foreground hover:bg-primary/90">
                    <Plus size={14} className="mr-1.5" aria-hidden /> Add the first vendor
                  </Button>
                )}
              />
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {vendors.map((v, i) => (
                  <motion.div
                    key={v.id}
                    initial={reduced ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={stagger(i)}
                    className="rounded-2xl border border-border/70 bg-card p-5 transition-shadow hover:shadow-[0_6px_20px_-10px_rgba(16,22,19,0.18)]"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-[14px] font-bold leading-tight">{v.name}</p>
                      <Badge variant="outline" className="shrink-0 border-primary/20 bg-primary/5 text-[9.5px] text-primary">{v.category}</Badge>
                    </div>
                    <div className="mt-3 space-y-1.5 text-[12px] text-muted-foreground">
                      {v.phone && (
                        <a href={`tel:${v.phone}`} className="flex items-center gap-2 transition-colors hover:text-foreground focus-visible:outline">
                          <Phone size={12} aria-hidden /> <span className="font-mono">{v.phone}</span>
                        </a>
                      )}
                      {v.email && (
                        <a href={`mailto:${v.email}`} className="flex items-center gap-2 break-all transition-colors hover:text-foreground focus-visible:outline">
                          <Mail size={12} aria-hidden /> {v.email}
                        </a>
                      )}
                      {v.note && <p className="flex items-start gap-2 pt-1 italic leading-snug"><Clock size={12} className="mt-0.5 shrink-0" aria-hidden /> {v.note}</p>}
                    </div>
                  </motion.div>
                ))}
              </div>
            )}
          </TabsContent>

          {/* --------------------------------------------------- HOSTEL */}
          <TabsContent value="hostel" className="space-y-3">
            <div className="flex items-center justify-end">
              {canManageFacilities && (
                <Button variant="outline" size="sm" onClick={() => setROpen(true)} className="rounded-xl">
                  <Plus size={13} className="mr-1" aria-hidden /> Add room
                </Button>
              )}
            </div>
            {rooms === null ? (
              <div className="grid gap-3 sm:grid-cols-3 xl:grid-cols-4" aria-busy="true">
                {[0, 1, 2, 3].map(i => <Skeleton key={i} className="h-[124px] rounded-2xl" />)}
              </div>
            ) : rooms.length === 0 ? (
              <SectionEmpty
                icon={BedDouble} title="No hostel rooms registered"
                sub="Register rooms with their capacity — occupancy bars and the % stat light up as beds fill."
                action={canManageFacilities && (
                  <Button onClick={() => setROpen(true)} className="rounded-xl bg-primary text-primary-foreground hover:bg-primary/90">
                    <Plus size={14} className="mr-1.5" aria-hidden /> Register the first room
                  </Button>
                )}
              />
            ) : (
              <div className="grid gap-3 sm:grid-cols-3 xl:grid-cols-4">
                {rooms.map((r, i) => {
                  const pct = r.capacity ? Math.round((r.occupied / r.capacity) * 100) : 0;
                  return (
                    <motion.div
                      key={r.id}
                      initial={reduced ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={stagger(i)}
                      className="rounded-2xl border border-border/70 bg-card p-4 transition-shadow hover:shadow-[0_6px_20px_-10px_rgba(16,22,19,0.18)]"
                    >
                      <div className="flex items-center justify-between">
                        <p className="font-serif text-[15px] font-bold">{r.roomNo}</p>
                        <StatusChip status={r.status} />
                      </div>
                      <p className="mt-0.5 text-[11px] text-muted-foreground">{r.block}</p>
                      <div className="mt-3 flex items-center gap-1" aria-hidden>
                        {Array.from({ length: Math.min(r.capacity, 12) }).map((_, b) => (
                          <span key={b} className={`h-2.5 flex-1 rounded-full ${b < Math.min(r.occupied, 12) ? "bg-primary" : "bg-secondary"}`} />
                        ))}
                      </div>
                      <div className="mt-2.5 flex items-center justify-between">
                        <p className="text-[11.5px] font-medium text-muted-foreground">{r.occupied} of {r.capacity} beds</p>
                        <span className="text-[11.5px] font-bold text-foreground/80">{pct}%</span>
                      </div>
                    </motion.div>
                  );
                })}
              </div>
            )}
          </TabsContent>

          {/* ------------------------------------------------ TRANSPORT */}
          <TabsContent value="transport" className="space-y-3">
            <div className="flex items-center justify-end">
              {canManageFacilities && (
                <Button variant="outline" size="sm" onClick={() => setTOpen(true)} className="rounded-xl">
                  <Plus size={13} className="mr-1" aria-hidden /> Add route
                </Button>
              )}
            </div>
            {routes === null ? (
              <div className="grid gap-3 lg:grid-cols-3" aria-busy="true">
                {[0, 1, 2].map(i => <Skeleton key={i} className="h-[210px] rounded-2xl" />)}
              </div>
            ) : routes.length === 0 ? (
              <SectionEmpty
                icon={Bus} title="No transport routes yet"
                sub="Add the van or bus routes — vehicle, driver contact and stop list in one card."
                action={canManageFacilities && (
                  <Button onClick={() => setTOpen(true)} className="rounded-xl bg-primary text-primary-foreground hover:bg-primary/90">
                    <Plus size={14} className="mr-1.5" aria-hidden /> Add the first route
                  </Button>
                )}
              />
            ) : (
              <div className="grid gap-3 lg:grid-cols-3">
                {routes.map((t, i) => (
                  <motion.div
                    key={t.id}
                    initial={reduced ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={stagger(i)}
                    className="rounded-2xl border border-border/70 bg-card p-5 transition-shadow hover:shadow-[0_6px_20px_-10px_rgba(16,22,19,0.18)]"
                  >
                    <div className="flex items-center justify-between">
                      <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary"><Bus size={17} aria-hidden /></span>
                      {t.vehicleNo && <span className="font-mono text-[11px] font-bold text-gold">{t.vehicleNo}</span>}
                    </div>
                    <p className="mt-3 text-[14px] font-bold">{t.name}</p>
                    <p className="mt-1 text-[12px] text-muted-foreground">Driver {t.driver || "—"}{t.phone ? <> · <a href={`tel:${t.phone}`} className="font-mono transition-colors hover:text-foreground">{t.phone}</a></> : null}</p>
                    {t.stops && (
                      <div className="mt-3 rounded-xl bg-secondary/70 px-3 py-2.5">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Route</p>
                        <p className="mt-0.5 text-[11.5px] leading-snug text-muted-foreground">{t.stops}</p>
                      </div>
                    )}
                    <p className="mt-3 flex items-center gap-1.5 text-[12px] font-semibold"><Users size={12.5} className="text-muted-foreground" aria-hidden /> {t.seats} seats</p>
                  </motion.div>
                ))}
              </div>
            )}
          </TabsContent>

          {/* -------------------------------------------------- VISITORS */}
          <TabsContent value="desk" className="space-y-3">
            {visitors === null ? (
              <RowSkeleton rows={5} />
            ) : todayVisitors.length === 0 && earlierVisitors.length === 0 ? (
              <SectionEmpty
                icon={DoorOpen} title="No visitors logged yet"
                sub="The front-desk register is open — check in the first visitor and track their stay."
                action={<Button onClick={() => setVOpen(true)} className="rounded-xl bg-primary text-primary-foreground hover:bg-primary/90"><UserCheck size={14} className="mr-1.5" aria-hidden /> Check in a visitor</Button>}
              />
            ) : (
              <>
                <div className="overflow-hidden rounded-2xl border border-border/70 bg-card">
                  <ScrollArea className="max-h-[46vh]">
                    <Table>
                      <TableHeader className="sticky top-0 z-10 bg-card shadow-[0_1px_0_0_var(--border)]">
                        <TableRow>
                          <TableHead>Visitor</TableHead>
                          <TableHead className="hidden md:table-cell">Purpose</TableHead>
                          <TableHead className="hidden sm:table-cell">Meeting</TableHead>
                          <TableHead>Check-in</TableHead>
                          <TableHead className="text-right">Status</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {todayVisitors.map((v, i) => (
                          <motion.tr
                            key={v.id}
                            initial={reduced ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={stagger(i)}
                          >
                            <TableCell>
                              <p className="text-[13px] font-semibold">{v.name}</p>
                              {v.phone && <p className="font-mono text-[10.5px] text-muted-foreground">{v.phone}</p>}
                            </TableCell>
                            <TableCell className="hidden max-w-[220px] truncate text-[12px] text-muted-foreground md:table-cell">{v.purpose}</TableCell>
                            <TableCell className="hidden text-[12px] text-muted-foreground sm:table-cell">{v.personToMeet}</TableCell>
                            <TableCell className="whitespace-nowrap text-[11.5px] text-muted-foreground"><Clock size={10} className="mr-1 inline" aria-hidden />{timeAgo(v.checkIn)}</TableCell>
                            <TableCell className="text-right">
                              {v.checkOut ? (
                                <StatusChip status="Checked out" />
                              ) : (
                                <Button variant="outline" size="sm" onClick={() => checkOut(v)} className="h-7 rounded-lg px-2.5 text-[11px]">
                                  <LogOut size={11} className="mr-1" aria-hidden /> Check out
                                </Button>
                              )}
                            </TableCell>
                          </motion.tr>
                        ))}
                        {todayVisitors.length === 0 && (
                          <TableRow>
                            <TableCell colSpan={5} className="py-6 text-center text-[12px] text-muted-foreground">
                              No visitors on campus today — the register is clear.
                            </TableCell>
                          </TableRow>
                        )}
                      </TableBody>
                    </Table>
                  </ScrollArea>
                </div>

                {earlierVisitors.length > 0 && (
                  <div>
                    <button
                      type="button" onClick={() => setShowEarlier(s => !s)} aria-expanded={showEarlier}
                      className="inline-flex items-center gap-1.5 rounded-lg px-1 py-1 text-[11.5px] font-semibold text-muted-foreground transition hover:text-foreground focus-visible:outline"
                    >
                      <History size={12} aria-hidden />
                      Earlier visits ({earlierVisitors.length})
                      <Badge variant="outline" className="border-border text-[9px] text-muted-foreground">{showEarlier ? "hide" : "show"}</Badge>
                    </button>
                    {showEarlier && (
                      <div className="mt-2 overflow-hidden rounded-2xl border border-border/70 bg-card/60">
                        <Table>
                          <TableBody>
                            {earlierVisitors.map(v => (
                              <TableRow key={v.id} className="border-border/40">
                                <TableCell>
                                  <p className="text-[12.5px] font-semibold">{v.name}</p>
                                  {v.phone && <p className="font-mono text-[10px] text-muted-foreground">{v.phone}</p>}
                                </TableCell>
                                <TableCell className="hidden max-w-[200px] truncate text-[11.5px] text-muted-foreground md:table-cell">{v.purpose}</TableCell>
                                <TableCell className="hidden text-[11.5px] text-muted-foreground sm:table-cell">{v.personToMeet}</TableCell>
                                <TableCell className="whitespace-nowrap text-[11px] text-muted-foreground">{timeAgo(v.checkIn)}</TableCell>
                                <TableCell className="text-right">
                                  {v.checkOut ? <StatusChip status="Checked out" /> : (
                                    <Button variant="outline" size="sm" onClick={() => checkOut(v)} className="h-7 rounded-lg px-2.5 text-[11px]">
                                      <LogOut size={11} className="mr-1" aria-hidden /> Check out
                                    </Button>
                                  )}
                                </TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
          </TabsContent>
        </Tabs>

        {/* -------------------------------------------------- DIALOGS */}
        <Dialog open={vOpen} onOpenChange={setVOpen}>
          <DialogContent className="max-w-md rounded-2xl">
            <DialogHeader><DialogTitle className="font-serif text-[18px]">Visitor check-in</DialogTitle></DialogHeader>
            <div className="grid gap-3.5">
              <div className="space-y-1"><Label htmlFor="vis-n">Name *</Label><Input id="vis-n" value={nv.name} onChange={e => setNv({ ...nv, name: e.target.value })} className="rounded-xl" /></div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1"><Label htmlFor="vis-p">Phone</Label><Input id="vis-p" type="tel" value={nv.phone} onChange={e => setNv({ ...nv, phone: e.target.value })} className="rounded-xl" /></div>
                <div className="space-y-1"><Label htmlFor="vis-m">To meet</Label><Input id="vis-m" value={nv.personToMeet} onChange={e => setNv({ ...nv, personToMeet: e.target.value })} className="rounded-xl" /></div>
              </div>
              <div className="space-y-1"><Label htmlFor="vis-pu">Purpose</Label><Input id="vis-pu" value={nv.purpose} onChange={e => setNv({ ...nv, purpose: e.target.value })} placeholder="Admission inquiry / parent visit / vendor" className="rounded-xl" /></div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setVOpen(false)} className="rounded-xl">Cancel</Button>
              <Button onClick={checkIn} disabled={saving} className="rounded-xl bg-primary text-primary-foreground hover:bg-primary/90">
                {saving && <Loader2 size={14} className="mr-1.5 animate-spin" aria-hidden />} Check in
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <Dialog open={iOpen} onOpenChange={setIOpen}>
          <DialogContent className="max-w-md rounded-2xl">
            <DialogHeader><DialogTitle className="font-serif text-[18px]">Add inventory item</DialogTitle></DialogHeader>
            <div className="grid grid-cols-2 gap-3.5">
              <div className="col-span-2 space-y-1"><Label htmlFor="inv-i">Item *</Label><Input id="inv-i" value={ni.item} onChange={e => setNi({ ...ni, item: e.target.value })} placeholder="e.g. Syringes 5ml" className="rounded-xl" /></div>
              <div className="space-y-1"><Label htmlFor="inv-c">Category</Label><Input id="inv-c" value={ni.category} onChange={e => setNi({ ...ni, category: e.target.value })} className="rounded-xl" /></div>
              <div className="space-y-1"><Label htmlFor="inv-l">Location</Label><Input id="inv-l" value={ni.location} onChange={e => setNi({ ...ni, location: e.target.value })} className="rounded-xl" /></div>
              <div className="space-y-1"><Label htmlFor="inv-q">Quantity</Label><Input id="inv-q" type="number" min={0} value={ni.qty} onChange={e => setNi({ ...ni, qty: e.target.value })} className="rounded-xl" /></div>
              <div className="space-y-1"><Label htmlFor="inv-u">Unit</Label><Input id="inv-u" value={ni.unit} onChange={e => setNi({ ...ni, unit: e.target.value })} className="rounded-xl" /></div>
              <div className="col-span-2 space-y-1"><Label htmlFor="inv-m">Minimum level — amber warning below this</Label><Input id="inv-m" type="number" min={0} value={ni.minQty} onChange={e => setNi({ ...ni, minQty: e.target.value })} className="rounded-xl" /></div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setIOpen(false)} className="rounded-xl">Cancel</Button>
              <Button onClick={addItem} disabled={saving} className="rounded-xl bg-primary text-primary-foreground hover:bg-primary/90">
                {saving && <Loader2 size={14} className="mr-1.5 animate-spin" aria-hidden />} Add item
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <Dialog open={dOpen} onOpenChange={setDOpen}>
          <DialogContent className="max-w-md rounded-2xl">
            <DialogHeader><DialogTitle className="font-serif text-[18px]">Add vendor</DialogTitle></DialogHeader>
            <div className="grid grid-cols-2 gap-3.5">
              <div className="col-span-2 space-y-1"><Label htmlFor="vnd-n">Name *</Label><Input id="vnd-n" value={nd.name} onChange={e => setNd({ ...nd, name: e.target.value })} className="rounded-xl" /></div>
              <div className="space-y-1"><Label htmlFor="vnd-c">Category</Label><Input id="vnd-c" value={nd.category} onChange={e => setNd({ ...nd, category: e.target.value })} placeholder="Lab supplies / Pharmacy…" className="rounded-xl" /></div>
              <div className="space-y-1"><Label htmlFor="vnd-p">Phone</Label><Input id="vnd-p" type="tel" value={nd.phone} onChange={e => setNd({ ...nd, phone: e.target.value })} className="rounded-xl" /></div>
              <div className="col-span-2 space-y-1"><Label htmlFor="vnd-e">Email</Label><Input id="vnd-e" type="email" value={nd.email} onChange={e => setNd({ ...nd, email: e.target.value })} className="rounded-xl" /></div>
              <div className="col-span-2 space-y-1"><Label htmlFor="vnd-no">Note</Label><Input id="vnd-no" value={nd.note} onChange={e => setNd({ ...nd, note: e.target.value })} placeholder="Payment terms, delivery days…" className="rounded-xl" /></div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setDOpen(false)} className="rounded-xl">Cancel</Button>
              <Button onClick={addVendor} disabled={saving} className="rounded-xl bg-primary text-primary-foreground hover:bg-primary/90">
                {saving && <Loader2 size={14} className="mr-1.5 animate-spin" aria-hidden />} Save vendor
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <Dialog open={rOpen} onOpenChange={setROpen}>
          <DialogContent className="max-w-md rounded-2xl">
            <DialogHeader><DialogTitle className="font-serif text-[18px]">Add hostel room</DialogTitle></DialogHeader>
            <div className="grid grid-cols-2 gap-3.5">
              <div className="space-y-1"><Label htmlFor="rom-n">Room no. *</Label><Input id="rom-n" value={nr.roomNo} onChange={e => setNr({ ...nr, roomNo: e.target.value })} placeholder="A-101" className="rounded-xl" /></div>
              <div className="space-y-1"><Label htmlFor="rom-b">Block</Label><Input id="rom-b" value={nr.block} onChange={e => setNr({ ...nr, block: e.target.value })} className="rounded-xl" /></div>
              <div className="space-y-1"><Label htmlFor="rom-c">Capacity</Label><Input id="rom-c" type="number" min={1} value={nr.capacity} onChange={e => setNr({ ...nr, capacity: e.target.value })} className="rounded-xl" /></div>
              <div className="space-y-1"><Label htmlFor="rom-o">Occupied</Label><Input id="rom-o" type="number" min={0} value={nr.occupied} onChange={e => setNr({ ...nr, occupied: e.target.value })} className="rounded-xl" /></div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setROpen(false)} className="rounded-xl">Cancel</Button>
              <Button onClick={addRoom} disabled={saving} className="rounded-xl bg-primary text-primary-foreground hover:bg-primary/90">
                {saving && <Loader2 size={14} className="mr-1.5 animate-spin" aria-hidden />} Add room
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <Dialog open={tOpen} onOpenChange={setTOpen}>
          <DialogContent className="max-w-md rounded-2xl">
            <DialogHeader><DialogTitle className="font-serif text-[18px]">Add transport route</DialogTitle></DialogHeader>
            <div className="grid grid-cols-2 gap-3.5">
              <div className="col-span-2 space-y-1"><Label htmlFor="trt-n">Route name *</Label><Input id="trt-n" value={nt.name} onChange={e => setNt({ ...nt, name: e.target.value })} placeholder="Mandian — Supply Bazaar" className="rounded-xl" /></div>
              <div className="space-y-1"><Label htmlFor="trt-v">Vehicle no.</Label><Input id="trt-v" value={nt.vehicleNo} onChange={e => setNt({ ...nt, vehicleNo: e.target.value })} className="rounded-xl" /></div>
              <div className="space-y-1"><Label htmlFor="trt-s">Seats</Label><Input id="trt-s" type="number" min={1} value={nt.seats} onChange={e => setNt({ ...nt, seats: e.target.value })} className="rounded-xl" /></div>
              <div className="space-y-1"><Label htmlFor="trt-d">Driver</Label><Input id="trt-d" value={nt.driver} onChange={e => setNt({ ...nt, driver: e.target.value })} className="rounded-xl" /></div>
              <div className="space-y-1"><Label htmlFor="trt-p">Phone</Label><Input id="trt-p" type="tel" value={nt.phone} onChange={e => setNt({ ...nt, phone: e.target.value })} className="rounded-xl" /></div>
              <div className="col-span-2 space-y-1"><Label htmlFor="trt-st">Stops</Label><Input id="trt-st" value={nt.stops} onChange={e => setNt({ ...nt, stops: e.target.value })} placeholder="Stop 1 → Stop 2 → Campus" className="rounded-xl" /></div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setTOpen(false)} className="rounded-xl">Cancel</Button>
              <Button onClick={addRoute} disabled={saving} className="rounded-xl bg-primary text-primary-foreground hover:bg-primary/90">
                {saving && <Loader2 size={14} className="mr-1.5 animate-spin" aria-hidden />} Add route
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </PageFade>
    </MotionConfig>
  );
}
