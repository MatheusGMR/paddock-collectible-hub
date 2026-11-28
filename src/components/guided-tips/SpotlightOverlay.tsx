import { useLocation } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { useGuidedTips } from "@/contexts/GuidedTipsContext";
import { FeatureIntroCarousel } from "@/components/onboarding/FeatureIntroCarousel";

export const SpotlightOverlay = () => {
  const { pathname } = useLocation();
  const { user } = useAuth();
  const { isTipsActive, isOnboardingComplete, skipAllTips } = useGuidedTips();
  if (!user || pathname !== "/" || !isTipsActive || !isOnboardingComplete) return null;
  return <FeatureIntroCarousel onClose={skipAllTips} onComplete={skipAllTips} />;
};