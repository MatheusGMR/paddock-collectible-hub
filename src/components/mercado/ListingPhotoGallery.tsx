import { useCallback, useEffect, useState } from "react";
import useEmblaCarousel from "embla-carousel-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { ChevronLeft, ChevronRight } from "lucide-react";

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
              <Button variant="ghost"
                type="button"
                onClick={() => (i === selected ? onOpen?.(i) : api?.scrollTo(i))}
                aria-label={`Foto ${i + 1} de ${photos.length}: ${title}`}
                className={cn(
                  "listing-photo-card block h-auto w-full overflow-hidden bg-muted p-0 hover:bg-muted",
                  full ? "h-[80dvh] rounded-none bg-transparent hover:bg-transparent" : "aspect-[4/3] rounded-2xl",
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
              </Button>
            </div>
          ))}
        </div>
      </div>
      {multiple && (
        <div className="mt-2 flex items-center justify-center gap-2">
          <Button variant="ghost" size="icon" aria-label="Foto anterior" disabled={selected === 0} onClick={() => api?.scrollPrev()}><ChevronLeft className="h-4 w-4" /></Button>
          {photos.map((src, i) => (
            <Button variant="ghost" size="icon" aria-label={`Ver foto ${i + 1}`} aria-current={i === selected ? "true" : undefined} onClick={() => api?.scrollTo(i)}
              key={src}
              className="h-8 w-8"
            ><span className={cn("listing-photo-dot h-1.5 rounded-full bg-muted-foreground/40", i === selected ? "w-5 bg-primary" : "w-1.5")} /></Button>
          ))}
          <Button variant="ghost" size="icon" aria-label="Próxima foto" disabled={selected === photos.length - 1} onClick={() => api?.scrollNext()}><ChevronRight className="h-4 w-4" /></Button>
        </div>
      )}
    </div>
  );
}
