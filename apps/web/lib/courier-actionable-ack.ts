import {sql} from "drizzle-orm";
import {db} from "@el7bboB/db";
import {ensurePushDeliveries} from "./courier-push-worker";
/** Random per-attempt receipt proves display, not identity or order acceptance. */
export async function acknowledgeActionable(ack:string,accountId:string){
 await ensurePushDeliveries();
 await db.execute(sql`UPDATE sharefast_push_deliveries p SET ack_at=now(),state='sent',lease_id=NULL,lease_until=NULL,updated_at=now()
  FROM sharefast_courier_devices d JOIN wasl_sessions s ON s.token_hash=d.session_hash AND s.account_id=d.account_id
  WHERE p.ack_token=${ack}::uuid AND p.state IN ('sending','sent') AND p.ack_at IS NULL
   AND p.device_token=d.device_token AND p.delivery_account_id=d.account_id AND d.account_id=${accountId} AND s.expires_at>now()`);
}
