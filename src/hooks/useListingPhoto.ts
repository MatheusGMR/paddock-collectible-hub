import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { getListingPhotoUrl, requireListingPhoto } from "@/lib/listingPhoto";

export function useListingPhoto(source: unknown) {
  const url = getListingPhotoUrl(source);
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const photo = useQuery({
    queryKey: ["listing-photo", url],
    queryFn: () => requireListingPhoto(url),
    enabled: !!url,
    retry: false,
    staleTime: 5 * 60 * 1000,
  });
  const status = !url || photo.isError || failedUrl === url ? "unavailable" : photo.isPending ? "loading" : "ready";
  return {
    url,
    status,
    onError: () => setFailedUrl(url),
    retry: () => { setFailedUrl(null); void photo.refetch(); },
  };
}