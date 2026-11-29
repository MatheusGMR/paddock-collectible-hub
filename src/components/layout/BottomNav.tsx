import { Home, ShoppingBag, ScanLine, Heart, User } from "lucide-react";
import { NavLink } from "@/components/NavLink";
import { useLanguage } from "@/contexts/LanguageContext";
import { preloadRoute } from "@/lib/routePreload";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useAuth } from "@/contexts/AuthContext";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useScrollIdle } from "@/hooks/useScrollIdle";

export const BottomNav = () => {
  const isScrolling = useScrollIdle();
  const { t } = useLanguage();
  const { user } = useAuth();
  const { data: profile } = useQuery({
    queryKey: ["nav-avatar", user?.id],
    enabled: !!user,
    queryFn: async () => {
      if (!user) return null;
      const { data } = await supabase.from("profiles").select("avatar_url, username").eq("user_id", user.id).maybeSingle();
      return data;
    },
  });

  const navItems = [
    { icon: Home, label: t.nav.home, path: "/" },
    { icon: ShoppingBag, label: t.nav.market, path: "/mercado" },
    { icon: ScanLine, label: t.nav.scanner, path: "/scanner", isCenter: true },
    { icon: Heart, label: t.nav.notifications, path: "/notifications" },
    { icon: User, label: t.nav.profile, path: "/profile" },
  ];
  return (
    <nav aria-label="Navegação principal" className="pointer-events-none fixed bottom-0 left-0 right-0 z-50 px-3 pb-[calc(0.5rem+env(safe-area-inset-bottom,0px))]">
      <div className="footer-island pointer-events-auto mx-auto grid h-14 max-w-2xl grid-cols-5 items-center px-2" data-scrolling={isScrolling ? "true" : "false"}>
        {navItems.map((item) => (
          <Tooltip key={item.path} delayDuration={500}>
          <TooltipTrigger asChild>
          <Button asChild variant="socialIcon" className="h-14 rounded-lg p-0 hover:bg-transparent">
          <NavLink
            to={item.path}
            end={item.path === "/"}
            className={`social-nav-link${item.isCenter ? " social-nav-scanner" : ""}`}
            aria-label={item.label}
            data-tip={item.isCenter ? "scanner-nav" : undefined}
            onPointerEnter={() => preloadRoute(item.path)}
            onTouchStart={() => preloadRoute(item.path)}
            onFocus={() => preloadRoute(item.path)}
          >
            {item.path === "/profile" ? (
              <Avatar className="social-nav-avatar h-7 w-7">
                <AvatarImage src={profile?.avatar_url || undefined} alt="" />
                <AvatarFallback className="bg-muted text-foreground"><User className="h-5 w-5" /></AvatarFallback>
              </Avatar>
            ) : (
              <item.icon aria-hidden="true" strokeWidth={1.8} className="social-nav-icon h-7 w-7" />
            )}
          </NavLink>
          </Button>
          </TooltipTrigger>
          <TooltipContent side="top">{item.label}</TooltipContent>
          </Tooltip>
        ))}
      </div>
    </nav>
  );
};
