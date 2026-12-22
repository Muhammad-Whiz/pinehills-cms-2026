import { getDB } from "@/lib/store";
import { hashPassword, createToken, cookieName, cookieOpts, json } from "@/lib/auth";

export async function POST(req: Request) {
  const { email, password } = await req.json().catch(() => ({ email: "", password: "" }));
  if (!email || !password) return json({ error: "Email and password are required" }, 400);
  const db = await getDB();
  const user = db.users.find(u => u.email.toLowerCase() === String(email).toLowerCase().trim());
  if (!user || hashPassword(String(password), user.salt) !== user.passwordHash) {
    return json({ error: "Invalid email or password" }, 401);
  }
  const token = createToken({ id: user.id, email: user.email, name: user.name, role: user.role, designation: user.designation, rollNo: user.rollNo });
  return json({ ok: true, user: { id: user.id, email: user.email, name: user.name, role: user.role, designation: user.designation, rollNo: user.rollNo } }, 200, { "Set-Cookie": `${cookieName()}=${encodeURIComponent(token)}; ${cookieOpts()}` });
}
