import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { db } from "@el7bboB/db";
import { ensureCourierDevices } from "./courier-device";
import { ensureFreelanceDispatch } from "./freelance-dispatch";
import { FcmError } from "./fcm-sender";
const rows=<T>(r:unknown):T[]=>Array.isArray(r)?r as T[]:(r as {rows:T[]}).rows;
let ready:Promise<void>|undefined;
export function ensureReadyPushDeliveries() {
 return ready??=(async()=>{
  await ensureCourierDevices();await ensureFreelanceDispatch();
  await db.execute(sql`CREATE TABLE IF NOT EXISTS sharefast_ready_push_deliveries (
    device_token text NOT NULL REFERENCES sharefast_courier_devices(device_token) ON DELETE CASCADE,
    event_id bigint NOT NULL REFERENCES sharefast_preparation_events(id) ON DELETE CASCADE,
    state text NOT NULL,lease_id uuid,lease_until timestamptz,next_attempt timestamptz,updated_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY(device_token,event_id))`);
 })().catch(error=>{ready=undefined;throw error});
}
// A ready notice is only for the authenticated courier assigned to this still-uncollected order.
// Availability for NEW work must not prevent updates about an existing assignment.
const readyEligible=sql`a.role='courier' AND a.status='active' AND c.status='active' AND s.expires_at>now()
 AND o.status='accepted' AND l.cancel_requested=false AND e.ready_at IS NOT NULL
 AND (o.courier_ref=c.ref OR EXISTS(SELECT 1 FROM wasl_couriers f WHERE f.ref=o.courier_ref AND f.account_id=a.id AND f.status='active'))`;
export async function claimReadyPush(token:string,eventId:string,accountId:string,lease:string) {
 const result=await db.execute(sql`INSERT INTO sharefast_ready_push_deliveries(device_token,event_id,state,lease_id,lease_until)
  SELECT d.device_token,e.id,'sending',${lease}::uuid,now()+interval '1 minute'
  FROM sharefast_courier_devices d JOIN wasl_sessions s ON s.token_hash=d.session_hash AND s.account_id=d.account_id
  JOIN wasl_accounts a ON a.id=d.account_id JOIN wasl_courier_accounts c ON c.ref=a.courier_ref
  JOIN sharefast_preparation_events e ON e.id=${eventId}::bigint
  JOIN sharefast_el7bbob_links l ON l.external_order_id=e.external_order_id AND l.order_ref=e.order_ref
  JOIN wasl_orders o ON o.ref=e.order_ref
  WHERE d.device_token=${token} AND d.account_id=${accountId} AND ${readyEligible}
  ON CONFLICT(device_token,event_id) DO UPDATE SET state='sending',lease_id=excluded.lease_id,
   lease_until=excluded.lease_until,updated_at=now()
  WHERE sharefast_ready_push_deliveries.state<>'sent'
    AND (sharefast_ready_push_deliveries.lease_until IS NULL OR sharefast_ready_push_deliveries.lease_until<now())
    AND (sharefast_ready_push_deliveries.next_attempt IS NULL OR sharefast_ready_push_deliveries.next_attempt<=now())
  RETURNING event_id`);
 return rows(result).length===1;
}
async function update(token:string,eventId:string,lease:string,success:boolean) {
 await db.execute(sql`UPDATE sharefast_ready_push_deliveries SET state=${success?'sent':'retry'},lease_id=NULL,lease_until=NULL,
  next_attempt=CASE WHEN ${success} THEN NULL ELSE now()+interval '1 minute' END,updated_at=now()
  WHERE device_token=${token} AND event_id=${eventId}::bigint AND lease_id=${lease}::uuid`);
}
/** Bounded, deduplicated, privacy-preserving ready notifications; no customer or order data in payloads. */
export async function runReadyPushCycle(sender:{send:(token:string,kind:'ready',notificationVersion?:1|2|3)=>Promise<void>}) {
 if(process.env.SHAREFAST_EL7BBOB_ENABLED!=="true")return;
 await ensureReadyPushDeliveries();
 const result=await db.execute(sql`SELECT d.device_token AS token,d.notification_version AS "notificationVersion",d.account_id AS "accountId",e.id::text AS "eventId"
  FROM sharefast_courier_devices d JOIN wasl_sessions s ON s.token_hash=d.session_hash AND s.account_id=d.account_id
  JOIN wasl_accounts a ON a.id=d.account_id JOIN wasl_courier_accounts c ON c.ref=a.courier_ref
  JOIN wasl_orders o ON (o.courier_ref=c.ref OR EXISTS(SELECT 1 FROM wasl_couriers f WHERE f.ref=o.courier_ref AND f.account_id=a.id AND f.status='active'))
  JOIN sharefast_preparation_events e ON e.order_ref=o.ref
  JOIN sharefast_el7bbob_links l ON l.external_order_id=e.external_order_id AND l.order_ref=e.order_ref
  LEFT JOIN sharefast_ready_push_deliveries p ON p.device_token=d.device_token AND p.event_id=e.id
  WHERE ${readyEligible} AND (p.state IS NULL OR (p.state<>'sent' AND (p.lease_until IS NULL OR p.lease_until<now())
    AND (p.next_attempt IS NULL OR p.next_attempt<=now())))
  ORDER BY e.ready_at ASC,d.device_token ASC LIMIT 100`);
 for(const candidate of rows<{token:string;accountId:string;eventId:string;notificationVersion:1|2|3|4}>(result)) {
  const lease=randomUUID();
  if(!await claimReadyPush(candidate.token,candidate.eventId,candidate.accountId,lease))continue;
  try {if(candidate.notificationVersion===2 || candidate.notificationVersion===3 || candidate.notificationVersion===4) await sender.send(candidate.token,'ready',candidate.notificationVersion===4?3:candidate.notificationVersion); else await sender.send(candidate.token,'ready');await update(candidate.token,candidate.eventId,lease,true)}
  catch(error) {
   if(error instanceof FcmError && error.code==='fcm_unregistered')
    await db.execute(sql`DELETE FROM sharefast_courier_devices WHERE device_token=${candidate.token}`);
   else await update(candidate.token,candidate.eventId,lease,false);
  }
 }
}
