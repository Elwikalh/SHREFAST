import { authorizeWasl } from "@/lib/wasl-access";
import { readLimitedBody } from "@/lib/sharefast-protocol";
import { loadDeliveryPricing } from "@/lib/delivery-pricing-settings";
import { estimateRoadFee, parsePoint, roadDistance } from "@/lib/road-preview";
export const dynamic = "force-dynamic";
const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
export async function POST(request: Request) {
  const user = await authorizeWasl(request, "admin/control");
  if (user instanceof Response) return user;
  if (user.role !== "admin") return reply({ ok: false, error: "forbidden" }, 403);
  try {
    const input: unknown = JSON.parse(await readLimitedBody(request, 2048));
    if (!input || typeof input !== "object" || Array.isArray(input) || Object.keys(input).sort().join(",") !== "from,to") throw Error("invalid_point");
    const p = input as { from: unknown; to: unknown };
    const from = parsePoint(p.from), to = parsePoint(p.to);
    const km = await roadDistance(from, to, process.env.OPENROUTESERVICE_API_KEY || "");
    const { settings, version } = await loadDeliveryPricing();
    return reply({ ok: true, km, feeEGP: estimateRoadFee(km, settings), pricingVersion: version });
  } catch (e) {
    const code = e instanceof Error ? e.message : "routing_unavailable";
    if (e instanceof SyntaxError || ["invalid_point", "same_point", "body_too_large"].includes(code)) return reply({ ok: false, error: "invalid_point" }, 400);
    if (code === "not_configured") return reply({ ok: false, error: code }, 503);
    if (code === "quota_exceeded") return reply({ ok: false, error: code }, 429);
    return reply({ ok: false, error: "routing_unavailable" }, 503);
  }
}
