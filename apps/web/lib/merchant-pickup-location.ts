import { sql } from "drizzle-orm";
import { db } from "@el7bboB/db";
import { ensureTables } from "./wasl-store";
import type { DeliveryPoint } from "./coordinate-delivery-pricing";

const rows = <T>(result: unknown): T[] => Array.isArray(result) ? result as T[] : (result as { rows?: T[] }).rows ?? [];
let ensured: Promise<void> | undefined;
export function ensurePickupLocations() {
  if (!ensured) ensured = (async () => {
    await ensureTables();
    await db.execute(sql`CREATE TABLE IF NOT EXISTS wasl_merchant_pickup_locations (
      merchant_ref TEXT PRIMARY KEY REFERENCES wasl_entities(ref) ON DELETE CASCADE,
      latitude DOUBLE PRECISION NOT NULL CHECK(latitude BETWEEN -90 AND 90),
      longitude DOUBLE PRECISION NOT NULL CHECK(longitude BETWEEN -180 AND 180),
      address_snapshot TEXT NOT NULL,
      zone_snapshot TEXT NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )`);
  })().catch(error => { ensured = undefined; throw error; });
  return ensured;
}
export async function getMerchantPickup(ref: string): Promise<DeliveryPoint | null> {
  await ensurePickupLocations();
  const result = rows<DeliveryPoint>(await db.execute(sql`SELECT p.latitude, p.longitude FROM wasl_merchant_pickup_locations p JOIN wasl_entities e ON e.ref=p.merchant_ref WHERE p.merchant_ref=${ref} AND e.type='merchant' AND p.address_snapshot=e.address AND p.zone_snapshot=e.zone`));
  return result[0] ?? null;
}
export async function saveMerchantPickup(ref: string, point: DeliveryPoint): Promise<DeliveryPoint> {
  if (!ref || !point || !Number.isFinite(point.latitude) || !Number.isFinite(point.longitude) || point.latitude < -90 || point.latitude > 90 || point.longitude < -180 || point.longitude > 180) throw Error("invalid_location");
  await ensurePickupLocations();
  const result = rows<DeliveryPoint>(await db.execute(sql`INSERT INTO wasl_merchant_pickup_locations (merchant_ref,latitude,longitude,address_snapshot,zone_snapshot)
    SELECT ref,${point.latitude},${point.longitude},address,zone FROM wasl_entities WHERE ref=${ref} AND type='merchant' AND length(trim(address))>=2 AND length(trim(zone))>=2
    ON CONFLICT (merchant_ref) DO UPDATE SET latitude=excluded.latitude,longitude=excluded.longitude,address_snapshot=excluded.address_snapshot,zone_snapshot=excluded.zone_snapshot,updated_at=now()
    RETURNING latitude,longitude`));
  if (!result[0]) throw Error("merchant_not_found");
  return result[0];
}
