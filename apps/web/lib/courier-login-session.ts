import { getPrincipal } from "@/lib/wasl-auth";

// A failed verification must never be mistaken for an authenticated session.
export async function isCourierSession(cookie: string): Promise<boolean> {
 try {
  const principal = await getPrincipal(new Request("https://session.local", { headers: { cookie } }));
  return principal?.role === "courier";
 } catch {
  return false;
 }
}
