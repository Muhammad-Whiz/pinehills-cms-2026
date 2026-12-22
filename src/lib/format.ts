// Shared formatting helpers
export function pkr(n: number): string {
  if (n >= 10000000) return `PKR ${(n / 10000000).toFixed(2)} Cr`;
  if (n >= 100000) return `PKR ${(n / 100000).toFixed(2)} Lac`;
  return `PKR ${n.toLocaleString("en-PK")}`;
}

export function pkrFull(n: number): string {
  return `PKR ${n.toLocaleString("en-PK")}`;
}

export function timeAgo(isoStr: string): string {
  const d = Date.now() - new Date(isoStr).getTime();
  const m = Math.floor(d / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const days = Math.floor(h / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(isoStr).toLocaleDateString("en-PK", { day: "numeric", month: "short" });
}

export function fmtDate(isoStr: string): string {
  return new Date(isoStr + (isoStr.length === 10 ? "T00:00:00" : "")).toLocaleDateString("en-PK", { day: "numeric", month: "short", year: "numeric" });
}

export function todayISO(): string {
  return new Date().toISOString().slice(0, 10);
}

export function initials(name: string): string {
  return name.split(" ").filter(Boolean).slice(0, 2).map(w => w[0]).join("").toUpperCase();
}

export const PROGRAM_COLORS: Record<string, string> = {
  "BSN Generic (Nursing)": "#0d5c46",
  "Post-RN BSN": "#1d7a5f",
  "Anesthesia": "#b8860b",
  "Pharm-B (Pharmacy)": "#8a5a9e",
  "Allied Health Sciences": "#3d7ea6",
  "BS Radiology Technology": "#c2664b",
  "BS Surgical Technology": "#5c6b73",
};
