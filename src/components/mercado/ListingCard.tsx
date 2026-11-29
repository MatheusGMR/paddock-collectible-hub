import { ExternalLink } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { SourceBadge } from "./SourceBadge";
import { formatPrice, getSourceByCode } from "@/data/marketplaceSources";
import { cn } from "@/lib/utils";
import { useListingPhoto } from "@/hooks/useListingPhoto";
import { LazyThumb } from "@/components/ui/lazy-thumb";
import { Skeleton } from "@/components/ui/skeleton";

export interface Listing {
  id: string;
  title: string;
  description?: string;
  price: number;
  currency: string;
  image_url: string;
  source: string;
  source_name: string;
  source_country: string;
  external_url?: string;
  user_id?: string;
  created_at?: string;
}

interface ListingCardProps {
  listing: Listing;
  onClick?: () => void;
}

export const ListingCard = ({ listing, onClick }: ListingCardProps) => {
  const navigate = useNavigate();
  const isExternal = !!listing.external_url;
  const isInternal = listing.source === "paddock";
  const sourceData = getSourceByCode(listing.source);
  const photo = useListingPhoto(listing.image_url);

  const handleClick = () => {
    if (isInternal) {
      // Navigate to listing details for internal Paddock listings
      navigate(`/listing/${listing.id}`);
    } else if (isExternal && listing.external_url) {
      // Open external URL for marketplace listings
      window.open(listing.external_url, "_blank", "noopener,noreferrer");
    } else if (onClick) {
      onClick();
    }
  };

  if (photo.status === "unavailable" || !photo.url) return null;
  if (photo.status === "loading") return <Skeleton className="aspect-square rounded-xl" />;

  return (
    <button
      onClick={handleClick}
      className={cn(
        "group relative w-full overflow-hidden rounded-xl bg-card border border-border",
        "transition-all duration-200 hover:shadow-lg hover:border-primary/30",
        "active:scale-[0.98]"
      )}
    >
      {/* Image */}
      <div className="relative aspect-square overflow-hidden bg-muted">
        <LazyThumb
          src={photo.url}
          alt={listing.title}
          width={400}
          resize="contain"
          onError={photo.onError}
          className="h-full w-full object-contain"
        />

        {/* Country Badge */}
        <div className="absolute top-2 right-2">
          <SourceBadge source={listing.source} size="sm" />
        </div>

        {/* External Link Indicator - only show for external listings */}
        {isExternal && !isInternal && (
          <div className="absolute top-2 left-2 rounded-full bg-background/80 backdrop-blur-sm p-1.5">
            <ExternalLink className="h-3 w-3 text-foreground-secondary" />
          </div>
        )}

        {/* Price Overlay */}
        <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/70 to-transparent p-3 pt-8">
          <p className="text-lg font-bold text-white">
            {formatPrice(listing.price, listing.currency)}
          </p>
        </div>
      </div>

      {/* Content */}
      <div className="p-3 text-left">
        <h3 className="font-medium text-foreground line-clamp-2 text-sm leading-tight">
          {listing.title}
        </h3>
        <p className="mt-1 text-xs text-foreground-secondary flex items-center gap-1">
          {sourceData?.flag} {listing.source_name}
        </p>
      </div>
    </button>
  );
};
