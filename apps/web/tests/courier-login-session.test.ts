import { beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ getPrincipal: vi.fn() }));
vi.mock("@/lib/wasl-auth", () => ({ getPrincipal: mocks.getPrincipal }));
import { isCourierSession } from "@/lib/courier-login-session";
beforeEach(() => vi.resetAllMocks());
it("recognizes a verified courier and forwards the cookie for verification", async () => {
 mocks.getPrincipal.mockResolvedValue({ role: "courier" });
 expect(await isCourierSession("test=value")).toBe(true);
 expect(mocks.getPrincipal.mock.calls[0]![0].headers.get("cookie")).toBe("test=value");
});
it("rejects absent or non-courier sessions", async () => {
 mocks.getPrincipal.mockResolvedValueOnce(null).mockResolvedValueOnce({ role: "merchant" });
 expect(await isCourierSession("")).toBe(false); expect(await isCourierSession("test=value")).toBe(false);
});
it("never redirects on an unverified session", async () => {
 mocks.getPrincipal.mockRejectedValue(new Error("unavailable")); expect(await isCourierSession("test=value")).toBe(false);
});
