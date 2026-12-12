import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { WASL_ZONES, quoteWaslDelivery } from "../lib/wasl-store";

describe("checked Egyptian reference points", () => {
  it("keeps Mansoura, Talkha, and Dikirnis at their approximate real locations", () => {
    expect(WASL_ZONES["المنصورة"]).toEqual([31.03637, 31.38069]);
    expect(WASL_ZONES["طلخا"]).toEqual([31.0539, 31.37787]);
    expect(quoteWaslDelivery("المنصورة", "طلخا").km).toBeLessThan(4);
    expect(quoteWaslDelivery("المنصورة", "دكرنس").km).toBeGreaterThan(10);
  });
  it("keeps Alexandria districts near Alexandria, not Cairo", () => {
    expect(WASL_ZONES["العجمي"]![0]).toBeGreaterThan(31);
    expect(WASL_ZONES["العجمي"]![1]).toBeLessThan(30);
    expect(WASL_ZONES["محرم بك"]![1]).toBeLessThan(30);
    expect(WASL_ZONES["سيدي بشر"]![1]).toBeLessThan(30);
  });
  it("uses the same corrected reference points in the legacy portal", () => {
    const portal = readFileSync(new URL("../components/wasl/portal (1).jsx", import.meta.url), "utf8");
    for (const name of ["المنصورة", "طلخا", "دكرنس", "محرم بك", "سيدي بشر", "العجمي", "كفر الزيات", "ديروط"]) {
      const point = WASL_ZONES[name]!;
      expect(portal).toContain(`${name.includes(" ") ? `"${name}"` : name}: [${point[0]}, ${point[1]}]`);
    }
  });
});
