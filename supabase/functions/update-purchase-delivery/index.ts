import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import { deliverySchema } from "../_shared/delivery.ts";
const corsHeaders = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version" };
serve(async req => {
 if(req.method === "OPTIONS") return new Response(null,{headers:corsHeaders});
 const respond=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...corsHeaders,"Content-Type":"application/json"}});
 try {
  const db=createClient(Deno.env.get("SUPABASE_URL") ?? "",Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "");
  const token=req.headers.get("Authorization")?.replace("Bearer ","");
  if(!token)return respond({error:"Faça login."},401);
  const {data:auth,error:authError}=await db.auth.getUser(token);
  if(authError || !auth.user)return respond({error:"Sessão inválida."},401);
  const {sale_id,delivery}=await req.json(); const parsed=deliverySchema.safeParse(delivery);
  if(typeof sale_id!=="string" || !parsed.success)return respond({error:"Preencha os dados completos de entrega."},422);
  const {error}=await db.rpc("complete_purchase_delivery",{p_sale:sale_id,p_buyer:auth.user.id,p_delivery:parsed.data});
  if(error)return respond({error:"Pedido não encontrado ou endereço já confirmado."},403);
  return respond({confirmed:true});
 }catch{return respond({error:"Não foi possível confirmar os dados de entrega."},500);}
});
