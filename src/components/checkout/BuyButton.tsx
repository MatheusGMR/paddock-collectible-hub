import { useState } from "react";
import { Loader2, Lock, ShoppingCart } from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { useLanguage } from "@/contexts/LanguageContext";
import { formatPrice } from "@/data/marketplaceSources";
import { trackListingEvent } from "@/lib/api/listingEvents";

import { DeliveryConfirmation } from "./DeliveryConfirmation";
import type { DeliveryData } from "@/lib/delivery";

interface BuyButtonProps {
  listingId: string;
  price: number;
  currency: string;
  disabled?: boolean;
  className?: string;
  compact?: boolean;
}

export const BuyButton = ({
  listingId,
  price,
  currency,
  disabled = false,
  className,
  compact = false,
}: BuyButtonProps) => {
  const [isLoading, setIsLoading] = useState(false);
  const [deliveryOpen, setDeliveryOpen] = useState(false);
  const { toast } = useToast();
  const { t } = useLanguage();

  const handleCheckout = async (delivery: DeliveryData) => {
    setIsLoading(true);
    trackListingEvent(listingId, "buy_click");

    try {
      const { data, error } = await supabase.functions.invoke<{ url: string }>(
        "create-payment",
        {
          body: { listing_id: listingId, delivery, delivery_confirmed: true },
        }
      );

      if (error) {
        throw new Error(error.message);
      }

      if (data?.url) {
        // Redirect to Stripe Checkout in the same tab
        window.location.href = data.url;
      } else {
        throw new Error("No checkout URL returned");
      }
    } catch (error) {
      console.error("Checkout error:", error);
      toast({
        variant: "destructive",
        title: t.errors.generic,
        description: t.errors.tryAgain,
      });
    } finally {
      setIsLoading(false);
    }
  };

  if (compact) {
    return (
      <>
      <DeliveryConfirmation open={deliveryOpen} onOpenChange={setDeliveryOpen} onConfirm={handleCheckout} busy={isLoading} />
      <Button
        onClick={(e) => { e.stopPropagation(); setDeliveryOpen(true); }}
        disabled={disabled || isLoading}
        size="sm"
        className="flex-1 text-xs h-8 gap-1"
      >
        {isLoading ? (
          <Loader2 className="h-3 w-3 animate-spin" />
        ) : (
          <>
            <ShoppingCart className="h-3 w-3" />
            {t.checkout?.buyNow || "Comprar"}
          </>
        )}
      </Button>
      </>
    );
  }

  return (
    <div className={className}>
      <DeliveryConfirmation open={deliveryOpen} onOpenChange={setDeliveryOpen} onConfirm={handleCheckout} busy={isLoading} />
      <Button
        onClick={() => setDeliveryOpen(true)}
        disabled={disabled || isLoading}
        size="lg"
        className="w-full gap-2 text-lg font-semibold"
      >
        {isLoading ? (
          <>
            <Loader2 className="h-5 w-5 animate-spin" />
            {t.checkout?.processing || "Processando..."}
          </>
        ) : (
          <>
            <ShoppingCart className="h-5 w-5" />
            {t.checkout?.buyNow || "Comprar Agora"} - {formatPrice(price, currency)}
          </>
        )}
      </Button>

      <div className="mt-2 flex items-center justify-center gap-1.5 text-xs text-muted-foreground">
        <Lock className="h-3 w-3" />
        <span>{t.checkout?.securePayment || "Pagamento Seguro"}</span>
      </div>
    </div>
  );
};
