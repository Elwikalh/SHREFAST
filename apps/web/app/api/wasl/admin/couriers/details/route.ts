import {NextResponse} from "next/server";
import {authorizeWasl} from "@/lib/wasl-access";
import {getWaslCourierAccount, waslCourierAccountToClient} from "@/lib/wasl-store";
export const dynamic="force-dynamic";
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"no-store"}});
export async function GET(request:Request){
 const actor=await authorizeWasl(request,"admin/control"); if(actor instanceof Response)return actor;
 const ref=new URL(request.url).searchParams.get("ref")?.trim() || "";
 if(!ref || ref.length>100)return reply({ok:false,error:"invalid_fields"},400);
 try { const account=await getWaslCourierAccount(ref); if(!account)return reply({ok:false,error:"not_found"},404);
  return reply({ok:true,account:{...waslCourierAccountToClient(account),address:(account as typeof account & {address?:string}).address || "",nationalId:account.national_id || ""}});
 } catch {return reply({ok:false,error:"db_unavailable"},503)}
}
