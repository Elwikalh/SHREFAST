import { createSign } from "node:crypto";

/** OAuth and FCM transport only. It never logs credentials, device tokens or HTTP bodies. */
type FcmConfig={projectId:string;clientEmail:string;privateKey:string};
type Fetch=typeof fetch;
type FcmErrorCode="not_configured"|"oauth_failed"|"fcm_unregistered"|"fcm_failed";
export class FcmError extends Error {constructor(public readonly code:FcmErrorCode){super(code)}}
function b64(value:unknown){return Buffer.from(JSON.stringify(value)).toString("base64url")}
export function parseFcmConfig(raw:string|undefined):FcmConfig {
 try {
  const v=JSON.parse(raw || "") as Record<string,unknown>;
  if(v.type!=="service_account" || typeof v.project_id!=="string" || !/^[a-z][a-z0-9-]{4,61}[a-z0-9]$/.test(v.project_id) ||
     typeof v.client_email!=="string" || !v.client_email.endsWith("@"+v.project_id+".iam.gserviceaccount.com") ||
     typeof v.private_key!=="string" || !v.private_key.startsWith("-----BEGIN PRIVATE KEY-----")) throw Error();
  return {projectId:v.project_id,clientEmail:v.client_email,privateKey:v.private_key};
 }catch{throw new FcmError("not_configured")}
}
export function createFcmSender(config:FcmConfig, options:{fetch?:Fetch;now?:()=>number}={}) {
 const fetcher=options.fetch || fetch, now=options.now || Date.now;
 let cached:{token:string;expiresAt:number}|null=null;
 let pending:Promise<string>|null=null;
 async function authorize() {
  if(cached && cached.expiresAt>now()+60000)return cached.token;
  if(pending)return pending;
  pending=(async()=>{
   try {
    const issued=Math.floor(now()/1000);
    const claim=b64({iss:config.clientEmail,scope:"https://www.googleapis.com/auth/firebase.messaging",aud:"https://oauth2.googleapis.com/token",iat:issued,exp:issued+3600});
    const data=b64({alg:"RS256",typ:"JWT"})+"."+claim;
    const sign=createSign("RSA-SHA256");sign.update(data);sign.end();
    const assertion=data+"."+sign.sign(config.privateKey).toString("base64url");
    const response=await fetcher("https://oauth2.googleapis.com/token",{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},
      body:new URLSearchParams({grant_type:"urn:ietf:params:oauth:grant-type:jwt-bearer",assertion}),signal:AbortSignal.timeout(10000)});
    if(!response.ok)throw Error();
    const v=await response.json() as {access_token?:unknown;expires_in?:unknown};
    if(typeof v.access_token!=="string" || !v.access_token || typeof v.expires_in!=="number" || !Number.isFinite(v.expires_in) || v.expires_in<=60)throw Error();
    cached={token:v.access_token,expiresAt:now()+Math.min(v.expires_in,3600)*1000};
    return cached.token;
   }catch{throw new FcmError("oauth_failed")}
  })();
  try{return await pending}finally{pending=null}
 }
 async function transmit(message:Record<string,unknown>) {
  const access=await authorize();let response:Response;
  try {response=await fetcher(`https://fcm.googleapis.com/v1/projects/${config.projectId}/messages:send`,{
    method:"POST",headers:{"Content-Type":"application/json",Authorization:`Bearer ${access}`},
    body:JSON.stringify({message}),signal:AbortSignal.timeout(10000)
  })}catch{throw new FcmError("fcm_failed")}
  if(response.ok)return;
  if(response.status===401)cached=null;
  if(response.status===404){
   try{const body=await response.json() as {error?:{details?:{errorCode?:string}[]}};
    if(body.error?.details?.some(x=>x.errorCode==="UNREGISTERED"))throw new FcmError("fcm_unregistered");
   }catch(error){if(error instanceof FcmError)throw error}
  }
  throw new FcmError("fcm_failed");
 }
 async function send(token:string, kind:"offer"|"ready"="offer", notificationVersion:1|2|3=1) {
  return transmit({token,
   notification:kind==="ready" ? {title:"الطلب جاهز للاستلام",body:"افتح شير فاست وراجع رحلتك."} : {title:"طلب توصيل جديد",body:"افتح شير فاست لمعرفة التفاصيل."},
   android:{priority:"high",ttl:"60s",notification:{channel_id:notificationVersion===3?"courier_alerts_v3":notificationVersion===2?"courier_alerts_v2":"courier_offers",icon:"ic_notification",notification_priority:"PRIORITY_HIGH",...(notificationVersion===2?{sound:"courier_ring"}:{default_sound:true}),default_vibrate_timings:true}},
   data:{kind:kind==="ready"?"courier_ready":"courier_offer"}});
 }
 type OfferPayload={ack:string;account:string;ref:string;merchant:string;pickup:string;destination:string;fee:string};
 async function sendActionable(token:string,offer:OfferPayload){
  return transmit({token,android:{priority:"high",ttl:"60s"},data:{protocol:"actionable-v1",ack:offer.ack,account:offer.account,ref:offer.ref,merchant:offer.merchant,pickup:offer.pickup,destination:offer.destination,fee:offer.fee}});
 }
 async function sendOfferFallback(token:string,ack:string){
  return transmit({token,notification:{title:"طلب توصيل جديد",body:"افتح شير فاست لمعرفة التفاصيل."},
   android:{priority:"high",ttl:"60s",notification:{tag:"offer-"+ack,channel_id:"courier_alerts_v3",icon:"ic_notification",notification_priority:"PRIORITY_HIGH",default_sound:true,default_vibrate_timings:true}},
   data:{kind:"courier_offer",tag:"offer-"+ack}});
 }
 return {send,sendActionable,sendOfferFallback};
}
