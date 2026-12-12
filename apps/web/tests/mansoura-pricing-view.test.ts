import { describe, expect, it } from "vitest";
import { MANSOURA_AREA_DEFAULTS } from "../lib/mansoura-pricing-areas";
import { filterMansouraPricing } from "../lib/mansoura-pricing-view";

describe("Mansoura pricing view", () => {
  const items = [...Object.entries(MANSOURA_AREA_DEFAULTS).map(([toZone, value]) => ({ toZone, feeEGP: value.feeEGP })), { toZone: "المعادي", feeEGP: 300 }, { toZone: "سيدي بشر", feeEGP: 250 }];
  it("shows all existing Mansoura-area price rows immediately, with prices unchanged", () => {
    const shown = filterMansouraPricing(items, "");
    expect(shown).toHaveLength(Object.keys(MANSOURA_AREA_DEFAULTS).length);
    expect(shown).toContainEqual({ toZone: "شارع جيهان", feeEGP: 15 });
    expect(shown).toContainEqual({ toZone: "سندوب", feeEGP: 30 });
    expect(shown.some(item => item.toZone === "المعادي" || item.toZone === "سيدي بشر")).toBe(false);
  });
  it("searches the list without losing the price", () => {
    expect(filterMansouraPricing(items, "  شارع جيهان  ")).toEqual([{ toZone: "شارع جيهان", feeEGP: 15 }]);
    expect(filterMansouraPricing(items, "المعادي")).toEqual([]);
  });
});
