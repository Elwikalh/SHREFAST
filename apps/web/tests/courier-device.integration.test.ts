import { PGlite } from "@electric-sql/pglite";
import { PgDialect } from "drizzle-orm/pg-core";
import { type SQL } from "drizzle-orm";
import { createHash } from "node:crypto";
import { beforeAll, afterAll, expect, it, vi } from "vitest";
const f=vi.hoisted(()=>({execute:vi.fn()}));
vi.mock("@el7bboB/db",()=>({db:f}));
vi.mock("../lib/wasl-auth",()=>({ensureAuthTables:vi.fn(async()=>{})}));
import {ensureCourierDevices, registerCourierDevice} from "../lib/courier-device";
const db=new PGlite(),dialect=new PgDialect();
const session="a".repeat(64), hash=createHash("sha256").update(session).digest("hex");
const token="t".repeat(64);
beforeAll(async()=>{
 f.execute.mockImplementation(async(q:SQL)=>{const c=dialect.sqlToQuery(q);return (await db.query(c.sql,c.params)).rows});
 await db.exec(`CREATE TABLE wasl_courier_accounts(ref text PRIMARY KEY,status text NOT NULL);
 CREATE TABLE wasl_accounts(id text PRIMARY KEY,role text NOT NULL,status text NOT NULL,courier_ref text);
 CREATE TABLE wasl_sessions(token_hash text PRIMARY KEY,account_id text REFERENCES wasl_accounts(id),expires_at timestamptz);
 INSERT INTO wasl_courier_accounts VALUES('CRX-1','active');
 INSERT INTO wasl_accounts VALUES('courier','courier','active','CRX-1'),('other','merchant','active',NULL);`);
 await db.query("INSERT INTO wasl_sessions VALUES($1,'courier',now()+interval '1 day')",[hash]);
 await ensureCourierDevices();
},30000);
afterAll(()=>db.close());
it("registers only for the owning active session, and logout removes it",async()=>{
 await expect(registerCourierDevice("other",session,token)).rejects.toThrow("session_expired");
 await registerCourierDevice("courier",session,token);
 expect((await db.query("SELECT account_id FROM sharefast_courier_devices")).rows).toEqual([{account_id:"courier"}]);
 await db.query("DELETE FROM wasl_sessions WHERE token_hash=$1",[hash]);
 expect((await db.query("SELECT * FROM sharefast_courier_devices")).rows).toHaveLength(0);
});
it("refuses to bind a suspended courier or expired session",async()=>{
 await db.query("INSERT INTO wasl_sessions VALUES($1,'courier',now()+interval '1 day')",[hash]);
 await db.exec("UPDATE wasl_courier_accounts SET status='suspended'");
 await expect(registerCourierDevice("courier",session,token)).rejects.toThrow("session_expired");
 await db.exec("UPDATE wasl_courier_accounts SET status='active'; UPDATE wasl_sessions SET expires_at=now()-interval '1 day'");
 await expect(registerCourierDevice("courier",session,token)).rejects.toThrow("session_expired");
});
it("registers ringtone support and safely reverts for an older installed version",async()=>{
 await db.exec("UPDATE wasl_sessions SET expires_at=now()+interval '1 day'");
 await registerCourierDevice("courier",session,token,2);
 expect((await db.query("SELECT notification_version FROM sharefast_courier_devices WHERE device_token=$1",[token])).rows).toEqual([{notification_version:2}]);
 await registerCourierDevice("courier",session,token);
 expect((await db.query("SELECT notification_version FROM sharefast_courier_devices WHERE device_token=$1",[token])).rows).toEqual([{notification_version:1}]);
});
