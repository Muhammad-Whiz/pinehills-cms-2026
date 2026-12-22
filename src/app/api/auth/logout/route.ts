import { cookieName, json } from "@/lib/auth";

export async function POST() {
  return json({ ok: true }, 200, { "Set-Cookie": `${cookieName()}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0` });
}
