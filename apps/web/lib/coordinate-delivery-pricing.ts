import { applyPeakPricing, type PeakPricingRule } from "./peak-pricing";

export type DeliveryPoint = { latitude: number; longitude: number };
export type DistancePricing = {
  baseEGP: number;
  perKmEGP: number;
  minimumEGP: number;
  roadFactor: number;
  roundStepEGP: number;
  peakRule: PeakPricingRule | null;
};
function validPoint(point: DeliveryPoint): boolean {
  return Boolean(point && Number.isFinite(point.latitude) && Number.isFinite(point.longitude) &&
    point.latitude >= -90 && point.latitude <= 90 && point.longitude >= -180 && point.longitude <= 180);
}
/** Great-circle distance, not a measured road route. */
export function straightLineKm(from: DeliveryPoint, to: DeliveryPoint): number {
  if (!validPoint(from) || !validPoint(to)) throw Error("invalid_delivery_point");
  const rad = Math.PI / 180;
  const lat = (to.latitude - from.latitude) * rad;
  const lng = (to.longitude - from.longitude) * rad;
  const a = Math.sin(lat / 2) ** 2 + Math.cos(from.latitude * rad) * Math.cos(to.latitude * rad) * Math.sin(lng / 2) ** 2;
  return 6371.0088 * 2 * Math.asin(Math.sqrt(Math.min(1, Math.max(0, a))));
}
/** Indicative tariff from confirmed coordinates. Does not book or alter an order. */
export function coordinateDeliveryQuote(from: DeliveryPoint, to: DeliveryPoint, settings: DistancePricing, at: Date) {
  if (!settings || !Number.isFinite(settings.baseEGP) || settings.baseEGP < 0 || settings.baseEGP > 1000 ||
      !Number.isFinite(settings.perKmEGP) || settings.perKmEGP < 0 || settings.perKmEGP > 100 ||
      !Number.isSafeInteger(settings.minimumEGP) || settings.minimumEGP < 0 || settings.minimumEGP > 1000 ||
      !Number.isFinite(settings.roadFactor) || settings.roadFactor < 1 || settings.roadFactor > 3 ||
      ![1, 5, 10].includes(settings.roundStepEGP) || !(at instanceof Date) || !Number.isFinite(at.getTime())) throw Error("invalid_pricing");
  const straightKm = straightLineKm(from, to);
  const estimatedRoadKm = straightKm * settings.roadFactor;
  const raw = settings.baseEGP + settings.perKmEGP * estimatedRoadKm;
  const baseFeeEGP = Math.max(settings.minimumEGP, Math.round(raw / settings.roundStepEGP) * settings.roundStepEGP);
  if (!Number.isSafeInteger(baseFeeEGP) || baseFeeEGP > 1_000_000) throw Error("invalid_pricing");
  const feeEGP = settings.peakRule ? applyPeakPricing(baseFeeEGP, settings.peakRule, at) : baseFeeEGP;
  return { straightKm, estimatedRoadKm, baseFeeEGP, feeEGP, distanceMethod: "straight_line_with_road_factor" as const };
}
