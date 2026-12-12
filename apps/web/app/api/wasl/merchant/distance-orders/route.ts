import { z } from "zod";
import { authorizeWasl } from "@/lib/wasl-access";
import { readJsonRecord, waslOrderSchema } from "@/lib/wasl-validation";
import { createMerchantDistanceOrder } from "@/lib/merchant-distance-orders";
import { waslOrderToClient } from "@/lib/wasl-store";
export const dynamic = "force-dynamic";
const response = (body: unknown, status=200) => Response.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
const schema=z.object({quoteId:z.uuid(),destinationZone:z.string().trim().min(2).max(100),destinationAddress:z.string().trim().min(4).max(500),
  fee:waslOrderSchema.shape.fee,customerPhone:waslOrderSchema.shape.customerPhone,customerName:waslOrderSchema.shape.customerName,
  note:waslOrderSchema.shape.note,total:waslOrderSchema.shape.total,readyMinutes:waslOrderSchema.shape.readyMinutes,pay:waslOrderSchema.shape.pay}).strict();
export async function POST(request:Request) {
  const actor=await authorizeWasl(request,"orders");
  if(actor instanceof Response)return actor;
  if(actor.role!=="merchant")return response({ok:false,error:"forbidden"},403);
  let body:unknown;try{body=await readJsonRecord(request);}catch{return response({ok:false,error:"invalid_fields"},400);}
  const parsed=schema.safeParse(body);if(!parsed.success)return response({ok:false,error:"invalid_fields"},400);
  try{const order=await createMerchantDistanceOrder(actor.ref,{...parsed.data,total:parsed.data.total??undefined,readyMinutes:parsed.data.readyMinutes??undefined});
    return response({ok:true,order:waslOrderToClient(order)},201);
  } catch(error){if(error instanceof Error&&error.message==="quote_unavailable")return response({ok:false,error:"quote_unavailable"},409);
    return response({ok:false,error:"order_unavailable"},503);
  }
}
