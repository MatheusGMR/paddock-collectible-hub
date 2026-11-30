import { describe,expect,it,vi } from "vitest";
import { deliverOrderEvents,orderPushRetryMinutes,type OrderPushEvent } from "../../supabase/functions/_shared/orderPushWorkflow";
import { newPushDelivery, canResumePushDelivery } from "../../supabase/functions/_shared/pushDeliveryRules";
const event:OrderPushEvent={id:"event-1",user_id:"buyer",title:"Compra confirmada",body:"Ford Escort",url:"/purchases?sale=sale-1",attempts:1};
describe("envio obrigatório de status",()=>{
 it("usa referência estável e novas tentativas sem controles promocionais",async()=>{
  const send=vi.fn().mockResolvedValue({sent:1,failed:0});const finish=vi.fn();
  await deliverOrderEvents([event],{send,finish});
  expect(send).toHaveBeenCalledWith(event,{triggerKey:"order_status",refKey:"event-1",inApp:false,retryFailed:true});
  expect(finish).toHaveBeenCalledWith(event,true,5);
 });
 it("envia eventos distintos para comprador e lojista",async()=>{
  const send=vi.fn().mockResolvedValue({sent:1,failed:0});
  expect(await deliverOrderEvents([event,{...event,id:"event-2",user_id:"seller"}],{send,finish:vi.fn()})).toEqual({sent:2,pending:0});
  expect(send.mock.calls.map(call=>call[0].user_id)).toEqual(["buyer","seller"]);
 });
 it("mantém aviso sem dispositivo autorizado pendente",async()=>{
  const finish=vi.fn();expect(await deliverOrderEvents([event],{send:async()=>({sent:0,failed:0}),finish})).toEqual({sent:0,pending:1});
  expect(finish).toHaveBeenCalledWith(event,false,5);
 });
 it("recupera falha temporária sem perder o evento",async()=>{
  const finish=vi.fn();expect(await deliverOrderEvents([{...event,attempts:3}],{send:async()=>{throw new Error("provider unavailable");},finish})).toEqual({sent:0,pending:1});
  expect(finish).toHaveBeenCalledWith({...event,attempts:3},false,20);
 });
 it("não reenvia push já aceito quando a conclusão da fila é retomada",async()=>{
  expect(await deliverOrderEvents([event],{send:async()=>({sent:0,failed:0,alreadySent:1}),finish:vi.fn()})).toEqual({sent:1,pending:0});
 });
 it("limita intervalo entre novas tentativas a uma hora",()=>expect(orderPushRetryMinutes(100)).toBe(60));
});

describe("tentativa de entrega real",()=>{
 it("não registra sucesso antes da resposta do provedor",()=>expect(newPushDelivery("buyer",{triggerKey:"order_status",refKey:"event-1"})).toMatchObject({user_id:"buyer",status:"pending",trigger_key:"order_status",ref_key:"event-1"}));
 it.each(["pending","failed"])("retoma tentativa %s sem perder referência",status=>expect(canResumePushDelivery(status)).toBe(true));
 it("não retoma um aviso já enviado",()=>expect(canResumePushDelivery("sent")).toBe(false));
});
