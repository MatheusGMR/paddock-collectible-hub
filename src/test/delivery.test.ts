import { describe, expect, it } from "vitest";
import { deliverySchema } from "@/lib/delivery";
import { canConfirmReceipt, collapsePurchaseOrders } from "@/lib/purchaseOrders";
const delivery = {name:"Ana Maria Silva",document_number:"52998224725",phone:"11999998888",address_zip:"01310100",address_street:"Avenida Paulista",address_number:"1000",address_complement:"Apto 12",address_neighborhood:"Bela Vista",city:"São Paulo",address_state:"SP"};
describe("confirmação de dados do comprador",()=>{
 it.each(["name","document_number","phone","address_zip","address_street","address_number","address_neighborhood","city","address_state"] as const)("bloqueia checkout sem %s",field=>{expect(deliverySchema.safeParse({...delivery,[field]:""}).success).toBe(false);});
 it("aceita endereço completo sem complemento",()=>{expect(deliverySchema.parse({...delivery,address_complement:""}).address_number).toBe("1000");});
 it("mantém bairro, número e complemento para etiqueta e declaração",()=>{expect(deliverySchema.parse(delivery)).toMatchObject({address_number:"1000",address_neighborhood:"Bela Vista",address_complement:"Apto 12",city:"São Paulo"});});
 it("bloqueia CEP incompleto",()=>{expect(deliverySchema.safeParse({...delivery,address_zip:"01310"}).success).toBe(false);});
 it("normaliza CEP e documento formatados",()=>{expect(deliverySchema.parse({...delivery,address_zip:"01310-100",document_number:"529.982.247-25"})).toMatchObject({address_zip:"01310100",document_number:"52998224725"});});
});
describe("recebimento do colecionável",()=>{
 it.each(["confirmed","preparing"])("não permite confirmar recebimento durante %s",shipping_status=>expect(canConfirmReceipt({shipping_status,buyer_received_at:null})).toBe(false));
 it.each(["in_transit","delivered"])("permite comprador confirmar durante %s",shipping_status=>expect(canConfirmReceipt({shipping_status,buyer_received_at:null})).toBe(true));
 it("impede repetir recebimento confirmado",()=>expect(canConfirmReceipt({shipping_status:"delivered",buyer_received_at:"2026-11-30T23:00:00Z"})).toBe(false));
});

describe("cards de compra",()=>{
 it("mantém um card por item e pagamento, preservando a garagem confirmada",()=>{
  const orders=[{id:"duplicado",listing_id:"escort",stripe_session_id:"cs_1",garage_item_id:null},{id:"confirmado",listing_id:"escort",stripe_session_id:"cs_1",garage_item_id:"garage_1"},{id:"outra-compra",listing_id:"escort",stripe_session_id:"cs_2",garage_item_id:"garage_2"}];
  expect(collapsePurchaseOrders(orders).map(order=>order.id)).toEqual(["duplicado","outra-compra"]);
  expect(collapsePurchaseOrders(orders)[0]?.garage_item_id).toBe("garage_1");
 });
});
