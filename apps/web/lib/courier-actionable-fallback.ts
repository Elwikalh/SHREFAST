import {randomUUID} from "node:crypto";
import {sql} from "drizzle-orm";
import {db} from "@el7bboB/db";
import {freelanceOffers} from "./freelance-dispatch";
import {FcmError} from "./fcm-sender";
import {ensurePushDeliveries} from "./courier-push-worker";
import type {Principal} from "./wasl-auth";
const rows=<T>(r:unknown):T[]=>Array.isArray(r)?r as T[]:(r as {rows:T[]}).rows;
type Candidate={token:string;ref:string;ack:string;user:Principal};
type Ops={list:()=>Promise<Candidate[]>;claim:(c:Candidate,lease:string)=>Promise<boolean>;
 eligible:(c:Candidate)=>Promise<boolean>;pending:(c:Candidate,lease:string)=>Promise<boolean>;
 send:(token:string,ack:string)=>Promise<void>;done:(c:Candidate,lease:string)=>Promise<void>;
 retry:(c:Candidate,lease:string)=>Promise<void>;unregister:(token:string)=>Promise<void>};
/** A retry-safe fallback after no native display receipt, rechecked against the live offer. */
export async function runActionableFallbackCycle(ops:Ops){
 for(const c of await ops.list()){
  const lease=randomUUID();if(!await ops.claim(c,lease))continue;
  try{
   if(!await ops.eligible(c)){await ops.done(c,lease);continue;}
   if(!await ops.pending(c,lease))continue;
   await ops.send(c.token,c.ack);await ops.done(c,lease);
  }catch(error){
   if(error instanceof FcmError&&error.code==="fcm_unregistered")await ops.unregister(c.token).catch(()=>{});
   else await ops.retry(c,lease).catch(()=>{});
  }
 }
}
export async function runDatabaseActionableFallback(sender:{sendOfferFallback:(token:string,ack:string)=>Promise<void>}){
 await ensurePushDeliveries();
 type Row={token:string;ref:string;ack:string;id:string;courierRef:string;name:string;phone:string;zone:string;governorate:string;address:string};
 await runActionableFallbackCycle({
  list:async()=>{
   const result=await db.execute(sql`SELECT p.device_token AS token,p.order_ref AS ref,p.ack_token::text AS ack,a.id,c.ref AS "courierRef",c.name,c.phone,c.zone,c.governorate,c.address
    FROM sharefast_push_deliveries p JOIN sharefast_courier_devices d ON d.device_token=p.device_token AND d.account_id=p.delivery_account_id
    JOIN wasl_sessions s ON s.token_hash=d.session_hash AND s.account_id=d.account_id JOIN wasl_accounts a ON a.id=d.account_id
    JOIN wasl_courier_accounts c ON c.ref=a.courier_ref
    WHERE p.state='sent' AND p.ack_token IS NOT NULL AND p.ack_at IS NULL AND p.fallback_done=false
      AND p.fallback_after<=now() AND (p.fallback_lease_until IS NULL OR p.fallback_lease_until<now())
      AND p.updated_at>now()-interval '5 minutes' AND s.expires_at>now() AND a.role='courier' AND a.status='active' AND c.status='active'
    ORDER BY p.fallback_after ASC LIMIT 50`);
   return rows<Row>(result).map(r=>({token:r.token,ref:r.ref,ack:r.ack,user:{id:r.id,role:"courier",ref:r.courierRef,name:r.name,phone:r.phone,zone:r.zone,governorate:r.governorate,address:r.address,status:"active",phoneVerified:false}}));
  },
  claim:async(c,lease)=>rows(await db.execute(sql`UPDATE sharefast_push_deliveries p SET fallback_lease=${lease}::uuid,fallback_lease_until=now()+interval '1 minute'
   FROM sharefast_courier_devices d JOIN wasl_sessions s ON s.token_hash=d.session_hash AND s.account_id=d.account_id
   WHERE p.device_token=${c.token} AND p.order_ref=${c.ref} AND p.ack_token=${c.ack}::uuid AND p.state='sent'
    AND p.ack_at IS NULL AND p.fallback_done=false AND p.fallback_after<=now() AND (p.fallback_lease_until IS NULL OR p.fallback_lease_until<now())
    AND p.device_token=d.device_token AND p.delivery_account_id=d.account_id AND d.account_id=${c.user.id} AND s.expires_at>now() RETURNING p.order_ref`)).length===1,
  eligible:async c=>(await freelanceOffers(c.user)).offers.some(o=>o.ref===c.ref),
  pending:async(c,lease)=>rows(await db.execute(sql`SELECT p.order_ref FROM sharefast_push_deliveries p
   JOIN sharefast_courier_devices d ON d.device_token=p.device_token AND d.account_id=p.delivery_account_id
   JOIN wasl_sessions s ON s.token_hash=d.session_hash AND s.account_id=d.account_id
   WHERE p.device_token=${c.token} AND p.order_ref=${c.ref} AND p.ack_token=${c.ack}::uuid AND p.fallback_lease=${lease}::uuid
    AND p.ack_at IS NULL AND p.fallback_done=false AND d.account_id=${c.user.id} AND s.expires_at>now()`)).length===1,
  send:sender.sendOfferFallback,
  done:async(c,lease)=>{await db.execute(sql`UPDATE sharefast_push_deliveries SET fallback_done=true,fallback_lease=NULL,fallback_lease_until=NULL
   WHERE device_token=${c.token} AND order_ref=${c.ref} AND ack_token=${c.ack}::uuid AND fallback_lease=${lease}::uuid`)},
  retry:async(c,lease)=>{await db.execute(sql`UPDATE sharefast_push_deliveries SET fallback_lease=NULL,fallback_lease_until=NULL,fallback_after=now()+interval '30 seconds'
   WHERE device_token=${c.token} AND order_ref=${c.ref} AND ack_token=${c.ack}::uuid AND fallback_lease=${lease}::uuid`)},
  unregister:async token=>{await db.execute(sql`DELETE FROM sharefast_courier_devices WHERE device_token=${token}`)},
 });
}
