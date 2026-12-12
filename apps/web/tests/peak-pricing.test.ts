import { describe, expect, it } from "vitest";
import { applyPeakPricing, peakApplies, validatePeakPricingRule } from "../lib/peak-pricing";
const rule = {enabled:true, start:"18:00", end:"22:00", percent:5};
describe("peak pricing rule", () => {
 it("uses Egypt local time with inclusive start and exclusive end", () => {
  expect(peakApplies(rule, new Date("2026-12-12T15:59:59Z"))).toBe(false);
  expect(peakApplies(rule, new Date("2026-12-12T16:00:00Z"))).toBe(true);
  expect(peakApplies(rule, new Date("2026-12-12T19:59:59Z"))).toBe(true);
  expect(peakApplies(rule, new Date("2026-12-12T20:00:00Z"))).toBe(false);
 });
 it("tracks Cairo daylight saving instead of assuming a fixed UTC offset", () => {
  expect(peakApplies(rule, new Date("2026-07-12T15:00:00Z"))).toBe(true);
  expect(peakApplies(rule, new Date("2026-07-12T14:59:00Z"))).toBe(false);
 });
 it("handles a window across midnight and does not charge when disabled", () => {
  const overnight={...rule,start:"22:00",end:"02:00"};
  expect(peakApplies(overnight,new Date("2026-12-12T20:00:00Z"))).toBe(true);
  expect(peakApplies(overnight,new Date("2026-12-12T23:59:00Z"))).toBe(true);
  expect(peakApplies(overnight,new Date("2026-12-13T00:00:00Z"))).toBe(false);
  expect(peakApplies({...overnight,enabled:false},new Date("2026-12-12T20:00:00Z"))).toBe(false);
 });
 it("only increases, rounds up to whole pounds, and leaves zero and inactive fees unchanged", () => {
  const inside=new Date("2026-12-12T16:00:00Z"),outside=new Date("2026-12-12T14:00:00Z");
  expect(applyPeakPricing(30,rule,inside)).toBe(32);
  expect(applyPeakPricing(20,rule,inside)).toBe(21);
  expect(applyPeakPricing(0,rule,inside)).toBe(0);
  expect(applyPeakPricing(30,rule,outside)).toBe(30);
 });
 it("rejects invalid windows, discounts, malformed rules and invalid money", () => {
  for(const v of [{...rule,start:"24:00"},{...rule,end:"18:00"},{...rule,percent:-5},{...rule,percent:0},{...rule,percent:1.5},{...rule,percent:101},{...rule,extra:true},null])
   expect(()=>validatePeakPricingRule(v)).toThrow("invalid_peak_rule");
  expect(()=>applyPeakPricing(2.5,rule,new Date())).toThrow("invalid_base_fee");
  expect(()=>peakApplies(rule,new Date("invalid"))).toThrow("invalid_time");
 });
});
