import { createHash } from "node:crypto";
import { sql } from "drizzle-orm";
import { db } from "@el7bboB/db";
import { ensureAuthTables } from "./wasl-auth";

let ready: Promise<void> | undefined;
export function ensureCourierDevices() {
 return ready ??= (async()=>{
  await ensureAuthTables();
  await db.execute(sql`CREATE TABLE IF NOT EXISTS sharefast_courier_devices (
    device_token text PRIMARY KEY,
    session_hash text NOT NULL REFERENCES wasl_sessions(token_hash) ON DELETE CASCADE,
    account_id text NOT NULL REFERENCES wasl_accounts(id) ON DELETE CASCADE,
    updated_at timestamptz NOT NULL DEFAULT now()
  )`);
 })().catch(error=>{ready=undefined;throw error});
}
export function parseDeviceToken(value: unknown): string {
 if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("invalid_device");
 const object=value as Record<string,unknown>;
 if(Object.keys(object).join(",")!=="token" || typeof object.token!=="string" || !/^[A-Za-z0-9_:\-]{32,4096}$/.test(object.token)) throw new Error("invalid_device");
 return object.token;
}
export async function registerCourierDevice(accountId: string, session: string, token: string) {
 await ensureCourierDevices();
 const hash=createHash("sha256").update(session).digest("hex");
 // Associate with a live authenticated courier session; logging out cascades to the device.
 const result=await db.execute(sql`INSERT INTO sharefast_courier_devices(device_token,session_hash,account_id)
  SELECT ${token},s.token_hash,s.account_id FROM wasl_sessions s JOIN wasl_accounts a ON a.id=s.account_id
  JOIN wasl_courier_accounts c ON c.ref=a.courier_ref
  WHERE s.token_hash=${hash} AND s.account_id=${accountId} AND s.expires_at > now()
    AND a.role='courier' AND a.status='active' AND c.status='active'
  ON CONFLICT(device_token) DO UPDATE SET session_hash=excluded.session_hash,
    account_id=excluded.account_id,updated_at=now() RETURNING account_id`);
 const rows=Array.isArray(result)?result:(result as {rows:unknown[]}).rows;
 if(rows.length!==1) throw new Error("session_expired");
}
