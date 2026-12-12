import { authorizeWasl } from "@/lib/wasl-access";
import { readJsonRecord } from "@/lib/wasl-validation";
import { getMerchantPickup } from "@/lib/merchant-pickup-location";
import { loadDeliveryPricing } from "@/lib/delivery-pricing-settings";
import { coordinateDeliveryQuote } from "@/lib/coordinate-delivery-pricing";
export const dynamic = "force-dynamic";
const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
/** Estimates only. This endpoint does not create or modify an order. */
export async function POST(request: Request) {
  const actor = await authorizeWasl(request, "orders");
  if (actor instanceof Response) return actor;
  if (actor.role !== "merchant") return reply({ok:false,error:"forbidden"},403);
  let body: Record<string, unknown>;
  try { body = await readJsonRecord(request); } catch { return reply({ok:false,error:"invalid_location"},400); }
  if (Object.keys(body).sort().join(",") !== "latitude,longitude" || typeof body.latitude !== "number" || typeof body.longitude !== "number" || !Number.isFinite(body.latitude) || !Number.isFinite(body.longitude) || body.latitude < -90 || body.latitude > 90 || body.longitude < -180 || body.longitude > 180) return reply({ok:false,error:"invalid_location"},400);
  try {
    const pickup = await getMerchantPickup(actor.ref);
    if (!pickup) return reply({ok:false,error:"pickup_location_required"},409);
    const pricing = await loadDeliveryPricing();
    const quote = coordinateDeliveryQuote(pickup,{latitude:body.latitude,longitude:body.longitude},pricing.settings,new Date());
    return reply({ok:true,quote:{...quote,pricingVersion:pricing.version}});
  } catch { return reply({ok:false,error:"quote_unavailable"},503); }
}
