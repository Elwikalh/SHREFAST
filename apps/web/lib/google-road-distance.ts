/** Server-only Google Routes adapter. No address/location data is logged. */
export type MapPoint = { latitude: number; longitude: number };
export class RoadDistanceError extends Error {
  constructor(public code: "maps_not_configured" | "invalid_location" | "route_unavailable") { super(code); }
}
function validatePoint(p: MapPoint) {
  if (!p || typeof p.latitude !== "number" || typeof p.longitude !== "number" || !Number.isFinite(p.latitude) || !Number.isFinite(p.longitude) || Math.abs(p.latitude) > 90 || Math.abs(p.longitude) > 180) throw new RoadDistanceError("invalid_location");
}
/** Returns actual route distance in meters, never falls back to a straight line or fake distance. */
export async function googleRoadDistance(origin: MapPoint, destination: MapPoint): Promise<number> {
  validatePoint(origin); validatePoint(destination);
  const key = process.env.GOOGLE_ROUTES_API_KEY;
  if (!key) throw new RoadDistanceError("maps_not_configured");
  try {
    const response = await fetch("https://routes.googleapis.com/directions/v2:computeRoutes", {
      method: "POST", cache: "no-store", signal: AbortSignal.timeout(8000),
      headers: { "Content-Type": "application/json", "X-Goog-Api-Key": key, "X-Goog-FieldMask": "routes.distanceMeters" },
      body: JSON.stringify({ origin: { location: { latLng: origin } }, destination: { location: { latLng: destination } }, travelMode: "DRIVE", routingPreference: "TRAFFIC_UNAWARE", computeAlternativeRoutes: false }),
    });
    if (!response.ok) throw new Error("provider_error");
    const payload: unknown = await response.json();
    const routes = (payload as { routes?: unknown[] } | null)?.routes;
    const meters = (Array.isArray(routes) ? routes[0] : null) as { distanceMeters?: unknown } | null;
    if (!meters || !Number.isSafeInteger(meters.distanceMeters) || (meters.distanceMeters as number) < 0) throw new Error("no_route");
    return meters.distanceMeters as number;
  } catch { throw new RoadDistanceError("route_unavailable"); }
}
