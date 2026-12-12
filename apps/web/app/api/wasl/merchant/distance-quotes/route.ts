import { z } from "zod";
import { authorizeWasl } from "@/lib/wasl-access";
import { readJsonRecord } from "@/lib/wasl-validation";
import { createMerchantDistanceQuote } from "@/lib/merchant-distance-orders";
export const dynamic = "force-dynamic";
const response = (body: unknown, status=200) => Response.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
const schema=z.object({latitude:z.number().finite().min(-90).max(90),longitude:z.number().finite().min(-180).max(180),
  destinationZone:z.string().trim().min(2).max(100),destinationAddress:z.string().trim().min(4).max(500)}).strict();
export async function POST(request:Request) {
  const actor=await authorizeWasl(request,"orders");
  if(actor instanceof Response)return actor;
  if(actor.role!=="merchant")return response({ok:false,error:"forbidden"},403);
  let body:unknown;try{body=await readJsonRecord(request);}catch{return response({ok:false,error:"invalid_fields"},400);}
  const parsed=schema.safeParse(body);if(!parsed.success)return response({ok:false,error:"invalid_fields"},400);
  const {latitude,longitude,destinationZone,destinationAddress}=parsed.data;
  try{return response({ok:true,quote:await createMerchantDistanceQuote(actor.ref,{latitude,longitude},destinationZone,destinationAddress)});}
  catch(error){const message=error instanceof Error?error.message:"";
    if(message==="pickup_location_required"||message==="pickup_location_changed")return response({ok:false,error:message},409);
    return response({ok:false,error:"quote_unavailable"},503);
  }
}
