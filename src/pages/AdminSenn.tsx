import { Navigate } from "react-router-dom";
import { ArrowLeft, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { useSennOperator } from "@/hooks/useSenn";
import { AdminSennSection } from "@/components/admin/AdminSennSection";
import { Link } from "react-router-dom";

export default function AdminSenn() {
  const { user, loading } = useAuth();
  const { isOperator, isLoading, isError, refetch } = useSennOperator();
  if (loading || (user && isLoading)) return <div className="min-h-screen flex items-center justify-center"><Loader2 className="h-8 w-8 text-primary animate-spin" /></div>;
  if (!user) return <Navigate to="/auth" replace />;
  if (isError) return <div className="p-6 space-y-4"><p>Não foi possível verificar seu acesso ao Senn.</p><Button onClick={() => refetch()}>Tentar novamente</Button></div>;
  if (!isOperator) return <Navigate to="/profile" replace />;
  return <main className="min-h-screen bg-background text-foreground pt-safe pb-safe"><header className="border-b border-border p-4"><Button asChild variant="ghost"><Link to="/profile"><ArrowLeft /> Perfil</Link></Button></header><div className="mx-auto max-w-5xl p-4 sm:p-6"><AdminSennSection /></div></main>;
}