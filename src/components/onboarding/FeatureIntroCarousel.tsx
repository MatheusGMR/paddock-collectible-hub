import { useCallback, useEffect, useState } from "react";
import useEmblaCarousel from "embla-carousel-react";
import { useReducedMotion } from "framer-motion";
import { motion } from "framer-motion";
import { Camera, ScanSearch, Gem, TrendingUp, Music2, Warehouse, Users, Wallet, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { onboardingFeatures } from "@/data/onboardingFeatures";
import logo from "@/assets/paddock-logo.png";
import capture from "@/assets/landing/scan.jpg";
import identify from "@/assets/onboarding/identify.jpg";
import rarity from "@/assets/onboarding/rarity.jpg";
import pricing from "@/assets/onboarding/pricing.jpg";
import music from "@/assets/onboarding/music.jpg";
import garage from "@/assets/landing/collection.jpg";
import social from "@/assets/landing/social.jpg";
import wallet from "@/assets/onboarding/wallet.jpg";
import scanVideo from "@/assets/index-preview-video.mov";
import socialVideo from "@/assets/social-preview-video.mov";

const media: Record<string, { image: string; video: string | null }> = {
  capture: { image: capture, video: scanVideo }, identify: { image: identify, video: null }, rarity: { image: rarity, video: null },
  pricing: { image: pricing, video: null }, music: { image: music, video: null }, garage: { image: garage, video: null },
  social: { image: social, video: socialVideo }, market: { image: wallet, video: null },
};
const icons = { capture: Camera, identify: ScanSearch, rarity: Gem, pricing: TrendingUp, music: Music2, garage: Warehouse, social: Users, market: Wallet };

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
          const Icon = icons[feature.id];
          const active = slide === index;
          const enter = (delay: number) => reducedMotion ? {} : { initial: { opacity: 0, y: 12 }, animate: active ? { opacity: 1, y: 0 } : { opacity: 0, y: 12 }, transition: { duration: 0.45, delay, ease: [0.22, 1, 0.36, 1] as [number, number, number, number] } };
          return <section key={feature.id} aria-label={feature.title} aria-hidden={!active} className="h-full min-w-0 flex-[0_0_100%] overflow-y-auto">
            <div className="mx-auto flex min-h-full w-full max-w-lg flex-col justify-center gap-6 px-6 py-3">
              <div className="relative mx-auto aspect-[4/3] max-h-[38dvh] w-full overflow-hidden rounded-2xl border border-border/60 bg-muted">
                {visual.video && active && !reducedMotion ? <video key={feature.id} src={visual.video} poster={visual.image} autoPlay muted loop playsInline preload="metadata" className="absolute inset-0 h-full w-full object-cover" aria-label={feature.headline} /> : <img src={visual.image} alt={feature.headline} width={1024} height={768} loading={slide === 0 ? "eager" : "lazy"} className={`absolute inset-0 h-full w-full object-cover transition-transform duration-[6000ms] ease-out ${active && !reducedMotion ? "scale-105" : "scale-100"}`} />}
                <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-background/90 to-transparent" />
                <span className="absolute bottom-3 left-3 flex items-center gap-2 rounded-full border border-primary/30 bg-background/60 px-3 py-1.5 text-xs font-medium text-primary backdrop-blur-md"><Icon className="h-4 w-4" />{feature.title}</span>
                <span className="absolute bottom-3 right-3 text-xs tabular-nums text-muted-foreground">{String(slide + 1).padStart(2, "0")} / {String(onboardingFeatures.length).padStart(2, "0")}</span>
              </div>
              <div className="space-y-3">
                <motion.h1 {...enter(0.05)} className="text-[1.65rem] font-semibold leading-tight tracking-tight">{feature.headline}</motion.h1>
                <motion.p {...enter(0.12)} className="text-base leading-relaxed text-muted-foreground">{feature.description}</motion.p>
                <motion.ul {...enter(0.2)} className="flex flex-wrap gap-2 pt-1">
                  {feature.highlights.map(item => <li key={item} className="rounded-full border border-border bg-card px-3 py-1 text-xs font-medium text-foreground">{item}</li>)}
                </motion.ul>
              </div>
            </div>
          </section>;
        })}
      </div>
    </div>
    <footer className="mx-auto flex w-full max-w-lg shrink-0 flex-col gap-3 px-6 pb-4 pt-2">
      <div className="flex h-10 items-center justify-center gap-0" role="tablist" aria-label="Destaques do Paddock">{onboardingFeatures.map((feature, slide) => <Button key={feature.id} variant="ghost" size="icon" role="tab" aria-selected={index === slide} aria-label={feature.title} onClick={() => carousel?.scrollTo(slide)} className="h-10 w-7"><span className={`h-1.5 rounded-full transition-all duration-300 ${index === slide ? "w-5 bg-primary" : "w-1.5 bg-muted-foreground/40"}`} /></Button>)}</div>
      <div className="h-11">{index === onboardingFeatures.length - 1 ? <Button onClick={onComplete} className="h-11 w-full rounded-xl">{finalLabel}</Button> : <p className="flex h-11 items-center justify-center text-xs text-muted-foreground">Deslize para conhecer</p>}</div>
    </footer>
  </div>;
}