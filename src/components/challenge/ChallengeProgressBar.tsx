import { motion } from "framer-motion";
import { Car, Gift } from "lucide-react";
import { useCollectionChallenge } from "@/hooks/useCollectionChallenge";
import { useLanguage } from "@/contexts/LanguageContext";
import { isNativeApp } from "@/lib/platform";

export const ChallengeProgressBar = () => {
  const { isActive, current, target, progress, isLoading, isCompleted, isRewarded } = useCollectionChallenge();
  const { t } = useLanguage();

  // Don't show if not active, rewarded, or loading
  if (isLoading || isRewarded || !isActive) return null;

  const remaining = Math.max(target - current, 0);

  return (
    <motion.div
      initial={{ opacity: 0, y: -20 }}
      animate={{ opacity: 1, y: 0 }}
      className="mx-4 mb-4 bg-gradient-to-r from-primary/10 to-primary/5 border border-primary/20 rounded-xl p-3"
    >
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-full bg-primary/20 flex items-center justify-center">
            <Car className="w-4 h-4 text-primary" />
          </div>
          <div>
            <p className="text-xs font-medium text-foreground">
              {t.challenge?.title || "Desafio dos 50 Carrinhos"}
            </p>
            <p className="text-[10px] text-muted-foreground">
              {isCompleted 
                ? (t.challenge?.completed || "Desafio concluído! 🎉")
                : isNativeApp()
                  ? `${remaining} restantes para concluir o desafio`
                  : `${remaining} ${t.challenge?.remaining || "restantes para +30 dias grátis"}`}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1">
          <Gift className="w-4 h-4 text-primary" />
          <span className="text-sm font-bold text-primary">{current}/{target}</span>
        </div>
      </div>
      
      {/* Progress bar */}
      <div className="h-2 bg-muted rounded-full overflow-hidden">
        <motion.div
          initial={{ width: 0 }}
          animate={{ width: `${progress}%` }}
          transition={{ duration: 0.5, ease: "easeOut" }}
          className="h-full bg-gradient-to-r from-primary to-primary/80 rounded-full"
        />
      </div>
    </motion.div>
  );
};
