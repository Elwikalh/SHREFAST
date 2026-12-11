/** Trusted bridge estimates are durations, never readiness events. */
export type BridgePreparation = { estimatedAt?: string; estimatedReadyAt?: string | null; needsReview?: boolean } | null;
export function bridgePreparationEstimate(kind: string | null, preparation: BridgePreparation) {
 const needsReview = preparation?.needsReview === true;
 const start = preparation?.estimatedAt ? Date.parse(preparation.estimatedAt) : NaN;
 const end = preparation?.estimatedReadyAt ? Date.parse(preparation.estimatedReadyAt) : NaN;
 const difference = (end - start) / 60000;
 const suppliedMinutes = Number.isFinite(difference) && difference >= 0 && difference <= 180 ? Math.ceil(difference) : null;
 return { suppliedMinutes, needsReview, defaultRange: kind === "food" && !needsReview && suppliedMinutes === null };
}
