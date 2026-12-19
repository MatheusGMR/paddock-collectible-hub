import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Loader2, ArrowRight } from "lucide-react";
import { lovable } from "@/integrations/lovable/index";
import { useToast } from "@/hooks/use-toast";
import { isNativeApp } from "@/lib/platform";
import { LegalLinks } from "./LegalLinks";
import googleLogo from "@/assets/brands/google.webp.asset.json";
import appleWhiteLogo from "@/assets/brands/apple-white.svg.asset.json";

interface AuthStepEmailProps {
  email: string;
  onEmailChange: (email: string) => void;
  onContinue: () => void;
  loading: boolean;
}

export const AuthStepEmail = ({ email, onEmailChange, onContinue, loading }: AuthStepEmailProps) => {
  const { toast } = useToast();
  const [socialLoading, setSocialLoading] = useState<"google" | "apple" | null>(null);

  const handleSocial = async (provider: "google" | "apple") => {
    setSocialLoading(provider);
    try {
      const result = await lovable.auth.signInWithOAuth(provider, {
        redirect_uri: window.location.origin,
      });
      if (result.error) {
        toast({
          title: "Não foi possível entrar",
          description: "Tente novamente ou use seu email.",
          variant: "destructive",
        });
        setSocialLoading(null);
        return;
      }
      if (result.redirected) return;
    } catch {
      toast({
        title: "Não foi possível entrar",
        description: "Tente novamente ou use seu email.",
        variant: "destructive",
      });
      setSocialLoading(null);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (email.trim()) onContinue();
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5 w-full">
      {/* Invisible spacer to match "Voltar" button height in other steps */}
      <div className="h-5" aria-hidden="true" />

      <div className="space-y-2">
        <h2 className="text-2xl font-semibold text-foreground">Qual é o seu email?</h2>
        <p className="text-sm text-muted-foreground">
          Vamos verificar se você já tem uma conta
        </p>
      </div>

      <Input
        type="email"
        name="email"
        aria-label="Email"
        autoComplete="email"
        autoCapitalize="none"
        autoCorrect="off"
        enterKeyHint="next"
        placeholder="seu@email.com"
        value={email}
        onChange={(e) => onEmailChange(e.target.value)}
        className="h-14 bg-muted border-0 text-foreground text-lg placeholder:text-muted-foreground focus-visible:ring-1 focus-visible:ring-primary"
        required
        autoFocus
      />

      <Button
        type="submit"
        disabled={loading || !email.trim()}
        className="w-full h-14 bg-primary text-primary-foreground hover:bg-primary/90 font-medium text-base gap-2"
      >
        {loading ? (
          <Loader2 className="h-5 w-5 animate-spin" />
        ) : (
          <>
            Continuar
            <ArrowRight className="h-5 w-5" />
          </>
        )}
      </Button>

      {/* No app das lojas o acesso é só por e-mail. */}
      {!isNativeApp() && (<>
      <div className="flex items-center gap-3">
        <div className="h-px flex-1 bg-border" />
        <span className="text-xs text-muted-foreground">ou continue com</span>
        <div className="h-px flex-1 bg-border" />
      </div>

      <div className="space-y-3">
        <Button
          type="button"
          variant="outline"
          onClick={() => handleSocial("google")}
          disabled={socialLoading !== null || loading}
          className="w-full h-12 gap-3 bg-muted border-0 text-foreground hover:bg-muted/80 font-medium"
        >
          {socialLoading === "google" ? <Loader2 className="h-5 w-5 animate-spin" /> : <img src={googleLogo.url} alt="" aria-hidden="true" width={20} height={20} className="h-5 w-5 shrink-0 object-contain" />}
          Continuar com Google
        </Button>

        <Button
          type="button"
          variant="outline"
          onClick={() => handleSocial("apple")}
          disabled={socialLoading !== null || loading}
          className="w-full h-12 gap-3 bg-muted border-0 text-foreground hover:bg-muted/80 font-medium"
        >
          {socialLoading === "apple" ? <Loader2 className="h-5 w-5 animate-spin" /> : <img src={appleWhiteLogo.url} alt="" aria-hidden="true" width={20} height={20} className="h-5 w-5 shrink-0 object-contain" />}
          Continuar com Apple
        </Button>
      </div>
      </>)}

      <p className="text-center text-xs leading-relaxed text-muted-foreground">
        <LegalLinks prefix="Ao continuar, você concorda com os" />
      </p>
    </form>
  );
};
