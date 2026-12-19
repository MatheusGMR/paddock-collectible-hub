import { useEffect, useState } from "react";
import { useParams, useNavigate, useLocation } from "react-router-dom";
import { ArrowLeft, Shield, MapPin, Calendar, Star, TrendingUp, ChevronRight, Package, Users, Share2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { BuyButton } from "@/components/checkout/BuyButton";
import { AddToCartButton } from "@/components/mercado/AddToCartButton";
import { SourceBadge } from "@/components/mercado/SourceBadge";
import { IndexCard } from "@/components/index/IndexCard";
import { supabase } from "@/integrations/supabase/client";
import { useLanguage } from "@/contexts/LanguageContext";
import { useAuth } from "@/contexts/AuthContext";
import { formatPrice, getSourceByCode } from "@/data/marketplaceSources";
import { getFollowCounts, getCollectionCount } from "@/lib/database";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { cn } from "@/lib/utils";
import { trackListingEvent } from "@/lib/api/listingEvents";
import { shareViaWhatsApp, getListingShareUrl } from "@/lib/shareWhatsApp";
import { useListingPhoto } from "@/hooks/useListingPhoto";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { ListingPhotoGallery } from "@/components/mercado/ListingPhotoGallery";
import { getListingPhotoUrl } from "@/lib/listingPhoto";
import { ContentMenu } from "@/components/moderation/ContentMenu";

interface ListingData {
  id: string;
  title: string;
  description: string | null;
  price: number;
  currency: string;
  image_url: string;
  source: string;
  source_name: string;
  source_country: string;
  created_at: string;
  user_id: string | null;
  item_id: string | null;
  status: string;
}

interface ItemData {
  real_car_brand: string;
  real_car_model: string;
  real_car_year: string | null;
  collectible_scale: string | null;
  collectible_manufacturer: string | null;
  collectible_condition: string | null;
  collectible_color: string | null;
  collectible_series: string | null;
  collectible_origin: string | null;
  rarity_tier: string | null;
  price_index: number | null;
  estimated_value_min: number | null;
  estimated_value_max: number | null;
  historical_fact: string | null;
  index_breakdown: any | null;
}

const rarityColors: Record<string, string> = {
  legendary: "bg-amber-500/20 text-amber-400 border-amber-500/30",
  epic: "bg-purple-500/20 text-purple-400 border-purple-500/30",
  rare: "bg-blue-500/20 text-blue-400 border-blue-500/30",
  uncommon: "bg-green-500/20 text-green-400 border-green-500/30",
  common: "bg-muted text-muted-foreground border-border",
};

export default function ListingDetails() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const { t, language } = useLanguage();
  const { user } = useAuth();
  const [listing, setListing] = useState<ListingData | null>(null);
  const [item, setItem] = useState<ItemData | null>(null);
  const [sellerProfile, setSellerProfile] = useState<{ username: string; avatar_url: string | null; city: string | null } | null>(null);
  const [sellerStats, setSellerStats] = useState<{ collection: number; followers: number; averageIndex: number | null } | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [photoOpen, setPhotoOpen] = useState<number | null>(null);
  const [extraPhotos, setExtraPhotos] = useState<string[]>([]);
  const [brokenPhotos, setBrokenPhotos] = useState<string[]>([]);
  const photo = useListingPhoto(listing?.image_url);

  useEffect(() => {
    if (id) trackListingEvent(id, "view");
  }, [id]);

  useEffect(() => {
    const fetchListing = async () => {
      setIsLoading(true);
      setError(null);
      setItem(null);
      setExtraPhotos([]);
      setBrokenPhotos([]);
      setSellerProfile(null);
      setSellerStats(null);
      if (!id) {
        setError("ID não encontrado");
        setIsLoading(false);
        return;
      }

      try {
        const { data, error: fetchError } = await supabase
          .from("listings")
          .select("*")
          .eq("id", id)
          .single();

        if (fetchError) throw fetchError;
        setListing(data);
        // Show the listing/photo while secondary attributes and seller stats load.
        setIsLoading(false);

        // Fetch item data if linked
        if (data.item_id) {
          const { data: itemData } = await supabase
            .from("items")
            .select("*")
            .eq("id", data.item_id)
            .single();
          if (itemData) setItem(itemData);
          if (data.user_id) {
            const { data: shots } = await supabase
              .from("user_collection")
              .select("image_url, original_image_url")
              .eq("user_id", data.user_id)
              .eq("item_id", data.item_id)
              .limit(4);
            const urls = (shots || []).flatMap((r) => [r.image_url, r.original_image_url])
              .map(getListingPhotoUrl)
              .filter((u): u is string => !!u);
            setExtraPhotos(urls);
          }
        }

        // Fetch seller profile and stats
        if (data.user_id) {
          const [profileRes, collectionCount, followCounts, avgIndexRes] = await Promise.all([
            supabase.from("profiles").select("username, avatar_url, city").eq("user_id", data.user_id).single(),
            getCollectionCount(data.user_id),
            getFollowCounts(data.user_id),
            supabase.from("user_collection").select("item:items!inner(price_index)").eq("user_id", data.user_id).not("items.price_index", "is", null),
          ]);
          if (profileRes.data) setSellerProfile(profileRes.data);
          
          const avgItems = (avgIndexRes.data || []) as any[];
          const avgIndex = avgItems.length > 0
            ? Math.round(avgItems.reduce((sum: number, r: any) => sum + (r.item?.price_index || 0), 0) / avgItems.length)
            : null;
          
          setSellerStats({ collection: collectionCount, followers: followCounts.followers, averageIndex: avgIndex });
        }
      } catch (err) {
        console.error("Error fetching listing:", err);
        setError(t.errors.notFound);
      } finally {
        setIsLoading(false);
      }
    };

    fetchListing();
  }, [id, t.errors.notFound]);

  const sourceData = listing ? getSourceByCode(listing.source) : null;

  const photos = Array.from(new Set([photo.url, ...extraPhotos].filter(Boolean) as string[]))
    .filter((u) => !brokenPhotos.includes(u));

  if (isLoading || (listing && photo.status === "loading")) {
    return (
      <div className="min-h-screen bg-background">
        <div className="sticky top-0 z-10 border-b border-border bg-background/95 backdrop-blur pt-safe">
          <div className="flex items-center gap-3 px-4 py-3">
            <Button variant="ghost" size="icon" onClick={() => navigate(-1)}>
              <ArrowLeft className="h-5 w-5" />
            </Button>
            <Skeleton className="h-6 w-32" />
          </div>
        </div>
        <div className="p-4 space-y-4">
          <Skeleton className="aspect-square w-full rounded-xl" />
          <Skeleton className="h-8 w-3/4" />
          <Skeleton className="h-6 w-1/2" />
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-14 w-full" />
        </div>
      </div>
    );
  }

  if (error || !listing || photo.status === "unavailable" || !photo.url) {
    return (
      <div className="min-h-screen bg-background">
        <div className="sticky top-0 z-10 border-b border-border bg-background/95 backdrop-blur pt-safe">
          <div className="flex items-center gap-3 px-4 py-3">
            <Button variant="ghost" size="icon" onClick={() => navigate(-1)}>
              <ArrowLeft className="h-5 w-5" />
            </Button>
            <span className="font-medium">{listing ? "Foto indisponível" : t.errors.notFound}</span>
          </div>
        </div>
        <div className="flex flex-col items-center justify-center p-8 text-center">
          <p className="text-muted-foreground">{error || (listing ? "Este anúncio aguarda uma foto válida do colecionável." : t.errors.notFound)}</p>
          {listing && photo.url && <Button variant="outline" onClick={photo.retry} className="mt-4">Tentar carregar a foto novamente</Button>}
          <Button onClick={() => navigate("/mercado")} className="mt-4">
            {t.checkout?.backToMarket || "Voltar ao Mercado"}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background pb-32">
      {/* Header */}
      <div className="sticky top-0 z-10 border-b border-border bg-background/95 backdrop-blur pt-safe">
        <div className="flex items-center gap-3 px-4 py-3">
          <Button variant="ghost" size="icon" onClick={() => navigate(-1)}>
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <span className="font-medium text-foreground line-clamp-1 flex-1">
            {listing.title}
          </span>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => {
              const url = getListingShareUrl(listing.id);
              const rarityLabel = item?.rarity_tier ? ` \u2022 ${item.rarity_tier.charAt(0).toUpperCase() + item.rarity_tier.slice(1)}` : "";
              const sellerLabel = sellerProfile ? `\n\ud83c\udfea Vendido por *@${sellerProfile.username}*` : "";
              const lines = [
                `\ud83c\udfce\ufe0f *${listing.title}*${rarityLabel}`,
                `\ud83d\udcb0 *${formatPrice(listing.price, listing.currency)}*`,
                ``,
                item?.real_car_brand ? `\ud83d\ude97 ${item.real_car_brand} ${item.real_car_model}${item.real_car_year ? ` (${item.real_car_year})` : ""}` : null,
                item?.collectible_manufacturer ? `\ud83c\udfed ${item.collectible_manufacturer}${item.collectible_scale ? ` \u2022 Escala ${item.collectible_scale}` : ""}` : null,
                sellerLabel,
                ``,
                `Compre agora com seguran\u00e7a na Paddock:`,
                `\ud83d\udc49 ${url}`,
              ].filter(Boolean).join("\n");
              shareViaWhatsApp(lines);
            }}
            title="Compartilhar via WhatsApp"
          >
            <Share2 className="h-5 w-5" />
          </Button>
          {listing.user_id && (
            <ContentMenu
              contentType="listing"
              contentId={listing.id}
              ownerId={listing.user_id}
              ownerName={sellerProfile?.username}
              onReported={() => navigate("/mercado", { replace: true })}
              onBlocked={() => navigate("/mercado", { replace: true })}
              className="-mr-2"
            />
          )}
        </div>
      </div>

      <div className="mx-auto max-w-3xl p-4 space-y-6">
        {/* Image */}
        <div className="relative -mx-4">
          <ListingPhotoGallery
            photos={photos}
            title={listing.title}
            onOpen={(i) => setPhotoOpen(i)}
            onPhotoError={(u) => (u === photo.url ? photo.onError() : setBrokenPhotos((b) => [...b, u]))}
          />
          <div className="pointer-events-none absolute top-3 right-6">
            <SourceBadge source={listing.source} />
          </div>
          {item?.rarity_tier && (
            <Badge
              variant="outline"
              className={cn(
                "pointer-events-none absolute top-3 left-6",
                rarityColors[item.rarity_tier] || rarityColors.common
              )}
            >
              <Star className="h-3 w-3 mr-1" />
              {t.index?.tiers?.[item.rarity_tier as keyof typeof t.index.tiers] || item.rarity_tier}
            </Badge>
          )}
        </div>

        {/* Title and Price */}
        <div>
          <h1 className="text-2xl font-bold text-foreground">{listing.title}</h1>
          <p className="mt-2 text-3xl font-bold text-primary">
            {formatPrice(listing.price, listing.currency)}
          </p>

          {/* Market value comparison */}
          {item?.estimated_value_min != null && item?.estimated_value_max != null && (
            <div className="mt-2 flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-muted-foreground" />
              <span className="text-sm text-muted-foreground">
                Valor de mercado: {formatPrice(item.estimated_value_min, listing.currency)} – {formatPrice(item.estimated_value_max, listing.currency)}
              </span>
            </div>
          )}
        </div>

        {/* Rarity Index Card */}
        {item?.price_index != null && (
          <div className="rounded-xl border border-border bg-card p-4">
            <h2 className="text-base font-semibold text-foreground mb-3">
              {t.index?.priceIndex || "Índice de Preço"}
            </h2>
            <IndexCard
              rank={0}
              image={listing.image_url}
              brand={item.real_car_brand}
              model={item.real_car_model}
              manufacturer={item.collectible_manufacturer || ""}
              series={item.collectible_series || undefined}
              score={item.price_index}
              tier={item.rarity_tier || "common"}
            />
          </div>
        )}

        {/* Collectible Details */}
        {item && (
          <div className="rounded-xl border border-border bg-card p-4 space-y-3">
            <h2 className="text-base font-semibold text-foreground">
              Dados do Colecionável
            </h2>
            <div className="grid grid-cols-2 gap-3 text-sm">
              <DetailRow label="Marca" value={item.real_car_brand} />
              <DetailRow label="Modelo" value={item.real_car_model} />
              {item.real_car_year && <DetailRow label="Ano" value={item.real_car_year} />}
              {item.collectible_scale && <DetailRow label="Escala" value={item.collectible_scale} />}
              {item.collectible_manufacturer && <DetailRow label="Fabricante" value={item.collectible_manufacturer} />}
              {item.collectible_condition && <DetailRow label="Condição" value={item.collectible_condition} />}
              {item.collectible_color && <DetailRow label="Cor" value={item.collectible_color} />}
              {item.collectible_series && <DetailRow label="Série" value={item.collectible_series} />}
              {item.collectible_origin && <DetailRow label="Origem" value={item.collectible_origin} />}
            </div>
          </div>
        )}

        {/* Historical Fact */}
        {item?.historical_fact && (
          <div className="rounded-xl border border-border bg-card p-4">
            <h2 className="text-base font-semibold text-foreground mb-2">
              Fato Histórico
            </h2>
            <p className="text-sm text-muted-foreground leading-relaxed">
              {item.historical_fact}
            </p>
          </div>
        )}

        {!user && (
          <div className="rounded-xl border border-primary/30 bg-card p-4">
            <p className="text-xs font-medium uppercase tracking-wider text-primary">Paddock</p>
            <h2 className="mt-1 text-base font-semibold text-foreground">Sua garagem também merece um Paddock.</h2>
            <p className="mt-1 text-sm text-muted-foreground leading-relaxed">
              Fotografe suas miniaturas, descubra o índice de raridade de cada uma e acompanhe o valor da sua coleção. O cadastro é gratuito.
            </p>
            <Button
              variant="outline"
              className="mt-3 w-full"
              onClick={() => {
                sessionStorage.setItem("paddock_return_url", location.pathname);
                navigate("/auth");
              }}
            >
              Criar minha garagem grátis
            </Button>
          </div>
        )}

        {/* Source, Date, Seller */}
        <div className="flex flex-wrap gap-3">
          <Badge variant="secondary" className="gap-1.5">
            <MapPin className="h-3 w-3" />
            {sourceData?.flag} {listing.source_name}
          </Badge>
          <Badge variant="secondary" className="gap-1.5">
            <Calendar className="h-3 w-3" />
            {format(new Date(listing.created_at), "d MMM yyyy", {
              locale: language === "pt-BR" ? ptBR : undefined,
            })}
          </Badge>
        </div>

        {/* Seller info - clickable */}
        {sellerProfile && listing.user_id && (
          <div
            onClick={() => navigate(`/user/${listing.user_id}`)}
            className="flex items-center gap-3 rounded-xl border border-border bg-card p-4 cursor-pointer active:bg-muted/50 transition-colors"
          >
            <div className="h-12 w-12 rounded-full bg-muted overflow-hidden shrink-0">
              {sellerProfile.avatar_url ? (
                <img loading="lazy" decoding="async" src={sellerProfile.avatar_url} alt="" className="h-full w-full object-cover" />
              ) : (
                <div className="h-full w-full flex items-center justify-center text-sm font-bold text-muted-foreground">
                  {sellerProfile.username.charAt(0).toUpperCase()}
                </div>
              )}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-foreground">@{sellerProfile.username}</p>
              {sellerProfile.city && (
                <p className="text-xs text-muted-foreground flex items-center gap-1">
                  <MapPin className="h-3 w-3" />
                  {sellerProfile.city}
                </p>
              )}
              {sellerStats && (
                <div className="flex items-center gap-3 mt-1.5">
                  <span className="text-xs text-muted-foreground flex items-center gap-1">
                    <Package className="h-3 w-3" />
                    {sellerStats.collection}
                  </span>
                  <span className="text-xs text-muted-foreground flex items-center gap-1">
                    <Users className="h-3 w-3" />
                    {sellerStats.followers}
                  </span>
                  {sellerStats.averageIndex != null && (
                    <Badge variant="secondary" className="text-[10px] px-1.5 py-0">
                      <TrendingUp className="h-2.5 w-2.5 mr-0.5" />
                      {sellerStats.averageIndex}
                    </Badge>
                  )}
                </div>
              )}
            </div>
            <ChevronRight className="h-5 w-5 text-muted-foreground shrink-0" />
          </div>
        )}

        {/* Description */}
        {listing.description && (
          <div>
            <h2 className="text-lg font-semibold text-foreground mb-2">
              {language === "pt-BR" ? "Descrição" : "Description"}
            </h2>
            <p className="text-muted-foreground whitespace-pre-wrap">
              {listing.description}
            </p>
          </div>
        )}

        {/* Security Badge */}
        <div className="flex items-center gap-2 rounded-lg bg-muted/50 p-3">
          <Shield className="h-5 w-5 text-primary" />
          <div>
            <p className="text-sm font-medium text-foreground">
              {t.checkout?.securePayment || "Pagamento Seguro"}
            </p>
            <p className="text-xs text-muted-foreground">
              {language === "pt-BR"
                ? "Pix, Apple Pay, Google Pay e cartão"
                : "Pix, Apple Pay, Google Pay and card"}
            </p>
          </div>
        </div>
      </div>

      <Dialog open={photoOpen !== null} onOpenChange={(o) => !o && setPhotoOpen(null)}>
        <DialogContent className="h-[100dvh] w-screen max-w-none rounded-none border-0 bg-background p-4 flex items-center justify-center">
          <DialogTitle className="sr-only">{listing.title}</DialogTitle>
          <DialogDescription className="sr-only">Foto do colecionável anunciado</DialogDescription>
          {photoOpen !== null && (
            <ListingPhotoGallery photos={photos} title={`Foto ampliada de ${listing.title}`} startIndex={photoOpen} fit="full" />
          )}
        </DialogContent>
      </Dialog>

      {/* Fixed Bottom Buy Buttons */}
      {listing.status === "sold" ? (
        <div className="fixed bottom-0 left-0 right-0 mx-auto max-w-3xl border-t border-border bg-background/95 p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] backdrop-blur text-center">
          <Badge variant="secondary" className="bg-destructive/10 text-destructive border-destructive/30 text-base px-6 py-2">
            Vendido
          </Badge>
          <p className="text-xs text-muted-foreground mt-2">
            Este item já foi vendido e não está mais disponível.
          </p>
        </div>
      ) : !user ? (
        <div className="fixed bottom-0 left-0 right-0 mx-auto max-w-3xl border-t border-border bg-background/95 p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] backdrop-blur space-y-2">
          <Button
            className="w-full"
            size="lg"
            onClick={() => {
              sessionStorage.setItem("paddock_return_url", location.pathname);
              navigate("/auth");
            }}
          >
            {language === "pt-BR" ? "Entrar para comprar" : "Sign in to buy"}
          </Button>
          <p className="text-[11px] text-muted-foreground text-center leading-tight">
            {language === "pt-BR" ? "Crie uma conta gratuita para comprar este item." : "Create a free account to purchase this item."}
          </p>
        </div>
      ) : (
        <div className="fixed bottom-0 left-0 right-0 mx-auto max-w-3xl border-t border-border bg-background/95 p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] backdrop-blur space-y-2">
          <BuyButton
            listingId={listing.id}
            price={listing.price}
            currency={listing.currency}
          />
          <AddToCartButton
            listingId={listing.id}
            size="lg"
            variant="outline"
            className="w-full"
          />
          <p className="text-[11px] text-muted-foreground text-center leading-tight">
            Taxa por venda: R$ 1,99 + 4,99% sobre o valor do item.
          </p>
        </div>
      )}
    </div>
  );
}

const DetailRow = ({ label, value }: { label: string; value: string }) => (
  <div>
    <span className="text-muted-foreground text-xs">{label}</span>
    <p className="text-foreground font-medium">{value}</p>
  </div>
);
