import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { db } from "@el7bboB/db";
import { coordinateDeliveryQuote, type DeliveryPoint } from "./coordinate-delivery-pricing";
import { loadDeliveryPricing } from "./delivery-pricing-settings";
import { ensurePickupLocations, getMerchantPickup } from "./merchant-pickup-location";
import { createWaslOrder, ensureTables, ensureClientInviteTables } from "./wasl-store";

const rows = <T>(r: unknown): T[] => Array.isArray(r) ? r as T[] : (r as {rows?: T[]}).rows ?? [];
const text = (value: unknown, min: number, max: number): value is string => typeof value === "string" && value.trim().length >= min && value.trim().length <= max && value === value.trim();
let ensured: Promise<void> | undefined;
export function ensureMerchantDistanceQuotes() {
  if (!ensured) ensured = (async () => {
    await ensureTables(); await ensurePickupLocations(); await ensureClientInviteTables();
    await db.execute(sql`CREATE TABLE IF NOT EXISTS sharefast_merchant_distance_quotes (
      id uuid PRIMARY KEY, merchant_ref text NOT NULL REFERENCES wasl_entities(ref),
      pickup_lat double precision NOT NULL, pickup_lng double precision NOT NULL,
      destination_lat double precision NOT NULL, destination_lng double precision NOT NULL,
      pickup_address text NOT NULL, pickup_zone text NOT NULL,
      destination_address text NOT NULL, destination_zone text NOT NULL,
      suggested_fee integer NOT NULL, estimated_road_km double precision NOT NULL,
      pricing_version integer NOT NULL, expires_at timestamptz NOT NULL,
      used_order_ref text UNIQUE
    )`);
    await db.execute(sql`CREATE INDEX IF NOT EXISTS sharefast_merchant_distance_quotes_expiry_idx ON sharefast_merchant_distance_quotes(expires_at)`);
  })().catch(error => { ensured = undefined; throw error; });
  return ensured;
}
export async function createMerchantDistanceQuote(ref: string, destination: DeliveryPoint, zone: string, address: string) {
  if (!ref || !text(zone, 2, 100) || !text(address, 4, 500)) throw Error("invalid_destination");
  await ensureMerchantDistanceQuotes();
  // Short-lived address/coordinate snapshots are not kept indefinitely.
  await db.execute(sql`DELETE FROM sharefast_merchant_distance_quotes WHERE expires_at < now() - interval '1 day'`);
  const pickup = await getMerchantPickup(ref);
  if (!pickup) throw Error("pickup_location_required");
  const pricing = await loadDeliveryPricing();
  const estimate = coordinateDeliveryQuote(pickup, destination, pricing.settings, new Date());
  const id = randomUUID();
  const result = rows<{id:string}>(await db.execute(sql`INSERT INTO sharefast_merchant_distance_quotes
    (id,merchant_ref,pickup_lat,pickup_lng,destination_lat,destination_lng,pickup_address,pickup_zone,destination_address,destination_zone,suggested_fee,estimated_road_km,pricing_version,expires_at)
    SELECT ${id}::uuid,e.ref,p.latitude,p.longitude,${destination.latitude},${destination.longitude},e.address,e.zone,${address},${zone},${estimate.feeEGP},${estimate.estimatedRoadKm},${pricing.version},now()+interval '15 minutes'
    FROM wasl_entities e JOIN wasl_merchant_pickup_locations p ON p.merchant_ref=e.ref
    WHERE e.ref=${ref} AND e.type='merchant' AND e.address=p.address_snapshot AND e.zone=p.zone_snapshot AND p.latitude=${pickup.latitude} AND p.longitude=${pickup.longitude}
    RETURNING id`));
  if (!result[0]) throw Error("pickup_location_changed");
  return { quoteId:id, suggestedFeeEGP:estimate.feeEGP, estimatedRoadKm:estimate.estimatedRoadKm, expiresInSeconds:900, distanceMethod:estimate.distanceMethod };
}
export type DistanceOrderInput = {quoteId:string;destinationZone:string;destinationAddress:string;fee:number;customerPhone?:string;customerName?:string;note?:string;total?:number;readyMinutes?:number;pay?:string};
export async function createMerchantDistanceOrder(ref: string, input: DistanceOrderInput) {
  if (!ref || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(input.quoteId) || !text(input.destinationZone,2,100) || !text(input.destinationAddress,4,500) || !Number.isSafeInteger(input.fee) || input.fee < 0 || input.fee > 1_000_000) throw Error("invalid_order");
  await ensureMerchantDistanceQuotes();
  return db.transaction(async tx => {
    const found = rows<{merchant_name:string;merchant_zone:string;from_addr:string;phone:string;estimated_road_km:number}>(await tx.execute(sql`
      SELECT e.name AS merchant_name,e.zone AS merchant_zone,e.address AS from_addr,e.phone,q.estimated_road_km
      FROM sharefast_merchant_distance_quotes q
      JOIN wasl_entities e ON e.ref=q.merchant_ref AND e.type='merchant'
      JOIN wasl_merchant_pickup_locations p ON p.merchant_ref=e.ref
      WHERE q.id=${input.quoteId}::uuid AND q.merchant_ref=${ref} AND q.used_order_ref IS NULL AND q.expires_at > now()
        AND q.destination_zone=${input.destinationZone} AND q.destination_address=${input.destinationAddress}
        AND q.pickup_address=e.address AND q.pickup_zone=e.zone AND p.address_snapshot=e.address AND p.zone_snapshot=e.zone
        AND q.pickup_lat=p.latitude AND q.pickup_lng=p.longitude
      FOR UPDATE OF q,e,p`))[0];
    if (!found) throw Error("quote_unavailable");
    const companies = rows<{company_ref:string}>(await tx.execute(sql`SELECT company_ref FROM wasl_client_invites WHERE phone=${found.phone} AND status='accepted' ORDER BY responded_at DESC LIMIT 1`));
    const order = await createWaslOrder({merchantRef:ref,merchant:found.merchant_name,merchantZone:found.merchant_zone,fromAddr:found.from_addr,
      destZone:input.destinationZone,toAddr:input.destinationAddress,fee:input.fee,companyRef:companies[0]?.company_ref,
      customerPhone:input.customerPhone,customerName:input.customerName,note:input.note,total:input.total,readyMinutes:input.readyMinutes,pay:input.pay,estimatedDistanceKm:found.estimated_road_km,source:"merchant-coordinate"}, statement => tx.execute(statement));
    await tx.execute(sql`UPDATE sharefast_merchant_distance_quotes SET used_order_ref=${order.ref} WHERE id=${input.quoteId}::uuid`);
    return order;
  });
}
