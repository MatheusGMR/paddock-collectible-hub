import { useCallback, useEffect, useState } from "react";
import useEmblaCarousel from "embla-carousel-react";
import { useReducedMotion } from "framer-motion";
import { ScanLine, ShoppingBag, Send, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { onboardingFeatures } from "@/data/onboardingFeatures";
import logo from "@/assets/paddock-logo.png";
import scan from "@/assets/landing/scan.jpg";
import collection from "@/assets/paddock-collection-banner-2.jpeg";
import social from "@/assets/landing/social.jpg";
import scanVideo from "@/assets/index-preview-video.mov";
import socialVideo from "@/assets/social-preview-video.mov";

const media = { scan: { image: scan, video: scanVideo }, collection: { image: collection, video: null }, social: { image: social, video: socialVideo } };
const icons = [ScanLine, ShoppingBag, Send];

export function FeatureIntroCarousel({ onComplete, onClose, finalLabel = "Começar" }: { onComplete: () => void; onClose: () => void; finalLabel?: string }) {
  const reducedMotion = useReducedMotion();
  const [index, setIndex] = useState(0);
  const [carouselRef, carousel] = useEmblaCarousel({ loop: false, duration: reducedMotion ? 0 : 25 });
  const sync = useCallback(() => { if (carousel) setIndex(carousel.selectedScrollSnap()); }, [carousel]);
  useEffect(() => {
    if (!carousel) return;
    sync(); carousel.on("select", sync);
    return () => { carousel.off("select", sync); };
  }, [carousel, sync]);
  useEffect(() => {
    const close = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [onClose]);
  return <div role="dialog" aria-modal="true" aria-label="Bem-vindo ao Paddock" className="fixed inset-0 z-[100] flex h-[100dvh] flex-col bg-background text-foreground pt-safe pb-safe">
    <header className="mx-auto flex w-full max-w-lg shrink-0 items-center justify-between px-6 py-3">
      <img src={logo} alt="Paddock" className="h-10 w-10 object-contain" />
      <Button variant="socialIcon" size="icon" onClick={onClose} aria-label="Fechar apresentação" autoFocus><X /></Button>
    </header>
    <div ref={carouselRef} className="min-h-0 flex-1 overflow-hidden" onKeyDown={event => {
      if (event.key === "ArrowRight") carousel?.scrollNext();
      if (event.key === "ArrowLeft") carousel?.scrollPrev();
    }}>
      <div className="flex h-full touch-pan-y">
        {onboardingFeatures.map((feature, slide) => {
          const visual = media[feature.media];
          const Icon = icons[slide];
          return <section key={feature.id} aria-label={feature.title} aria-hidden={slide !== index} className="h-full min-w-0 flex-[0_0_100%] overflow-y-auto">
            <div className="mx-auto flex min-h-full w-full max-w-lg flex-col justify-center gap-5 px-6 py-3">
              <div className="relative mx-auto aspect-[4/3] max-h-[34dvh] w-full overflow-hidden rounded-2xl bg-muted">
                {visual.video && slide === index && !reducedMotion ? <video key={feature.id} src={visual.video} poster={visual.image} autoPlay muted loop playsInline preload="metadata" className="absolute inset-0 h-full w-full object-contain" aria-label={feature.title === "Colecionar" ? "Identificação e avaliação de uma miniatura no Paddock" : "Colecionadores compartilhando suas miniaturas"} /> : <img src={visual.image} alt={feature.title === "Comprar" ? "Miniaturas para uma coleção de carros" : feature.title === "Colecionar" ? "Identificação de uma miniatura no Paddock" : "Comunidade de colecionadores de miniaturas"} className="absolute inset-0 h-full w-full object-cover" />}
              </div>
              <div className="space-y-3">
                <p className="flex items-center gap-2 text-sm font-medium text-primary"><Icon className="h-5 w-5" />{feature.title}</p>
                <h1 className="text-2xl font-semibold leading-tight">{feature.headline}</h1>
                <p className="text-base leading-relaxed text-muted-foreground">{feature.description}</p>
                {feature.note && <p className="text-xs leading-relaxed text-muted-foreground">{feature.note}</p>}
              </div>
            </div>
          </section>;
        })}
      </div>
    </div>
    <footer className="mx-auto flex w-full max-w-lg shrink-0 flex-col gap-3 px-6 pb-4 pt-2">
      <div className="flex h-10 items-center justify-center gap-1" role="tablist" aria-label="Destaques do Paddock">{onboardingFeatures.map((feature, slide) => <Button key={feature.id} variant="ghost" size="icon" role="tab" aria-selected={index === slide} aria-label={feature.title} onClick={() => carousel?.scrollTo(slide)} className="h-10 w-10"><span className={`h-1.5 rounded-full ${index === slide ? "w-6 bg-primary" : "w-1.5 bg-muted-foreground/40"}`} /></Button>)}</div>
      <div className="h-11">{index === onboardingFeatures.length - 1 && <Button onClick={onComplete} className="h-11 w-full rounded-xl">{finalLabel}</Button>}</div>
    </footer>
  </div>;
}