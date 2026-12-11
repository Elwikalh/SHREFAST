import { PGlite } from "@electric-sql/pglite";
import { PgDialect } from "drizzle-orm/pg-core";
import { type SQL } from "drizzle-orm";
import { createHash } from "node:crypto";
import { beforeAll,afterAll,expect,it,vi } from "vitest";
const f=vi.hoisted(()=>({execute:vi.fn(),transaction:vi.fn()}));
vi.mock("@el7bboB/db",()=>({db:f}));
import {ensureAuthTables} from "../lib/wasl-auth";
import {ensureFreelanceDispatch,saveDispatchSetting} from "../lib/freelance-dispatch";
import {registerCourierDevice} from "../lib/courier-device";
import {runDatabasePushCycle} from "../lib/courier-push-worker";
import {readCourierPushStatus} from "../lib/courier-push-status";
import type {Principal} from "../lib/wasl-auth";
const db=new PGlite(),dialect=new PgDialect();
const principal=(id:string,ref:string,role:Principal['role']):Principal=>({id,ref,role,name:"test",phone:"01000000001",zone:"zone",governorate:"gov",address:"",status:"active",phoneVerified:false});
const session="a".repeat(64), token="t".repeat(64);
beforeAll(async()=>{
 f.execute.mockImplementation(async(q:SQL)=>{const c=dialect.sqlToQuery(q);return (await db.query(c.sql,c.params)).rows});
 f.transaction.mockImplementation((cb:(tx:{execute:(q:SQL)=>Promise<unknown>})=>Promise<unknown>)=>db.transaction(tx=>cb({execute:async q=>{const c=dialect.sqlToQuery(q);return(await tx.query(c.sql,c.params)).rows}})));
 await ensureAuthTables();await ensureFreelanceDispatch();
 await db.exec(`INSERT INTO wasl_entities(ref,type,name,phone,governorate,zone,address) VALUES('SX-1','merchant','مطعم','01000000001','gov','zone','private address');
 INSERT INTO wasl_courier_accounts(ref,name,phone,password_hash,governorate,zone,status)VALUES('CRX-1','مندوب','01000000002','unused','gov','zone','active');
 INSERT INTO wasl_accounts(id,role,entity_ref,courier_ref,name,phone,password_hash,status)VALUES
 ('merchant','merchant','SX-1',NULL,'مطعم','01000000001','unused','active'),('courier','courier',NULL,'CRX-1','مندوب','01000000002','unused','active');
 INSERT INTO wasl_orders(ref,merchant_ref,merchant_name,merchant_zone,from_addr,dest_zone,to_addr,fee,customer_phone,status)VALUES
 ('SX-10','SX-1','مطعم','zone','private address','zone','private customer address',20,'private phone','searching');`);
 await db.query("INSERT INTO wasl_sessions(token_hash,account_id,expires_at) VALUES($1,'courier',now()+interval '1 day')",[createHash('sha256').update(session).digest('hex')]);
 await saveDispatchSetting(principal('merchant','SX-1','merchant'),{enabled:true,expectedRevision:0});
 await saveDispatchSetting(principal('courier','CRX-1','courier'),{enabled:true,expectedRevision:0});
 await registerCourierDevice('courier',session,token);
},30000);
afterAll(()=>db.close());
it("links real eligible-order logic to a single generic device push",async()=>{
 expect(await readCourierPushStatus("courier",session)).toEqual({registered:true,latest:null,latestAt:null});
 expect(await readCourierPushStatus("courier","other-session")).toEqual({registered:false,latest:null,latestAt:null});
 expect(await readCourierPushStatus("other-account",session)).toEqual({registered:false,latest:null,latestAt:null});
 const send=vi.fn().mockResolvedValue(undefined);await runDatabasePushCycle({send});await runDatabasePushCycle({send});
 expect(send).toHaveBeenCalledTimes(1);expect(send).toHaveBeenCalledWith(token);
 expect(await readCourierPushStatus("courier",session)).toEqual({registered:true,latest:"sent",latestAt:expect.any(String)});
 const recorded=await db.query("SELECT state,order_ref FROM sharefast_push_deliveries");expect(recorded.rows).toEqual([{state:'sent',order_ref:'SX-10'}]);
});
it("sends actual non-customer offer fields for v4 without exposing customer data",async()=>{
 await db.exec("DELETE FROM sharefast_push_deliveries;UPDATE sharefast_courier_devices SET notification_version=4");
 const send=vi.fn().mockResolvedValue(undefined),sendActionable=vi.fn().mockResolvedValue(undefined);
 await runDatabasePushCycle({send,sendActionable});expect(send).not.toHaveBeenCalled();expect(sendActionable).toHaveBeenCalledOnce();
 const payload=sendActionable.mock.calls[0]![1];expect(payload).toMatchObject({account:"courier",ref:"SX-10",merchant:"مطعم",pickup:"zone",destination:"zone",fee:"20"});
 expect(JSON.stringify(payload)).not.toMatch(/private|customer|phone|address/);
});
it("does not notify after logout even when an eligible order remains",async()=>{
 await db.exec("DELETE FROM wasl_sessions; DELETE FROM sharefast_push_deliveries");
 const send=vi.fn();await runDatabasePushCycle({send});expect(send).not.toHaveBeenCalled();
});
