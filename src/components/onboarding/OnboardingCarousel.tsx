import { useState } from "react";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useGuidedTips } from "@/contexts/GuidedTipsContext";
import { FeatureIntroCarousel } from "./FeatureIntroCarousel";
import { PricingSlide } from "./PricingSlide";

interface OnboardingCarouselProps {
  onStartTrial: () => void;
  onSkip: () => void;
  isLoading?: boolean;
}

export const OnboardingCarousel = ({ onStartTrial, onSkip, isLoading }: OnboardingCarouselProps) => {
  const [showPricing, setShowPricing] = useState(false);
  const { skipAllTips } = useGuidedTips();
  const completeFeatures = () => { skipAllTips(); setShowPricing(true); };
  if (!showPricing) return <FeatureIntroCarousel onComplete={completeFeatures} onClose={completeFeatures} finalLabel="Continuar" />;
  return <div className="fixed inset-0 z-50 flex h-[100dvh] flex-col bg-background pt-safe pb-safe">
    <header className="shrink-0 px-4 py-2"><Button variant="socialIcon" size="icon" aria-label="Voltar à apresentação" onClick={() => setShowPricing(false)}><ArrowLeft /></Button></header>
    <div className="min-h-0 flex-1 overflow-y-auto"><PricingSlide onStartTrial={onStartTrial} onSkip={onSkip} isLoading={isLoading} /></div>
  </div>;
};