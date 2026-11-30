import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
const corsHeaders = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version" };
serve(async req => {
 if(req.method === "OPTIONS") return new Response(null,{headers:corsHeaders});
 const respond = (body:unknown,status=200) => new Response(JSON.stringify(body),{status,headers:{...corsHeaders,"Content-Type":"application/json"}});
 try {
  const token=req.headers.get("Authorization")?.replace("Bearer ","");
  if(!token) return respond({error:"Faça login."},401);
  const db=createClient(Deno.env.get("SUPABASE_URL") ?? "",Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "");
  const {data:auth,error:authError}=await db.auth.getUser(token);
  if(authError || !auth.user) return respond({error:"Sessão inválida."},401);
  const {session_id}=await req.json();
  if(typeof session_id !== "string") return respond({error:"Pedido inválido."},400);
  const {data,error}=await db.from("sales").select("id,listing_id,sale_price,currency,shipping_status,tracking_code,buyer_received_at,garage_item_id,created_at,listings(id,title,image_url,item_id,source_name,items(*))").eq("buyer_id",auth.user.id).eq("stripe_session_id",session_id).in("status",["completed","paid","paid_out"]).order("created_at",{ascending:false});
  if(error) throw error;
  const unique = new Map<string, NonNullable<typeof data>[number]>();
  for(const order of data ?? []) {
    const existing = unique.get(order.listing_id);
    if(!existing) unique.set(order.listing_id,order);
    else if(!existing.garage_item_id && order.garage_item_id) unique.set(order.listing_id,{...existing,garage_item_id:order.garage_item_id});
  }
  return respond({orders:[...unique.values()]});
 } catch { return respond({error:"Não foi possível carregar os itens da compra."},500); }
});
