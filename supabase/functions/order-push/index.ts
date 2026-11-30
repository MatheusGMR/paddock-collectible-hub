import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3.25.76";
import { admin } from "../_shared/push.ts";
import { dispatchOrderPush } from "../_shared/orderPush.ts";
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {status,headers:{...corsHeaders,"Content-Type":"application/json"}});
Deno.serve(async req => {
 if(req.method === "OPTIONS") return new Response("ok",{headers:corsHeaders});
 try {
  const db = admin();
  const token = req.headers.get("Authorization")?.replace("Bearer ", "");
  if(!token) return json({error:"Faça login."},401);
  const {data:auth,error:authError} = await db.auth.getUser(token);
  if(authError || !auth.user) return json({error:"Sessão inválida."},401);
  const parsed = z.object({sale_id:z.string().uuid()}).safeParse(await req.json());
  if(!parsed.success) return json({error:"Pedido inválido."},400);
  const {data:sale,error} = await db.from("sales").select("buyer_id,seller_id").eq("id",parsed.data.sale_id).single();
  if(error || !sale || ![sale.buyer_id,sale.seller_id].includes(auth.user.id)) return json({error:"Pedido não encontrado."},403);
  return json(await dispatchOrderPush(parsed.data.sale_id));
 }catch{return json({error:"Os avisos continuam na fila para nova tentativa."},500);}
});
