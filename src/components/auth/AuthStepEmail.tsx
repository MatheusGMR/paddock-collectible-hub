import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Loader2, ArrowRight, Apple } from "lucide-react";
import { lovable } from "@/integrations/lovable/index";
import { useToast } from "@/hooks/use-toast";

interface AuthStepEmailProps {
  email: string;
  onEmailChange: (email: string) => void;
  onContinue: () => void;
  loading: boolean;
}

const GoogleIcon = () => (
  <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
    <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.44a5.5 5.5 0 0 1-2.39 3.6v3h3.86c2.26-2.08 3.58-5.15 3.58-8.84Z" />
    <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09A11.99 11.99 0 0 0 12 24Z" />
    <path fill="#FBBC05" d="M5.27 14.29a7.2 7.2 0 0 1 0-4.58V6.62H1.29a12 12 0 0 0 0 10.76l3.98-3.09Z" />
    <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.69 1.29 6.62l3.98 3.09C6.22 6.86 8.87 4.75 12 4.75Z" />
  </svg>
);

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
          {socialLoading === "google" ? <Loader2 className="h-5 w-5 animate-spin" /> : <GoogleIcon />}
          Continuar com Google
        </Button>

        <Button
          type="button"
          variant="outline"
          onClick={() => handleSocial("apple")}
          disabled={socialLoading !== null || loading}
          className="w-full h-12 gap-3 bg-muted border-0 text-foreground hover:bg-muted/80 font-medium"
        >
          {socialLoading === "apple" ? <Loader2 className="h-5 w-5 animate-spin" /> : <Apple className="h-5 w-5" />}
          Continuar com Apple
        </Button>
      </div>
    </form>
  );
};
