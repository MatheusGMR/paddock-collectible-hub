import { useState, useEffect, useCallback, useRef, lazy, Suspense } from "react";
import { Capacitor } from "@capacitor/core";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate, useLocation, useNavigate } from "react-router-dom";
import { AppLayout } from "@/components/layout/AppLayout";
import { SplashScreen } from "@/components/SplashScreen";
import { DeepLinkHandler } from "@/components/DeepLinkHandler";
import { PushPermissionPrompt } from "@/components/PushPermissionPrompt";
import { PostOutboxSync } from "@/components/posts/PostOutboxSync";
import { AuthProvider, useAuth } from "@/contexts/AuthContext";
import { LanguageProvider } from "@/contexts/LanguageContext";
import { SubscriptionProvider, useSubscription } from "@/contexts/SubscriptionContext";
import { GuidedTipsProvider, useGuidedTips } from "@/contexts/GuidedTipsContext";
import { usePageTracking } from "@/hooks/usePageTracking";
import { Loader2 } from "lucide-react";
import { preloadRoute } from "@/lib/routePreload";
import { visitorHomeDestination } from "@/lib/visitorHome";
import { isNativeApp } from "@/lib/platform";

// Telas raras (apresentação, assinatura, celebração, dicas) ficam fora da abertura.
const SpotlightOverlay = lazy(() => import("@/components/guided-tips/SpotlightOverlay").then((m) => ({ default: m.SpotlightOverlay })));
const OnboardingCarousel = lazy(() => import("@/components/onboarding/OnboardingCarousel").then((m) => ({ default: m.OnboardingCarousel })));
const EmbeddedCheckout = lazy(() => import("@/components/onboarding/EmbeddedCheckout").then((m) => ({ default: m.EmbeddedCheckout })));
const SubscriptionGate = lazy(() => import("@/components/onboarding/SubscriptionGate").then((m) => ({ default: m.SubscriptionGate })));
const ChallengeCelebrationModal = lazy(() => import("@/components/challenge/ChallengeCelebrationModal").then((m) => ({ default: m.ChallengeCelebrationModal })));
const BiometricPrompt = lazy(() => import("@/components/auth/BiometricPrompt").then((m) => ({ default: m.BiometricPrompt })));

// Lazy-loaded route components for code splitting
const Index = lazy(() => import("./pages/Index"));
const Mercado = lazy(() => import("./pages/Mercado"));
const Scanner = lazy(() => import("./pages/Scanner"));
const Notifications = lazy(() => import("./pages/Notifications"));
const Profile = lazy(() => import("./pages/Profile"));
const UserProfile = lazy(() => import("./pages/UserProfile"));
const Admin = lazy(() => import("./pages/Admin"));
const AdminSenn = lazy(() => import("./pages/AdminSenn"));
const Auth = lazy(() => import("./pages/Auth"));
const NotFound = lazy(() => import("./pages/NotFound"));
const ListingDetails = lazy(() => import("./pages/ListingDetails"));
const Purchases = lazy(() => import("./pages/Purchases"));
const PaymentSuccess = lazy(() => import("./pages/PaymentSuccess"));
const PrivacyPolicy = lazy(() => import("./pages/PrivacyPolicy"));
const Install = lazy(() => import("./pages/Install"));
const Terms = lazy(() => import("./pages/Terms"));
const Landing = lazy(() => import("./pages/Landing"));
const PaymentCanceled = lazy(() => import("./pages/PaymentCanceled"));
const Seller = lazy(() => import("./pages/Seller"));
const SellerMobile = lazy(() => import("./pages/SellerMobile"));
const SellerStorefront = lazy(() => import("./pages/SellerStorefront"));

// Suspense fallback for lazy routes
const RouteFallback = () => (
  <div className="min-h-screen flex items-center justify-center bg-background">
    <Loader2 className="h-8 w-8 animate-spin text-primary" />
  </div>
);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60 * 2, // 2 minutes - avoid unnecessary refetches on navigation
      gcTime: 1000 * 60 * 10, // 10 minutes garbage collection
      retry: 1, // Only retry once to avoid hammering on errors
      refetchOnWindowFocus: false, // Prevent refetch when switching tabs
    },
  },
});

