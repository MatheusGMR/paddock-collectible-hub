import { useCallback, useEffect, useState } from "react";
import useEmblaCarousel from "embla-carousel-react";
import { cn } from "@/lib/utils";

interface Props {
  photos: string[];
  title: string;
  startIndex?: number;
  fit?: "card" | "full";
  onOpen?: (index: number) => void;
  onPhotoError?: (url: string) => void;
}

/** Galeria em cards: a foto ativa fica em destaque e as vizinhas recuam. */
export function ListingPhotoGallery({ photos, title, startIndex = 0, fit = "card", onOpen, onPhotoError }: Props) {
  const multiple = photos.length > 1;
  const [ref, api] = useEmblaCarousel({ align: "center", startIndex, loop: false, containScroll: false });
  const [selected, setSelected] = useState(startIndex);

  const onSelect = useCallback(() => api && setSelected(api.selectedScrollSnap()), [api]);
  useEffect(() => {
    if (!api) return;
    onSelect();
    api.on("select", onSelect).on("reInit", onSelect);
    return () => { api.off("select", onSelect).off("reInit", onSelect); };
  }, [api, onSelect]);

  const full = fit === "full";
  return (
    <div className="w-full">
      <div ref={ref} className="overflow-hidden">
        <div className="flex touch-pan-y">
          {photos.map((src, i) => (
            <div
              key={src}
              className={cn("min-w-0 shrink-0 px-1.5", multiple && !full ? "basis-[86%]" : "basis-full")}
            >
              <button
                type="button"
                onClick={() => (i === selected ? onOpen?.(i) : api?.scrollTo(i))}
                aria-label={`Foto ${i + 1} de ${photos.length}: ${title}`}
                className={cn(
                  "listing-photo-card block w-full overflow-hidden bg-muted",
                  full ? "h-[80dvh] rounded-none bg-transparent" : "aspect-square rounded-2xl",
                  multiple && i !== selected && "listing-photo-card--rest",
                )}
              >
                <img
                  src={src}
                  alt={title}
                  className="h-full w-full object-contain"
                  onError={() => onPhotoError?.(src)}
                  loading={i === startIndex ? "eager" : "lazy"}
                  draggable={false}
                />
              </button>
            </div>
          ))}
        </div>
      </div>
      {multiple && (
        <div className="mt-3 flex justify-center gap-1.5" aria-hidden>
          {photos.map((src, i) => (
            <span
              key={src}
              className={cn("listing-photo-dot h-1.5 rounded-full bg-muted-foreground/40", i === selected ? "w-5 bg-primary" : "w-1.5")}
            />
          ))}
        </div>
      )}
    </div>
  );
}
