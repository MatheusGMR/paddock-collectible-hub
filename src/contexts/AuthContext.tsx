import { createContext, useContext, useEffect, useState, ReactNode } from "react";
import { User, Session } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { useQueryClient } from "@tanstack/react-query";

interface AuthContextType {
  user: User | null;
  session: Session | null;
  loading: boolean;
  signUp: (email: string, password: string, username: string, name?: string, phone?: string, extra?: Record<string, string>) => Promise<{ error: Error | null }>;
  signIn: (email: string, password: string) => Promise<{ error: Error | null }>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const queryClient = useQueryClient();
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let previousUserId: string | null = null;
    // Set up auth state listener FIRST - handles all auth events including token refresh
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      const nextUserId = session?.user.id ?? null;
      if (previousUserId && previousUserId !== nextUserId) queryClient.clear();
      previousUserId = nextUserId;
      console.log("[Auth] State changed:", event);
      
      // Update state for any session change
      setSession(session);
      setUser(session?.user ?? null);
      setLoading(false);
      
      // Handle token refresh errors by attempting to recover session
      if (event === "TOKEN_REFRESHED" && session) {
        console.log("[Auth] Token refreshed successfully");
      }
      
      // If signed out, ensure clean state
      if (event === "SIGNED_OUT") {
        setSession(null);
        setUser(null);
      }
    });

    // THEN check for existing session - this recovers persisted sessions
    const initializeSession = async () => {
      try {
        const { data: { session }, error } = await supabase.auth.getSession();
        
        if (error) {
          console.error("[Auth] Error getting session:", error);
          // Don't clear state on error - let the user retry
        }
        
        if (session) {
          console.log("[Auth] Restored persisted session");
          setSession(session);
          setUser(session.user);
        }
      } catch (error) {
        console.error("[Auth] Failed to initialize session:", error);
      } finally {
        setLoading(false);
      }
    };

    initializeSession();

    return () => subscription.unsubscribe();
  }, [queryClient]);

  const signUp = async (email: string, password: string, username: string, name?: string, phone?: string, extra?: Record<string, string>) => {
    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: window.location.origin,
        data: { username, full_name: name, phone, ...(extra || {}) }
      }
    });
    return { error: error as Error | null };
  };

  const signIn = async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({
      email,
      password
    });
    return { error: error as Error | null };
  };

  const signOut = async () => {
    await supabase.auth.signOut();
  };

  return (
    <AuthContext.Provider value={{ user, session, loading, signUp, signIn, signOut }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
};