// Analytics tracker component
const AnalyticsTracker = () => {
  usePageTracking();
  // Registra o toque em notificações (?pd=<entrega>) para a taxa de abertura.
  const { user: pushUser } = useAuth();
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const pd = params.get("pd");
    if (!pd || !pushUser) return;
    import("@/integrations/supabase/client").then(({ supabase }) =>
      (supabase as unknown as { rpc: (f: string, a: object) => Promise<unknown> }).rpc("mark_push_clicked", { p_delivery_id: pd }),
    );
    params.delete("pd");
    const qs = params.toString();
    window.history.replaceState(null, "", window.location.pathname + (qs ? `?${qs}` : ""));
  }, [pushUser]);
  return null;
};

// Component that handles subscription flow
const SubscriptionFlow = ({ children }: { children: React.ReactNode }) => {
  const location = useLocation();
  const { user, loading: authLoading } = useAuth();
  const { status, isNewUser, isLoading: subLoading, startTrial, createCheckout, checkSubscription } = useSubscription();
  const { markOnboardingComplete } = useGuidedTips();
  const navigate = useNavigate();
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [showEmbeddedCheckout, setShowEmbeddedCheckout] = useState(false);
  const [isOnboardingInProgress, setIsOnboardingInProgress] = useState(false);
  const [showBiometricPrompt, setShowBiometricPrompt] = useState(false);
  const hasCheckedRef = useRef(false);

  // Check if user has completed onboarding before (persisted in localStorage)
  const hasCompletedOnboardingBefore = useCallback((userId: string): boolean => {
    const completedUsers = localStorage.getItem("paddock_onboarding_completed");
    if (!completedUsers) return false;
    try {
      const users = JSON.parse(completedUsers) as string[];
      return users.includes(userId);
    } catch {
      return false;
    }
  }, []);

  // Mark user as having completed onboarding
  const markUserOnboardingComplete = useCallback((userId: string) => {
    const completedUsers = localStorage.getItem("paddock_onboarding_completed");
    let users: string[] = [];
    try {
      users = completedUsers ? JSON.parse(completedUsers) : [];
    } catch {
      users = [];
    }
    if (!users.includes(userId)) {
      users.push(userId);
      localStorage.setItem("paddock_onboarding_completed", JSON.stringify(users));
    }
  }, []);

  // Show onboarding for new users - only check once
  // On web, skip onboarding entirely for a streamlined experience
  useEffect(() => {
    // If onboarding is in progress, don't interrupt it
    if (isOnboardingInProgress) return;
    
    // If we've already checked, don't check again
    if (hasCheckedRef.current) return;
    
    if (!authLoading && !subLoading && user) {
      hasCheckedRef.current = true;
      
      // On web, skip onboarding carousel entirely
      const isWeb = !Capacitor.isNativePlatform();
      
      // Check if this specific user has completed onboarding before
      const alreadyCompleted = hasCompletedOnboardingBefore(user.id);
      
      if (alreadyCompleted || isWeb) {
        // User already completed onboarding or is on web - skip
        console.log("[Onboarding] Skipping onboarding (web or already completed)");
        if (!alreadyCompleted) {
          markUserOnboardingComplete(user.id);
        }
        if (status === "trial" || status === "active") {
          markOnboardingComplete();
        }
        // On web, if new user with no subscription, auto-start trial
        if (isWeb && isNewUser && status === "none") {
          startTrial().then((success) => {
            if (success) markOnboardingComplete();
          });
        }
      } else if (isNewUser && status === "none") {
        // Native: New user who hasn't completed onboarding
        console.log("[Onboarding] Showing onboarding for new user");
        setIsOnboardingInProgress(true);
        setShowOnboarding(true);
      } else if (status === "trial" || status === "active") {
        // User has subscription record - mark as completed
        console.log("[Onboarding] User has subscription, marking onboarding complete");
        markUserOnboardingComplete(user.id);
        markOnboardingComplete();
      }
    }
  }, [authLoading, subLoading, user, isNewUser, status, isOnboardingInProgress, markOnboardingComplete, hasCompletedOnboardingBefore, markUserOnboardingComplete, startTrial]);

  // Reset onboarding check when user changes
  useEffect(() => {
    if (!user) {
      hasCheckedRef.current = false;
      setIsOnboardingInProgress(false);
      setShowOnboarding(false);
      setShowEmbeddedCheckout(false);
    }
  }, [user]);

  const handleStartTrial = useCallback(() => {
    if (!user || isNativeApp()) return;
    
    // Mark onboarding as complete BEFORE showing checkout
    // This ensures user won't see onboarding again even if they abandon checkout
    markUserOnboardingComplete(user.id);
    
    // Show embedded checkout instead of redirecting
    setShowOnboarding(false);
    setShowEmbeddedCheckout(true);
  }, [markUserOnboardingComplete, user]);

  const handleCheckoutBack = useCallback(() => {
    // If was in onboarding, go back to onboarding
    // Otherwise, just close checkout (user came from subscription gate)
    setShowEmbeddedCheckout(false);
    if (isOnboardingInProgress) {
      setShowOnboarding(true);
    }
  }, [isOnboardingInProgress]);

  const handleCheckoutComplete = useCallback(async () => {
    // Checkout completed - navigate directly, skip biometric on web
    setShowEmbeddedCheckout(false);
    setIsOnboardingInProgress(false);
    markOnboardingComplete();
    
    if (Capacitor.isNativePlatform()) {
      // Show biometric prompt only on native
      setShowBiometricPrompt(true);
    } else {
      // On web, just refresh subscription and navigate
      await checkSubscription();
      navigate("/", { replace: true });
    }
  }, [markOnboardingComplete, checkSubscription, navigate]);

  const handleBiometricComplete = useCallback(() => {
    setShowBiometricPrompt(false);
    // Use navigate instead of window.location.href to avoid full reload
    navigate("/", { replace: true });
  }, [navigate]);

  const handleSkipOnboarding = useCallback(async () => {
    if (!user) return;
    
    // Mark onboarding as complete first
    markUserOnboardingComplete(user.id);
    
    setCheckoutLoading(true);
    try {
      const success = await startTrial();
      
      // Always close onboarding after attempting trial
      markOnboardingComplete();
      setIsOnboardingInProgress(false);
      setShowOnboarding(false);
      
      if (success) {
        if (Capacitor.isNativePlatform()) {
          // Show biometric prompt on native
          setShowBiometricPrompt(true);
        } else {
          // On web, just navigate directly
          navigate("/", { replace: true });
        }
      }
    } catch (err) {
      console.error("Error starting trial:", err);
      // Still close onboarding on error
      setIsOnboardingInProgress(false);
      setShowOnboarding(false);
    } finally {
      setCheckoutLoading(false);
    }
  }, [startTrial, markOnboardingComplete, markUserOnboardingComplete, user, navigate]);

  const handleSubscribe = useCallback(() => {
    // Show embedded checkout instead of redirecting (never inside the store apps)
    if (isNativeApp()) return;
    setShowEmbeddedCheckout(true);
  }, []);

  // Bypass subscription flow for admin and auth routes
  // Account settings/deletion must remain accessible after a trial expires.
  const bypassRoutes = ["/admin", "/auth", "/lojista", "/privacy", "/termos", "/instalar", "/conheca", "/profile", "/purchases", "/payment-success", "/payment-canceled", "/subscription-success", "/seller", "/store", "/listing"];
  if (bypassRoutes.some(r => location.pathname.startsWith(r))) {
    return <>{children}</>;
  }

  // If not logged in, show app normally (will redirect to auth)
  if (!user) {
    return <>{children}</>;
  }

  // Wait for both auth and subscription loading to complete
  // Show blank screen to avoid flashing main content before onboarding
  if (authLoading || subLoading) {
    return <RouteFallback />;
  }

  // Show biometric prompt
  if (showBiometricPrompt && user?.email) {
    return (
      <Suspense fallback={<RouteFallback />}>
        <BiometricPrompt
          userEmail={user.email}
          onComplete={handleBiometricComplete}
        />
      </Suspense>
    );
  }

  // Show embedded checkout (web only: the store apps never sell digital features)
  if (showEmbeddedCheckout && !isNativeApp()) {
    return (
      <Suspense fallback={<RouteFallback />}>
        <EmbeddedCheckout
          onBack={handleCheckoutBack}
          onComplete={handleCheckoutComplete}
        />
      </Suspense>
    );
  }

  // Show onboarding for new users
  if (showOnboarding) {
    return (
      <Suspense fallback={<RouteFallback />}>
        <OnboardingCarousel
          onStartTrial={handleStartTrial}
          onSkip={handleSkipOnboarding}
          isLoading={checkoutLoading}
        />
      </Suspense>
    );
  }

  // Show subscription gate for expired trials (web only)
  if (status === "expired" && !isNativeApp()) {
    return (
      <Suspense fallback={<RouteFallback />}>
        <SubscriptionGate
          onSubscribe={handleSubscribe}
          isLoading={checkoutLoading}
        />
      </Suspense>
    );
  }

  // User has active subscription or trial
  return <>{children}</>;
};

