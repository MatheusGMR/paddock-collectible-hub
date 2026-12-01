import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { beforeAll,afterAll,beforeEach,describe,it,expect } from "vitest";
const buyer="11111111-1111-4111-8111-111111111111", seller="22222222-2222-4222-8222-222222222222", other="33333333-3333-4333-8333-333333333333", listing="44444444-4444-4444-8444-444444444444", item="55555555-5555-4555-8555-555555555555";
const delivery={name:"Ana Maria Silva",document_number:"52998224725",phone:"11999998888",address_zip:"01310100",address_street:"Avenida Paulista",address_number:"1000",address_complement:"Apto 12",address_neighborhood:"Bela Vista",city:"São Paulo",address_state:"SP"};
const records=[{listing_id:listing,sale_price:100,platform_fee_total:6.98,seller_net:93.02}];
let db:PGlite;
beforeAll(async()=>{
 db=new PGlite();
 await db.exec(`CREATE ROLE anon;CREATE ROLE authenticated;CREATE ROLE service_role BYPASSRLS;CREATE SCHEMA auth;
 CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
 GRANT USAGE ON SCHEMA public,auth TO anon,authenticated,service_role;
 CREATE TABLE public.items(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),real_car_brand text NOT NULL,real_car_model text NOT NULL);
 CREATE TABLE public.listings(id uuid PRIMARY KEY,user_id uuid,item_id uuid,title text,image_url text,status text);
 CREATE TABLE public.user_collection(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid,item_id uuid,image_url text,original_image_url text,acquired_at timestamptz,UNIQUE(user_id,item_id));
 CREATE TABLE public.sales(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),listing_id uuid,seller_id text,buyer_id text,sale_price numeric,currency text,platform_fee_fixed numeric,platform_fee_percent numeric,platform_fee_total numeric,seller_net numeric,stripe_session_id text,status text,shipping_status text,created_at timestamptz DEFAULT now());
 CREATE TABLE public.notifications(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid,actor_id uuid,type text,message text,listing_id uuid);
 CREATE TABLE public.cart_items(user_id text,listing_id uuid);
 GRANT ALL ON ALL TABLES IN SCHEMA public TO anon,authenticated,service_role;
 ALTER TABLE sales ENABLE ROW LEVEL SECURITY;
 CREATE POLICY "Service role inserts sales" ON sales FOR INSERT WITH CHECK(true);
 CREATE POLICY participants ON sales FOR SELECT TO authenticated USING(buyer_id=auth.uid()::text OR seller_id=auth.uid()::text);
 CREATE POLICY seller_updates ON sales FOR UPDATE TO authenticated USING(seller_id=auth.uid()::text) WITH CHECK(seller_id=auth.uid()::text);
 `);
 await db.exec(readFileSync("drizzle/migrations/0009_purchase_delivery_and_tracking.sql","utf8"));
 await db.exec(readFileSync("drizzle/migrations/0010_complete_legacy_purchase_delivery.sql","utf8"));
 await db.exec(readFileSync("drizzle/migrations/0011_preserve_purchase_simulation_behavior.sql","utf8"));
 await db.exec("ALTER TABLE notifications ADD COLUMN IF NOT EXISTS sale_id uuid;CREATE TABLE order_push_events(sale_id uuid);");
 await db.exec(readFileSync("drizzle/migrations/0014_prevent_duplicate_marketplace_sales.sql","utf8").replace(/--> statement-breakpoint/g,""));
},30000);
afterAll(async()=>{await db?.close();});
beforeEach(async()=>{await db.exec(`RESET ROLE;TRUNCATE notifications,sales,user_collection,cart_items,listings,items CASCADE;INSERT INTO items VALUES('${item}','Ford','Escort');INSERT INTO listings VALUES('${listing}','${seller}','${item}','Ford Escort','foto-real.jpg','active');INSERT INTO cart_items VALUES('${buyer}','${listing}');`);});
async function finalize(){await db.query("SELECT finalize_marketplace_purchase($1,$2,$3,$4)",["cs_test_paid",buyer,JSON.stringify(records),JSON.stringify(delivery)]);}
async function signIn(id:string){await db.exec(`SET ROLE authenticated;SELECT set_config('request.jwt.claim.sub','${id}',false);`);}
describe("compra paga e entrega privada",()=>{
 it("confirma venda, preserva endereço e adiciona foto/dados à garagem",async()=>{await finalize();expect((await db.query("SELECT status,buyer_delivery->>'address_number' as number,garage_item_id IS NOT NULL as garage FROM sales")).rows).toEqual([{status:"completed",number:"1000",garage:true}]);expect((await db.query("SELECT image_url,item_id FROM user_collection")).rows).toEqual([{image_url:"foto-real.jpg",item_id:item}]);expect((await db.query("SELECT status FROM listings")).rows).toEqual([{status:"sold"}]);expect((await db.query("SELECT * FROM cart_items")).rows).toEqual([]);});
 it("não duplica venda ou garagem ao confirmar novamente",async()=>{await finalize();await finalize();expect((await db.query("SELECT count(*)::int as total FROM sales")).rows).toEqual([{total:1}]);expect((await db.query("SELECT count(*)::int as total FROM user_collection")).rows).toEqual([{total:1}]);});
 it("recusa um segundo pedido do mesmo item no mesmo pagamento",async()=>{await finalize();await expect(db.query("INSERT INTO sales(listing_id,buyer_id,stripe_session_id) VALUES($1,$2,$3)",[listing,buyer,"cs_test_paid"])).rejects.toThrow(/duplicate key/);});
 it("não permite ao navegador criar vendas nem confirmar pagamentos",async()=>{await signIn(buyer);await expect(db.query("INSERT INTO sales(buyer_id) VALUES($1)",[buyer])).rejects.toThrow(/permission denied/);await expect(finalize()).rejects.toThrow(/permission denied/);});
 it("avisa comprador quando preparação e trânsito evoluem",async()=>{await finalize();await db.exec("UPDATE sales SET shipping_status='preparing';UPDATE sales SET shipping_status='in_transit';");expect((await db.query("SELECT user_id,message FROM notifications ORDER BY message")).rows).toEqual([{user_id:buyer,message:"Em trânsito: Ford Escort"},{user_id:buyer,message:"Preparando envio: Ford Escort"}]);});
 it("só o comprador confirma o recebimento em trânsito",async()=>{await finalize();await db.exec("UPDATE sales SET shipping_status='in_transit'");const id=(await db.query<{id:string}>("SELECT id FROM sales")).rows[0]?.id;await signIn(other);await expect(db.query("SELECT confirm_purchase_received($1)",[id])).rejects.toThrow(/Só o comprador/);await signIn(buyer);await db.query("SELECT confirm_purchase_received($1)",[id]);expect((await db.query("SELECT shipping_status,buyer_received_at IS NOT NULL as received FROM sales")).rows).toEqual([{shipping_status:"delivered",received:true}]);await expect(db.query("SELECT confirm_purchase_received($1)",[id])).rejects.toThrow(/Só o comprador/);});
 it("não confirma recebimento antes de enviar",async()=>{await finalize();const id=(await db.query<{id:string}>("SELECT id FROM sales")).rows[0]?.id;await signIn(buyer);await expect(db.query("SELECT confirm_purchase_received($1)",[id])).rejects.toThrow(/Só o comprador/);});
 it("impede vendedor de substituir endereço confirmado",async()=>{await finalize();await signIn(seller);await expect(db.exec("UPDATE sales SET buyer_delivery='{}'")).rejects.toThrow(/protegidos/);});
 it("oculta pedido de outras pessoas",async()=>{await finalize();await signIn(other);expect((await db.query("SELECT buyer_delivery FROM sales")).rows).toEqual([]);});
 it("completa somente endereço antigo do comprador correto",async()=>{await finalize();await db.exec("UPDATE sales SET buyer_delivery=NULL");const id=(await db.query<{id:string}>("SELECT id FROM sales")).rows[0]?.id;await expect(db.query("SELECT complete_purchase_delivery($1,$2,$3)",[id,other,JSON.stringify(delivery)])).rejects.toThrow(/Pedido não encontrado/);await db.query("SELECT complete_purchase_delivery($1,$2,$3)",[id,buyer,JSON.stringify(delivery)]);await expect(db.query("SELECT complete_purchase_delivery($1,$2,$3)",[id,buyer,JSON.stringify(delivery)])).rejects.toThrow(/já confirmados/);});
});
