import { afterEach, describe, expect, it, vi } from "vitest";
import { estimateRoadFee, parsePoint, roadDistance } from "../lib/road-preview";
const from = { lat: 31.04, lon: 31.38 }, to = { lat: 31.05, lon: 31.4 };
afterEach(() => vi.unstubAllGlobals());
describe("road preview", () => {
  it("accepts finite points in Egypt only", () => {
    expect(parsePoint(from)).toEqual(from);
    for (const p of [null, {}, { ...from, extra: true }, { ...from, lat: NaN }, { ...from, lat: 51 }, { ...from, lon: "31" }]) expect(() => parsePoint(p)).toThrow("invalid_point");
  });
  it("uses real km without road factor, then minimum and rounding", () => {
    const c = { baseEGP: 15, perKmEGP: 2.5, minimumEGP: 25, roundStepEGP: 5 };
    expect(estimateRoadFee(1, c)).toBe(25);
    expect(estimateRoadFee(7, c)).toBe(35);
    expect(() => estimateRoadFee(NaN, c)).toThrow();
  });
  it("sends lon/lat to the fixed provider and converts metres to km", async () => {
    const fetcher = vi.fn().mockResolvedValue(Response.json({ routes: [{ summary: { distance: 2100 } }] }));
    vi.stubGlobal("fetch", fetcher);
    expect(await roadDistance(from, to, "key")).toBe(2.1);
    expect(fetcher.mock.calls[0]![0]).toBe("https://api.openrouteservice.org/v2/directions/driving-car");
    expect(JSON.parse(fetcher.mock.calls[0]![1].body).coordinates).toEqual([[31.38,31.04],[31.4,31.05]]);
  });
  it("fails closed when disabled, same point, over quota or invalid response", async () => {
    expect(await roadDistance(from, to, "").catch(e => e.message)).toBe("not_configured");
    expect(await roadDistance(from, from, "x").catch(e => e.message)).toBe("same_point");
    const fetcher = vi.fn().mockResolvedValueOnce(new Response("", { status: 429 })).mockResolvedValueOnce(Response.json({ routes: [{ summary: { distance: -1 } }] })); vi.stubGlobal("fetch", fetcher);
    expect(await roadDistance(from, to, "x").catch(e => e.message)).toBe("quota_exceeded");
    expect(await roadDistance(from, to, "x").catch(e => e.message)).toBe("routing_unavailable");
  });
});