// Component that handles splash → auth check → redirect
const AppContent = () => {
  const location = useLocation();
  const { user, loading } = useAuth();
  const { isLoading: subscriptionLoading } = useSubscription();
  const navigate = useNavigate();
  const isInstalledApp = Capacitor.isNativePlatform() || window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;

  // Load the scanner module before its first tap; mounting it still starts the camera.
  useEffect(() => {
    if (!user || loading) return;
    void preloadRoute("/scanner");
    const warm = () => ["/", "/mercado", "/notifications", "/profile"].forEach((path) => void preloadRoute(path));
    const id = globalThis.setTimeout(warm, 1200);
    return () => globalThis.clearTimeout(id);
  }, [user?.id, loading]);
  
  // Skip splash for public-facing routes (listing, store, privacy)
  const publicViewRoutes = ["/listing", "/store", "/privacy", "/termos", "/instalar", "/conheca"];
  const isBrowserHome = location.pathname === "/" && !isInstalledApp;
  const isPublicView = isBrowserHome || publicViewRoutes.some(r => location.pathname.startsWith(r));
  
  const [showSplash, setShowSplash] = useState(!isPublicView);
  const [initialAuthChecked, setInitialAuthChecked] = useState(isPublicView);
  const initialPathRef = useRef(location.pathname);
  const [initialRouteReady, setInitialRouteReady] = useState(isPublicView);

  useEffect(() => {
    let active = true;
    void preloadRoute(initialPathRef.current).then(() => {
      if (active) setInitialRouteReady(true);
    });
    return () => { active = false; };
  }, []);

  const appReady = initialRouteReady && !loading && (!user || !subscriptionLoading);

  // If we just returned from an OAuth provider, the URL can contain callback params.
  // We must NOT redirect away (and drop query/hash) before the auth client exchanges them.
  // Using useRef to compute once and avoid recalculating on every render
  const hasOAuthCallbackParams = useRef((() => {
    try {
      const sp = new URLSearchParams(window.location.search);
      return (
        sp.has("code") ||
        sp.has("access_token") ||
        sp.has("refresh_token") ||
        window.location.hash.includes("access_token=") ||
        window.location.hash.includes("refresh_token=")
      );
    } catch {
      return false;
    }
  })()).current;

  const visitorDestination = visitorHomeDestination({
    pathname: location.pathname, search: location.search, hash: location.hash,
    native: Capacitor.isNativePlatform(), standalone: isInstalledApp,
    loading, signedIn: Boolean(user), oauthCallback: hasOAuthCallbackParams,
  });
  useEffect(() => {
    if (visitorDestination) window.location.replace(visitorDestination);
  }, [visitorDestination]);

  // Support links opened as /?listing=<id> (used by WhatsApp OG redirect)
  useEffect(() => {
    if (location.pathname !== "/") return;

    const listingId = new URLSearchParams(location.search).get("listing");
    if (!listingId) return;

    navigate(`/listing/${listingId}`, { replace: true });
  }, [location.pathname, location.search, navigate]);

  // After splash completes, mark it as done
  const handleSplashComplete = useCallback(() => {
    setShowSplash(false);
  }, []);

  // Only redirect to auth once after initial auth check
  useEffect(() => {
    // Wait for splash to finish and auth to complete initial check
    if (!showSplash && !loading && !initialAuthChecked) {
      setInitialAuthChecked(true);
      if (!user) {
        // Allow public routes without auth
        const publicRoutes = ["/auth", "/lojista", "/store", "/listing", "/privacy", "/termos", "/instalar", "/conheca"];
        const isPublicRoute = publicRoutes.some(r => location.pathname.startsWith(r));
        if (!isPublicRoute && !hasOAuthCallbackParams && !visitorDestination) {
          navigate("/auth", { replace: true });
        }
      }
    }
  }, [showSplash, loading, user, navigate, initialAuthChecked, location.pathname, hasOAuthCallbackParams, visitorDestination]);

  // Handle sign out - redirect to auth when user becomes null AFTER initial check
  useEffect(() => {
    if (initialAuthChecked && !loading && !user) {
      const publicRoutes = ["/auth", "/lojista", "/store", "/listing", "/privacy", "/termos", "/instalar", "/conheca"];
      const isPublicRoute = publicRoutes.some(r => location.pathname.startsWith(r));
      if (!isPublicRoute && !hasOAuthCallbackParams && !visitorDestination) {
        navigate("/auth", { replace: true });
      }
    }
  }, [user, loading, initialAuthChecked, navigate, location.pathname, hasOAuthCallbackParams, visitorDestination]);

  // Never mount the collector feed, camera, or subscription gates while deciding
  // whether an anonymous browser visitor should see the standalone presentation.
  if (visitorDestination || (isBrowserHome && loading)) return <RouteFallback />;

  return (
    <>
      {showSplash && <SplashScreen ready={appReady} onComplete={handleSplashComplete} />}
      <AnalyticsTracker />
      <SubscriptionFlow>
        <Suspense fallback={<RouteFallback />}>
          <Routes>
            <Route path="/auth" element={<Auth />} />
            <Route path="/lojista" element={<Navigate to="/auth?perfil=lojista" replace />} />
            <Route path="/scanner" element={<Scanner />} />
            <Route path="/admin" element={<Admin />} />
            <Route path="/admin/senn" element={<AdminSenn />} />
            <Route path="/listing/:id" element={<ListingDetails />} />
            <Route path="/user/:userId" element={<UserProfile />} />
            <Route path="/privacy" element={<PrivacyPolicy />} />
            <Route path="/termos" element={<Terms />} />
            <Route path="/instalar" element={<Install />} />
            <Route path="/conheca" element={<Landing />} />
            <Route path="/seller/*" element={<Seller />} />
            <Route path="/store/:sellerId" element={<SellerStorefront />} />
            
            <Route path="/purchases" element={<Purchases />} />
            <Route path="/payment-success" element={<PaymentSuccess />} />
            <Route path="/payment-canceled" element={<PaymentCanceled />} />
            <Route path="/subscription-success" element={<PaymentSuccess />} />
            <Route
              path="/*"
              element={
                <AppLayout>
                  <Suspense fallback={<RouteFallback />}>
                    <Routes>
                      <Route path="/" element={<Index />} />
                      <Route path="/mercado" element={<Mercado />} />
                      <Route path="/notifications" element={<Notifications />} />
                      <Route path="/profile" element={<Profile />} />
                      <Route path="/minha-loja" element={<SellerMobile />} />
                      <Route path="*" element={<NotFound />} />
                    </Routes>
                  </Suspense>
                </AppLayout>
              }
            />
          </Routes>
        </Suspense>
      </SubscriptionFlow>
    </>
  );
};

const App = () => {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <SubscriptionProvider>
          <LanguageProvider>
            <GuidedTipsProvider>
              <TooltipProvider>
                <Toaster />
                <Sonner />
                <PostOutboxSync />
                <BrowserRouter>
                  <DeepLinkHandler />
                  <AppContent />
                  <Suspense fallback={null}>
                    <SpotlightOverlay />
                    <ChallengeCelebrationModal />
                  </Suspense>
                  <PushPermissionPrompt />
                </BrowserRouter>
              </TooltipProvider>
            </GuidedTipsProvider>
          </LanguageProvider>
        </SubscriptionProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
};

export default App;
