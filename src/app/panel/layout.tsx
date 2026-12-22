import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { sessionFrom } from "@/lib/auth";
import { PanelShell } from "@/components/shell/panel-shell";

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const cookieStore = await cookies();
  const user = sessionFrom(cookieStore.toString());
  if (!user) redirect("/");
  return <PanelShell user={user}>{children}</PanelShell>;
}
