/** A preview only; never used to create or price an order. */
export type MapPoint = { lat: number; lon: number };
export function parsePoint(value: unknown): MapPoint {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw Error("invalid_point");
  const p = value as Record<string, unknown>;
  if (Object.keys(p).sort().join(",") !== "lat,lon" || typeof p.lat !== "number" || typeof p.lon !== "number" || !Number.isFinite(p.lat) || !Number.isFinite(p.lon) || p.lat < 21 || p.lat > 32.5 || p.lon < 24 || p.lon > 37) throw Error("invalid_point");
  return { lat: p.lat, lon: p.lon };
}
export function estimateRoadFee(km: number, config: { baseEGP: number; perKmEGP: number; minimumEGP: number; roundStepEGP: number }) {
  if (!Number.isFinite(km) || km <= 0 || km > 1000) throw Error("invalid_distance");
  return Math.max(config.minimumEGP, Math.round((config.baseEGP + km * config.perKmEGP) / config.roundStepEGP) * config.roundStepEGP);
}
export async function roadDistance(a: MapPoint, b: MapPoint, key: string): Promise<number> {
  if (!key) throw Error("not_configured");
  if (a.lat === b.lat && a.lon === b.lon) throw Error("same_point");
  const response = await fetch("https://api.openrouteservice.org/v2/directions/driving-car", {
    method: "POST", headers: { Authorization: key, "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ coordinates: [[a.lon, a.lat], [b.lon, b.lat]], instructions: false }),
    signal: AbortSignal.timeout(10000), cache: "no-store",
  });
  if (!response.ok) throw Error(response.status === 429 ? "quota_exceeded" : "routing_unavailable");
  const body: unknown = await response.json();
  const distance = (body as { routes?: Array<{ summary?: { distance?: unknown } }> })?.routes?.[0]?.summary?.distance;
  if (typeof distance !== "number" || !Number.isFinite(distance) || distance <= 0 || distance > 1000000) throw Error("routing_unavailable");
  return distance / 1000;
}
