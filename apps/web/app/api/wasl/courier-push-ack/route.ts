import {NextResponse} from "next/server";
import {authorizeWasl} from "@/lib/wasl-access";
import {readJsonRecord} from "@/lib/wasl-validation";
import {acknowledgeActionable} from "@/lib/courier-actionable-ack";
export const dynamic="force-dynamic";
/** Receipt contains only a random 128-bit token. It cannot read or claim orders. */
export async function POST(request:Request){
 const user=await authorizeWasl(request,"courier-device");
 if(user instanceof Response)return user;
 if(user.role!=="courier")return new Response(null,{status:403});
 if(new URL(request.url).search)return new Response(null,{status:400});
 let ack:unknown;try{const data=await readJsonRecord(request);if(Object.keys(data).join(",")!=="ack")throw Error();ack=data.ack;
  if(typeof ack!=="string"||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(ack))throw Error();
 }catch{return new Response(null,{status:400})}
 try{await acknowledgeActionable(ack as string,user.id);return new Response(null,{status:204,headers:{"Cache-Control":"no-store"}})}
 catch{return NextResponse.json({ok:false},{status:503,headers:{"Cache-Control":"no-store"}})}
}
