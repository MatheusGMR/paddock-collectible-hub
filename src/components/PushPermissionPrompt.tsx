import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { Bell } from "lucide-react";
import { Capacitor } from "@capacitor/core";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { useGuidedTips } from "@/contexts/GuidedTipsContext";
import { getPushPermission, isPushSupported, isSubscribedToPush, subscribeToPush } from "@/lib/pushNotifications";

const KEY = "paddock_push_prompted";

/** First access: one tap enables every notification type (likes, messages, sales, launches, news). */
export const PushPermissionPrompt = () => {
  const { user } = useAuth();
  const { isTipsActive, isOnboardingComplete } = useGuidedTips();
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();

  useEffect(() => {
    if (!user?.id || localStorage.getItem(KEY) || !isPushSupported()) return;
    let cancel = false;
    (async () => {
      const withTimeout = <T,>(p: Promise<T>, fb: T) => Promise.race([p, new Promise<T>((r) => setTimeout(() => r(fb), 4000))]);
      if (await withTimeout(isSubscribedToPush(), false)) return localStorage.setItem(KEY, "1");
      const perm = getPushPermission();
      if (perm === "denied") return localStorage.setItem(KEY, "1");
      if (perm === "granted") {
        void subscribeToPush(user.id).catch(() => undefined);
        return localStorage.setItem(KEY, "1");
      }
      const t = setTimeout(() => !cancel && setOpen(true), 1200);
      return () => clearTimeout(t);
    })();
    return () => { cancel = true; };
  }, [user?.id]);

  // Nunca sobrepor a câmera: o aviso espera o usuário sair do scanner.
  if (!open || !user || pathname.startsWith("/scanner") || isTipsActive || !isOnboardingComplete) return null;

  const close = () => { localStorage.setItem(KEY, "1"); setOpen(false); };
  // Fecha na hora; a inscrição segue em segundo plano para nunca travar a tela.
  const enable = () => {
    close();
    void subscribeToPush(user.id).catch(() => undefined);
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-end justify-center bg-background/70 backdrop-blur-sm p-4 pb-[calc(env(safe-area-inset-bottom)+1rem)]">
      <div className="w-full max-w-sm rounded-2xl border border-border bg-card p-6 text-center">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-primary/15">
          <Bell className="h-6 w-6 text-primary" />
        </div>
        <h2 className="text-lg font-semibold text-foreground">Ativar notificações</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Receba curtidas, mensagens, vendas, lançamentos e novidades no seu {Capacitor.isNativePlatform() ? "iPhone" : "celular"}.
        </p>
        <Button className="mt-5 w-full rounded-xl" onClick={enable}>
          Permitir todas
        </Button>
        <button className="mt-3 text-sm text-muted-foreground" onClick={close}>Agora não</button>
      </div>
    </div>
  );
};
