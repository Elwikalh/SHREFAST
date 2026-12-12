import { authorizeWasl } from "@/lib/wasl-access";
import { readJsonRecord } from "@/lib/wasl-validation";
import { getMerchantPickup, saveMerchantPickup } from "@/lib/merchant-pickup-location";
export const dynamic = "force-dynamic";
const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
export async function GET(request: Request) {
  const actor = await authorizeWasl(request, "orders");
  if (actor instanceof Response) return actor;
  if (actor.role !== "merchant") return reply({ok:false,error:"forbidden"},403);
  try { return reply({ok:true,location:await getMerchantPickup(actor.ref)}); }
  catch { return reply({ok:false,error:"storage_unavailable"},503); }
}
export async function PUT(request: Request) {
  const actor = await authorizeWasl(request, "orders");
  if (actor instanceof Response) return actor;
  if (actor.role !== "merchant") return reply({ok:false,error:"forbidden"},403);
  let body: Record<string, unknown>;
  try { body = await readJsonRecord(request); } catch { return reply({ok:false,error:"invalid_location"},400); }
  if (Object.keys(body).sort().join(",") !== "latitude,longitude" || typeof body.latitude !== "number" || typeof body.longitude !== "number" || !Number.isFinite(body.latitude) || !Number.isFinite(body.longitude) || body.latitude < -90 || body.latitude > 90 || body.longitude < -180 || body.longitude > 180) return reply({ok:false,error:"invalid_location"},400);
  try { return reply({ok:true,location:await saveMerchantPickup(actor.ref,{latitude:body.latitude,longitude:body.longitude})}); }
  catch (error) { return error instanceof Error && error.message === "merchant_not_found" ? reply({ok:false,error:"merchant_not_found"},404) : reply({ok:false,error:"storage_unavailable"},503); }
}
