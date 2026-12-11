import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { db } from "@el7bboB/db";
import { ensureCourierDevices } from "./courier-device";
import { ensureFreelanceDispatch, freelanceOffers } from "./freelance-dispatch";
import { FcmError, createFcmSender, parseFcmConfig } from "./fcm-sender";
import { runReadyPushCycle } from "./courier-ready-push";
import { runDatabaseActionableFallback } from "./courier-actionable-fallback";
import type { Principal } from "./wasl-auth";
import { actionablePreview, type ActionableOffer } from "./courier-actionable-preview";
const rows=<T>(result:unknown):T[]=>Array.isArray(result)?result as T[]:(result as {rows:T[]}).rows;
// Only fixed labels are logged: never include exceptions, FCM responses, tokens or account data.
const lastWarning=new Map<string,number>();
function warn(code:"configuration"|"eligibility"|"claim"|"send"|"worker"){
 const now=Date.now(),last=lastWarning.get(code)??0;
 if(now-last<60000)return;
 lastWarning.set(code,now);
 console.warn(`[courier-push] ${code}; will retry when possible`);
}
type Candidate={token:string;user:Principal;notificationVersion?:1|2|3|4};
type Offer={ref:string;merchantName?:string;pickupZone?:string;destinationZone?:string;feeEGP?:number};
type Operations={
 list:()=>Promise<Candidate[]>;
 offers:(user:Principal)=>Promise<{offers:Offer[]}>;
 claim:(token:string,ref:string,lease:string,accountId:string)=>Promise<boolean>;
 sent:(token:string,ref:string,lease:string)=>Promise<void>;
 retry:(token:string,ref:string,lease:string)=>Promise<void>;
 unregister:(token:string)=>Promise<void>;
 send:(token:string,kind?:"offer",notificationVersion?:1|2|3)=>Promise<void>;
 prepareActionable?:(token:string,ref:string,lease:string,accountId:string)=>Promise<void>;
 sendActionable?:(token:string,offer:ActionableOffer)=>Promise<void>;
};
/** One bounded cycle: eligibility stays in freelanceOffers; previews exclude customer details. */
export async function runPushCycle(ops:Operations){
 const candidates=await ops.list();
 for(const candidate of candidates){
  let offers:Offer[];
  try{offers=(await ops.offers(candidate.user)).offers}catch{warn("eligibility");continue}
  for(const offer of offers){
   const lease=randomUUID();let claimed=false;
   try{claimed=await ops.claim(candidate.token,offer.ref,lease,candidate.user.id)}catch{warn("claim");break}
   if(!claimed)continue;
   try{
    const preview=candidate.notificationVersion===4?actionablePreview(lease,candidate.user.id,offer):null;
    if(preview && ops.prepareActionable && ops.sendActionable){await ops.prepareActionable(candidate.token,offer.ref,lease,candidate.user.id);await ops.sendActionable(candidate.token,preview);}
    else if(candidate.notificationVersion===2 || candidate.notificationVersion===3 || candidate.notificationVersion===4) await ops.send(candidate.token,"offer",candidate.notificationVersion===4?3:candidate.notificationVersion);
    else await ops.send(candidate.token);
    await ops.sent(candidate.token,offer.ref,lease)
   }
   catch(error){
    if(error instanceof FcmError && error.code==="fcm_unregistered")await ops.unregister(candidate.token).catch(()=>{});
    else {warn("send");await ops.retry(candidate.token,offer.ref,lease).catch(()=>{});}
   }
   // At most one attempted notification per device per poll.
   break;
  }
 }
}
let ready:Promise<void>|undefined;
export function ensurePushDeliveries(){
 return ready??=(async()=>{
  await ensureCourierDevices();await ensureFreelanceDispatch();
  await db.execute(sql`CREATE TABLE IF NOT EXISTS sharefast_push_deliveries(
   device_token text NOT NULL REFERENCES sharefast_courier_devices(device_token) ON DELETE CASCADE,
   order_ref text NOT NULL REFERENCES wasl_orders(ref) ON DELETE CASCADE,
   state text NOT NULL,lease_id uuid,lease_until timestamptz,next_attempt timestamptz,updated_at timestamptz NOT NULL DEFAULT now(),
   PRIMARY KEY(device_token,order_ref))`);
  await db.execute(sql`ALTER TABLE sharefast_push_deliveries ADD COLUMN IF NOT EXISTS delivery_account_id text`);
  await db.execute(sql`ALTER TABLE sharefast_push_deliveries ADD COLUMN IF NOT EXISTS ack_token uuid`);
  await db.execute(sql`ALTER TABLE sharefast_push_deliveries ADD COLUMN IF NOT EXISTS ack_at timestamptz`);
  await db.execute(sql`ALTER TABLE sharefast_push_deliveries ADD COLUMN IF NOT EXISTS fallback_after timestamptz`);
  await db.execute(sql`ALTER TABLE sharefast_push_deliveries ADD COLUMN IF NOT EXISTS fallback_done boolean NOT NULL DEFAULT false`);
  await db.execute(sql`ALTER TABLE sharefast_push_deliveries ADD COLUMN IF NOT EXISTS fallback_lease uuid`);
  await db.execute(sql`ALTER TABLE sharefast_push_deliveries ADD COLUMN IF NOT EXISTS fallback_lease_until timestamptz`);
  await db.execute(sql`CREATE UNIQUE INDEX IF NOT EXISTS sharefast_push_ack_token_idx ON sharefast_push_deliveries(ack_token) WHERE ack_token IS NOT NULL`);
 })().catch(error=>{ready=undefined;throw error});
}
export async function claimPushDelivery(token:string,ref:string,lease:string,accountId:string){
 const result=await db.execute(sql`INSERT INTO sharefast_push_deliveries(device_token,order_ref,state,lease_id,lease_until)
  SELECT d.device_token,o.ref,'sending',${lease}::uuid,now()+interval '1 minute'
  FROM sharefast_courier_devices d JOIN wasl_sessions s ON s.token_hash=d.session_hash AND s.account_id=d.account_id
  JOIN wasl_accounts a ON a.id=d.account_id JOIN wasl_courier_accounts c ON c.ref=a.courier_ref
  JOIN sharefast_freelance_availability av ON av.account_id=a.id AND av.courier_ref=c.ref
  JOIN wasl_orders o ON o.ref=${ref}
  WHERE d.device_token=${token} AND d.account_id=${accountId} AND s.expires_at>now()
    AND a.role='courier' AND a.status='active' AND c.status='active' AND av.available=true
    AND o.status='searching' AND o.courier_ref IS NULL AND (o.courier IS NULL OR btrim(o.courier)='')
    AND (o.company_ref IS NULL OR btrim(o.company_ref)='')
  ON CONFLICT(device_token,order_ref) DO UPDATE SET state='sending',lease_id=excluded.lease_id,
    lease_until=excluded.lease_until,updated_at=now(),delivery_account_id=NULL,ack_token=NULL,ack_at=NULL,fallback_after=NULL,
    fallback_done=false,fallback_lease=NULL,fallback_lease_until=NULL
  WHERE sharefast_push_deliveries.state<>'sent' AND (sharefast_push_deliveries.lease_until IS NULL OR sharefast_push_deliveries.lease_until<now())
    AND (sharefast_push_deliveries.next_attempt IS NULL OR sharefast_push_deliveries.next_attempt<=now())
  RETURNING order_ref`);
 return rows(result).length===1;
}
async function updateDelivery(token:string,ref:string,lease:string,success:boolean){
 await db.execute(sql`UPDATE sharefast_push_deliveries SET state=${success?"sent":"retry"},lease_id=NULL,lease_until=NULL,
  next_attempt=CASE WHEN ${success} THEN NULL ELSE now()+interval '1 minute' END,updated_at=now()
  WHERE device_token=${token} AND order_ref=${ref} AND lease_id=${lease}::uuid`);
}
let candidateCursor="";
async function listCandidates():Promise<Candidate[]>{
 type Record={token:string;id:string;ref:string;name:string;phone:string;zone:string;governorate:string;address:string;notificationVersion:1|2|3|4};
 const result=await db.execute(sql`SELECT d.device_token AS token,d.notification_version AS "notificationVersion",a.id,c.ref,c.name,c.phone,c.zone,c.governorate,c.address
  FROM sharefast_courier_devices d JOIN wasl_sessions s ON s.token_hash=d.session_hash AND s.account_id=d.account_id
  JOIN wasl_accounts a ON a.id=d.account_id JOIN wasl_courier_accounts c ON c.ref=a.courier_ref
  JOIN sharefast_freelance_availability av ON av.account_id=a.id AND av.courier_ref=c.ref
  WHERE s.expires_at>now() AND a.role='courier' AND a.status='active' AND c.status='active' AND av.available=true
   AND d.device_token>${candidateCursor}
  ORDER BY d.device_token ASC LIMIT 100`);
 const page=rows<Record>(result);
 candidateCursor=page.length===100 ? page[page.length-1]!.token : "";
 return page.map(r=>({token:r.token,notificationVersion:r.notificationVersion,user:{id:r.id,role:"courier",ref:r.ref,name:r.name,phone:r.phone,
  zone:r.zone,governorate:r.governorate,address:r.address,status:"active",phoneVerified:false}}));
}
export async function runDatabasePushCycle(sender:{send:(token:string,kind?:"offer",notificationVersion?:1|2|3)=>Promise<void>;sendActionable?:(token:string,offer:ActionableOffer)=>Promise<void>}){
 await ensurePushDeliveries();
 await runPushCycle({list:listCandidates,offers:freelanceOffers,claim:claimPushDelivery,
  sent:(t,r,l)=>updateDelivery(t,r,l,true),retry:(t,r,l)=>updateDelivery(t,r,l,false),
  unregister:async token=>{await db.execute(sql`DELETE FROM sharefast_courier_devices WHERE device_token=${token}`)},send:sender.send,
  prepareActionable:async(token,ref,lease,accountId)=>{
   const result=await db.execute(sql`UPDATE sharefast_push_deliveries p SET delivery_account_id=${accountId},ack_token=${lease}::uuid,ack_at=NULL,
    fallback_after=now()+interval '30 seconds',fallback_done=false FROM sharefast_courier_devices d
    WHERE p.device_token=${token} AND p.order_ref=${ref} AND p.lease_id=${lease}::uuid AND p.state='sending'
     AND d.device_token=p.device_token AND d.account_id=${accountId} RETURNING p.order_ref`);
   if(!rows(result).length)throw Error("delivery_lease_lost");
  },sendActionable:sender.sendActionable});
}
let running=false;
export function startCourierPushWorker(){
 if(process.env.SHAREFAST_PUSH_ENABLED!=="true")return;
 let config;
 try{config=parseFcmConfig(process.env.FIREBASE_SERVICE_ACCOUNT_JSON)}catch{warn("configuration");return}
 const sender=createFcmSender(config);
 const tick=async()=>{if(running)return;running=true;try{try{await runDatabasePushCycle(sender)}catch{warn("worker")} try{await runReadyPushCycle(sender)}catch{warn("worker")} try{await runDatabaseActionableFallback(sender)}catch{warn("worker")}}finally{running=false}};
 void tick();const timer=setInterval(()=>void tick(),15000);timer.unref();
}
