import { useQuery } from "@tanstack/react-query";
import { FunctionsHttpError } from "@supabase/supabase-js";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";

export function useSennOperator() {
  const { user } = useAuth();
  const query = useQuery({
    queryKey: ["senn-operator", user?.id],
    enabled: Boolean(user),
    queryFn: async () => {
      const { data, error } = await supabase.rpc("is_senn_operator");
      if (error) throw error;
      return data === true;
    },
  });
  return { ...query, isOperator: Boolean(user) && query.data === true };
}

export async function sennControl<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke("senn-control", { body });
  if (error) {
    if (error instanceof FunctionsHttpError) {
      const response = await error.context.json().catch(() => null);
      if (typeof response?.error === "string") throw new Error(response.error);
    }
    throw new Error("Não foi possível acessar o Senn. Verifique sua conexão.");
  }
  return data as T;
}