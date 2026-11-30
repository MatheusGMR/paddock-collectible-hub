import { supabase } from "@/integrations/supabase/client";
export interface PurchaseOrder {
  id: string; listing_id: string; sale_price: number; currency: string; shipping_status: string; tracking_code: string | null;
  buyer_received_at: string | null; garage_item_id: string | null; created_at: string;
  buyer_delivery?: unknown;
  stripe_session_id?: string | null;
  listings: { id: string; title: string; image_url: string; item_id: string | null; source_name: string;
    items: { real_car_brand: string; real_car_model: string; collectible_manufacturer: string | null; collectible_scale: string | null; price_index: number | null; rarity_tier: string | null; } | null;
  } | null;
}
export const canConfirmReceipt = (order: Pick<PurchaseOrder,"shipping_status"|"buyer_received_at">) =>
  !order.buyer_received_at && ["in_transit", "delivered"].includes(order.shipping_status);
export async function getPurchaseOrders(userId: string): Promise<PurchaseOrder[]> {
 const {data,error}=await supabase.from("sales").select("id,listing_id,sale_price,currency,shipping_status,tracking_code,buyer_received_at,garage_item_id,buyer_delivery,stripe_session_id,created_at,listings(id,title,image_url,item_id,source_name,items(real_car_brand,real_car_model,collectible_manufacturer,collectible_scale,price_index,rarity_tier))").eq("buyer_id",userId).in("status",["completed","paid","paid_out"]).order("created_at",{ascending:false});
 if(error) throw error;
 return collapsePurchaseOrders((data ?? []) as PurchaseOrder[]);
}
export function collapsePurchaseOrders<T extends Pick<PurchaseOrder,"id"|"listing_id"|"stripe_session_id"|"garage_item_id">>(orders: T[]): T[] {
 const unique = new Map<string,T>();
 for(const order of orders){
  const key = order.stripe_session_id ? `${order.stripe_session_id}:${order.listing_id}` : order.id;
  const existing = unique.get(key);
  if(!existing) unique.set(key,order);
  else if(!existing.garage_item_id && order.garage_item_id) unique.set(key,{...existing,garage_item_id:order.garage_item_id});
 }
 return [...unique.values()];
}
