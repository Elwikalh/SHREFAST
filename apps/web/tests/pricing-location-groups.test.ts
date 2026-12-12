import { describe, expect, it } from "vitest";
import { availableCities, availableGovernorates, locationsIn, pricingPlace } from "../lib/pricing-location-groups";
import { WASL_ZONES } from "../lib/wasl-store";
import { MANSOURA_AREA_DEFAULTS } from "../lib/mansoura-pricing-areas";

describe("pricing location grouping", () => {
  it("puts the locations reported by the user in their own governorate and city", () => {
    expect(pricingPlace("المنصورة")).toEqual({ governorate:"الدقهلية", city:"المنصورة" });
    expect(pricingPlace("سيدي بشر")).toEqual({ governorate:"الإسكندرية", city:"الإسكندرية" });
    expect(pricingPlace("المعادي")).toEqual({ governorate:"القاهرة", city:"القاهرة" });
    expect(locationsIn(["المنصورة","سيدي بشر","المعادي"],"الدقهلية","المنصورة")).toEqual(["المنصورة"]);
  });
  it("classifies all existing pickup zones, and never drops known pricing keys", () => {
    const zones=Object.keys(WASL_ZONES);
    for(const name of zones) expect(pricingPlace(name).governorate).not.toBe("غير مصنفة");
    const names=[...new Set([...zones,...Object.keys(MANSOURA_AREA_DEFAULTS),"unknown"])];
    const seen=availableGovernorates(names).flatMap(g=>availableCities(names,g).flatMap(c=>locationsIn(names,g,c)));
    expect(seen.sort()).toEqual(names.sort());
    expect(pricingPlace("unknown")).toEqual({governorate:"غير مصنفة",city:"تحتاج تصنيف"});
  });
  it("does not claim unreviewed Mansoura-area seed entries belong to Mansoura city", () => {
    expect(pricingPlace("ميدان مشعل")).toEqual({governorate:"الدقهلية",city:"المنصورة"});
    expect(pricingPlace("مساكن مشعل")).toEqual({governorate:"الدقهلية",city:"مناطق المنصورة ومحيطها — تحتاج تصنيف"});
  });
});
