import { PGlite } from "@electric-sql/pglite";
import { PgDialect } from "drizzle-orm/pg-core";
import type { SQL } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
const f=vi.hoisted(()=>({execute:vi.fn(),transaction:vi.fn(),failUse:false}));
vi.mock("@el7bboB/db",()=>({db:f}));
import { ensureTables } from "../lib/wasl-store";
import { saveMerchantPickup } from "../lib/merchant-pickup-location";
import { ensureMerchantDistanceQuotes, createMerchantDistanceQuote, createMerchantDistanceOrder } from "../lib/merchant-distance-orders";
const db=new PGlite(),dialect=new PgDialect();
const point={latitude:31.0539,longitude:31.37787};
const zone="المشاية",address="شارع المشاية، مبنى ٢";
const input=(quoteId:string, fee=7)=>({quoteId,destinationZone:zone,destinationAddress:address,fee});
beforeAll(async()=>{
  f.execute.mockImplementation(async(q:SQL)=>{const v=dialect.sqlToQuery(q);return(await db.query(v.sql,v.params)).rows;});
  f.transaction.mockImplementation((cb:(tx:{execute:(q:SQL)=>Promise<unknown>})=>Promise<unknown>)=>db.transaction(tx=>cb({execute:async(q)=>{const v=dialect.sqlToQuery(q);if(f.failUse&&v.sql.includes("UPDATE sharefast_merchant_distance_quotes SET used_order_ref")){f.failUse=false;throw Error("injected_failure");}return(await tx.query(v.sql,v.params)).rows;}})));
  await ensureTables();
  await db.exec(`INSERT INTO wasl_entities(ref,type,name,phone,governorate,zone,address) VALUES
    ('m1','merchant','مطعم أول','01000000001','الدقهلية','المنصورة','عنوان أول'),
    ('m2','merchant','مطعم آخر','01000000002','الدقهلية','المنصورة','عنوان آخر')`);
  await saveMerchantPickup('m1',{latitude:31.03637,longitude:31.38069});
  await saveMerchantPickup('m2',{latitude:31.03,longitude:31.38});
  await ensureMerchantDistanceQuotes();
});
beforeEach(async()=>{f.failUse=false;await db.exec('DELETE FROM sharefast_merchant_distance_quotes; DELETE FROM wasl_orders');});
afterAll(()=>db.close());
it('binds a suggested price to the restaurant and destination, and saves its chosen offer unchanged',async()=>{
  const quote=await createMerchantDistanceQuote('m1',point,zone,address);
  expect(quote.suggestedFeeEGP).toBe(25);expect(quote.estimatedRoadKm).toBeGreaterThan(0);
  await expect(createMerchantDistanceOrder('m2',input(quote.quoteId))).rejects.toThrow('quote_unavailable');
  await expect(createMerchantDistanceOrder('m1',{...input(quote.quoteId),destinationAddress:'عنوان مختلف'})).rejects.toThrow('quote_unavailable');
  const order=await createMerchantDistanceOrder('m1',input(quote.quoteId));
  expect(order).toMatchObject({merchant_ref:'m1',from_addr:'عنوان أول',to_addr:address,fee:7,source:'merchant-coordinate',fee_min:null,fee_max:null});
  expect(order.km).toBeCloseTo(quote.estimatedRoadKm);
  await expect(createMerchantDistanceOrder('m1',input(quote.quoteId))).rejects.toThrow('quote_unavailable');
  expect((await db.query('SELECT * FROM wasl_orders')).rows).toHaveLength(1);
});
it('invalidates the quote if pickup point or address changes',async()=>{
  const quote=await createMerchantDistanceQuote('m1',point,zone,address);
  await saveMerchantPickup('m1',{latitude:31.04,longitude:31.39});
  await expect(createMerchantDistanceOrder('m1',input(quote.quoteId))).rejects.toThrow('quote_unavailable');
  const next=await createMerchantDistanceQuote('m1',point,zone,address);
  await db.exec("UPDATE wasl_entities SET address='عنوان جديد' WHERE ref='m1'");
  await expect(createMerchantDistanceOrder('m1',input(next.quoteId))).rejects.toThrow('quote_unavailable');
  await db.exec("UPDATE wasl_entities SET address='عنوان أول' WHERE ref='m1'");
});
it('rejects expired and invalid quotes without creating orders',async()=>{
  const quote=await createMerchantDistanceQuote('m1',point,zone,address);
  await db.exec("UPDATE sharefast_merchant_distance_quotes SET expires_at=now()-interval '1 minute'");
  await expect(createMerchantDistanceOrder('m1',input(quote.quoteId))).rejects.toThrow('quote_unavailable');
  await expect(createMerchantDistanceQuote('m1',{latitude:90.1,longitude:31},zone,address)).rejects.toThrow('invalid_delivery_point');
  expect((await db.query('SELECT * FROM wasl_orders')).rows).toHaveLength(0);
});

it('prevents two simultaneous orders from using one quote',async()=>{
  const quote=await createMerchantDistanceQuote('m1',point,zone,address);
  const attempts=await Promise.allSettled([createMerchantDistanceOrder('m1',input(quote.quoteId)),createMerchantDistanceOrder('m1',input(quote.quoteId))]);
  expect(attempts.filter(x=>x.status==='fulfilled')).toHaveLength(1);
  expect((await db.query('SELECT * FROM wasl_orders')).rows).toHaveLength(1);
});
it('rolls back order creation if consuming the quote fails',async()=>{
  const quote=await createMerchantDistanceQuote('m1',point,zone,address);
  f.failUse=true;
  await expect(createMerchantDistanceOrder('m1',input(quote.quoteId))).rejects.toThrow('injected_failure');
  expect((await db.query('SELECT * FROM wasl_orders')).rows).toHaveLength(0);
  expect((await createMerchantDistanceOrder('m1',input(quote.quoteId))).fee).toBe(7);
});

it('cleans up old expired address snapshots',async()=>{
  const old=await createMerchantDistanceQuote('m1',point,zone,address);
  await db.exec("UPDATE sharefast_merchant_distance_quotes SET expires_at=now()-interval '2 days'");
  await createMerchantDistanceQuote('m1',point,zone,address);
  expect((await db.query('SELECT id FROM sharefast_merchant_distance_quotes WHERE id=$1',[old.quoteId])).rows).toHaveLength(0);
});
