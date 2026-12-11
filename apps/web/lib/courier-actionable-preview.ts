/** Whitelisted, bounded, non-customer information only. This never authorizes a claim. */
export type ActionableOffer={ack:string;account:string;ref:string;merchant:string;pickup:string;destination:string;fee:string};
type Offer={ref:string;merchantName?:string;pickupZone?:string;destinationZone?:string;feeEGP?:number};
const clean=(s:unknown,max:number)=>typeof s==="string"?s.replace(/[\u0000-\u001f\u007f]/g," ").trim().slice(0,max):"";
export function actionablePreview(ack:string,account:string,offer:Offer):ActionableOffer|null {
 const result={ack,account:clean(account,128),ref:clean(offer.ref,80),merchant:clean(offer.merchantName,80),pickup:clean(offer.pickupZone,80),destination:clean(offer.destinationZone,80),fee:String(offer.feeEGP??"")};
 if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(ack) || !result.account||!result.ref||!result.merchant||!result.pickup||!result.destination || !Number.isFinite(offer.feeEGP) || (offer.feeEGP??-1)<0 || (offer.feeEGP??0)>1000000)return null;
 return result;
}
