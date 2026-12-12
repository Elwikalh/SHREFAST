import { afterEach, describe, expect, it, vi } from "vitest";
import { googleRoadDistance } from "../lib/google-road-distance";
const origin = { latitude: 31.04, longitude: 31.38 };
const destination = { latitude: 31.05, longitude: 31.39 };
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });
describe("Google road distance", () => {
 it("rejects invalid points and missing configuration without contacting the provider", async () => {
  const fetcher=vi.fn(); vi.stubGlobal("fetch",fetcher); vi.stubEnv("GOOGLE_ROUTES_API_KEY", "");
  await expect(googleRoadDistance({latitude:NaN,longitude:0},destination)).rejects.toMatchObject({code:"invalid_location"});
  await expect(googleRoadDistance(origin,destination)).rejects.toMatchObject({code:"maps_not_configured"}); expect(fetcher).not.toHaveBeenCalled();
 });
 it("requests a road route and returns its distance without placing the key in the URL", async () => {
  vi.stubEnv("GOOGLE_ROUTES_API_KEY","test-only");
  const fetcher=vi.fn().mockResolvedValue(Response.json({routes:[{distanceMeters:2870}]})); vi.stubGlobal("fetch",fetcher);
  expect(await googleRoadDistance(origin,destination)).toBe(2870);
  expect(fetcher.mock.calls[0]![0]).toBe("https://routes.googleapis.com/directions/v2:computeRoutes");
  expect(JSON.parse(fetcher.mock.calls[0]![1].body).origin.location.latLng).toEqual(origin);
 });
 it("does not produce a guessed distance on provider failures or malformed responses", async () => {
  vi.stubEnv("GOOGLE_ROUTES_API_KEY","test-only");
  for(const response of [new Response("denied",{status:403}),Response.json({routes:[]}),Response.json({routes:[{distanceMeters:-1}]})]) {
   vi.stubGlobal("fetch",vi.fn().mockResolvedValue(response));
   await expect(googleRoadDistance(origin,destination)).rejects.toMatchObject({code:"route_unavailable"});
  }
 });
});
