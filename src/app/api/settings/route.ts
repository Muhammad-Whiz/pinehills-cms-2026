// ============================================================
// PINE HILLS CMS 2026 — System settings API
//   GET   /api/settings  → { settings }                    (any authenticated user)
//   PATCH /api/settings  → merged settings                 (SUPREME_MD ONLY)
//
// settings.moduleAccess semantics (head-permission gates):
//   moduleAccess[role] = the head keys REVOKED for that role.
//   • missing role          → full access (nothing revoked)
//   • key absent from list  → allowed (deny-by-exception model)
//   • SUPREME_MD is always ignored here — the MD keeps full access.
// ============================================================
import { getDB, saveDB } from "@/lib/store";
import { sessionFrom, json } from "@/lib/auth";
import { MANAGEMENT_ROLES, MODULE_KEYS } from "@/lib/types";
import type { CmsSettings } from "@/lib/types";

const THEMES = ["light", "dark", "system"] as const;

function defaultSettings(): CmsSettings {
  return { theme: "light", moduleAccess: {} };
}

export async function GET(req: Request) {
  const user = sessionFrom(req);
  if (!user) return json({ error: "Unauthorized" }, 401);
  const db = await getDB();
  return json({ settings: db.settings || defaultSettings() });
}

export async function PATCH(req: Request) {
  const user = sessionFrom(req);
  if (!user) return json({ error: "Unauthorized" }, 401);
  if (user.role !== "SUPREME_MD")
    return json({ error: "Only the Supreme MD may change system settings" }, 403);

  const body = await req.json().catch(() => ({}));
  const db = await getDB();
  if (!db.settings) db.settings = defaultSettings();

  if (body.theme !== undefined) {
    if (!THEMES.includes(body.theme)) return json({ error: "Theme must be light, dark or system" }, 400);
    db.settings.theme = body.theme;
  }

  if (body.moduleAccess !== undefined) {
    if (typeof body.moduleAccess !== "object" || body.moduleAccess === null || Array.isArray(body.moduleAccess))
      return json({ error: "moduleAccess must be an object keyed by role" }, 400);
    const next: CmsSettings["moduleAccess"] = {};
    for (const [role, keys] of Object.entries(body.moduleAccess as Record<string, unknown>)) {
      if (!MANAGEMENT_ROLES.includes(role as never)) continue; // SUPREME_MD & non-management roles keep full access
      if (!Array.isArray(keys)) continue;
      const valid = Array.from(new Set(keys.map(String).filter(k => (MODULE_KEYS as readonly string[]).includes(k))));
      if (valid.length > 0) next[role as (typeof MANAGEMENT_ROLES)[number]] = valid;
    }
    db.settings.moduleAccess = next;
  }

  await saveDB(db);
  return json({ settings: db.settings });
}
