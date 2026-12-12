import { describe, expect, it } from "vitest";
import { coordinateDeliveryQuote, straightLineKm } from "../lib/coordinate-delivery-pricing";

const from = { latitude: 31.03637, longitude: 31.38069 };
const to = { latitude: 31.0539, longitude: 31.37787 };
const settings = { baseEGP: 15, perKmEGP: 2.5, minimumEGP: 25, roadFactor: 1.3, roundStepEGP: 5, peakRule: null };
const midday = new Date("2026-12-12T10:00:00Z");
describe("coordinate pricing foundation", () => {
  it("calculates from both supplied points, not zone labels", () => {
    expect(straightLineKm(from, from)).toBe(0);
    expect(straightLineKm(from, to)).toBeGreaterThan(1.9);
    expect(straightLineKm(from, to)).toBeLessThan(2.1);
    expect(straightLineKm(from, to)).toBeCloseTo(straightLineKm(to, from), 8);
    expect(coordinateDeliveryQuote(from, to, settings, midday)).toMatchObject({baseFeeEGP:25,feeEGP:25,distanceMethod:"straight_line_with_road_factor"});
  });
  it("uses the configured tariff and honours the minimum", () => {
    expect(coordinateDeliveryQuote(from, from, settings, midday).feeEGP).toBe(25);
    expect(coordinateDeliveryQuote(from, to, {...settings, baseEGP:30, perKmEGP:10}, midday).feeEGP).toBe(55);
  });
  it("applies the configured peak increase without changing the base price", () => {
    const rule = { enabled:true, start:"18:00", end:"22:00", percent:5 };
    const result = coordinateDeliveryQuote(from,to,{...settings,peakRule:rule},new Date("2026-12-12T17:00:00Z"));
    expect(result).toMatchObject({baseFeeEGP:25,feeEGP:27});
  });
  it("rejects missing and invalid coordinates and pricing instead of inventing a distance", () => {
    expect(()=>straightLineKm(from, {latitude:NaN,longitude:31})).toThrow("invalid_delivery_point");
    expect(()=>straightLineKm(from, {latitude:91,longitude:31})).toThrow("invalid_delivery_point");
    expect(()=>coordinateDeliveryQuote(from,to,{...settings,roadFactor:0},midday)).toThrow("invalid_pricing");
  });
});
