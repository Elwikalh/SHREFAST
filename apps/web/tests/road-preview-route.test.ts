import { beforeEach, expect, it, vi } from "vitest";
const from = { lat: 31.04, lon: 31.38 }, to = { lat: 31.05, lon: 31.4 };
const mocks = vi.hoisted(() => ({ auth: vi.fn(), load: vi.fn(), distance: vi.fn() }));
vi.mock("@/lib/wasl-access", () => ({ authorizeWasl: mocks.auth }));
vi.mock("@/lib/delivery-pricing-settings", () => ({ loadDeliveryPricing: mocks.load }));
vi.mock("@/lib/road-preview", async importOriginal => ({ ...await importOriginal<typeof import("../lib/road-preview")>(), roadDistance: mocks.distance }));
import { POST } from "../app/api/wasl/admin/road-preview/route";
const req = (body: unknown) => new Request("https://test.invalid/", { method: "POST", body: JSON.stringify(body) });
beforeEach(() => { vi.clearAllMocks(); mocks.auth.mockResolvedValue({ role: "admin" }); mocks.load.mockResolvedValue({ version: 3, settings: { baseEGP: 15, perKmEGP: 2.5, minimumEGP: 25, roundStepEGP: 5 } }); mocks.distance.mockResolvedValue(7); });
it("rejects non-admin and invalid points without calling the provider", async () => {
  mocks.auth.mockResolvedValueOnce(new Response(null, { status: 403 }));
  expect((await POST(req({ from, to }))).status).toBe(403);
  expect((await POST(req({ from, to: { lat: 100, lon: 31 } }))).status).toBe(400);
  expect(mocks.distance).not.toHaveBeenCalled();
});
it("returns unsaved admin preview with no-store and no secret", async () => {
  const response = await POST(req({ from, to }));
  expect(response.status).toBe(200); expect(response.headers.get("cache-control")).toBe("no-store");
  expect(await response.json()).toEqual({ ok: true, km: 7, feeEGP: 35, pricingVersion: 3 });
});
