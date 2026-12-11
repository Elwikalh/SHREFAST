import { createHash } from "node:crypto";
import { sql } from "drizzle-orm";
import { db } from "@el7bboB/db";
import { ensurePushDeliveries } from "./courier-push-worker";
import { ensureReadyPushDeliveries } from "./courier-ready-push";

/** Session-scoped diagnostics only: never expose device tokens, order data or credentials. */
export async function readCourierPushStatus(accountId: string, session: string) {
 await ensurePushDeliveries();await ensureReadyPushDeliveries();
 const hash=createHash("sha256").update(session).digest("hex");
 const result=await db.execute(sql`WITH attempts AS (
   SELECT p.state,p.updated_at FROM sharefast_push_deliveries p JOIN sharefast_courier_devices d ON d.device_token=p.device_token
    JOIN wasl_sessions s ON s.token_hash=d.session_hash WHERE d.account_id=${accountId} AND s.account_id=${accountId} AND d.session_hash=${hash} AND s.expires_at>now()
   UNION ALL
   SELECT p.state,p.updated_at FROM sharefast_ready_push_deliveries p JOIN sharefast_courier_devices d ON d.device_token=p.device_token
    JOIN wasl_sessions s ON s.token_hash=d.session_hash WHERE d.account_id=${accountId} AND s.account_id=${accountId} AND d.session_hash=${hash} AND s.expires_at>now()
  ) SELECT
   EXISTS(SELECT 1 FROM sharefast_courier_devices d JOIN wasl_sessions s ON s.token_hash=d.session_hash
     WHERE d.account_id=${accountId} AND s.account_id=${accountId} AND d.session_hash=${hash} AND s.expires_at>now()) AS registered,
   (SELECT state FROM attempts ORDER BY updated_at DESC LIMIT 1) AS latest,
   (SELECT max(updated_at) FROM attempts) AS latest_at`);
 const rows=Array.isArray(result)?result:(result as {rows:unknown[]}).rows;
 const row=rows[0] as {registered:boolean;latest:string|null;latest_at:Date|string|null};
 const latest=["sent","retry","sending"].includes(row.latest ?? "")?row.latest:null;
 return {registered:row.registered,latest,latestAt:latest && row.latest_at ? new Date(row.latest_at).toISOString() : null};
}
