import { expect, it } from "vitest";
import { bridgePreparationEstimate } from "../lib/preparation-estimate";
it("uses an ordinary 10–15 minute range only for food orders linked to El7bbob",()=>{
 expect(bridgePreparationEstimate("food",null)).toEqual({suppliedMinutes:null,needsReview:false,defaultRange:true});
 expect(bridgePreparationEstimate("standalone",null).defaultRange).toBe(false);
 expect(bridgePreparationEstimate(null,null).defaultRange).toBe(false);
});
it("prioritizes a supplied kitchen estimate and does not assert readiness",()=>{
 expect(bridgePreparationEstimate("food",{estimatedAt:"2026-12-11T00:00:00.000Z",estimatedReadyAt:"2026-12-11T00:25:00.000Z"})).toEqual({suppliedMinutes:25,needsReview:false,defaultRange:false});
});
it("does not invent a normal estimate for orders needing review",()=>{
 expect(bridgePreparationEstimate("food",{needsReview:true,estimatedReadyAt:null})).toEqual({suppliedMinutes:null,needsReview:true,defaultRange:false});
});
