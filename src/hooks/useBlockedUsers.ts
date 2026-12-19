import { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import { blockUser, fetchBlockedUsers, setUserHidden, unblockUser } from "@/lib/moderation";

/** Pessoas que o usuário bloqueou; bloquear ou desbloquear recarrega as listas do app. */
export function useBlockedUsers() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: ["blocked-users", user?.id],
    queryFn: fetchBlockedUsers,
    enabled: !!user,
    staleTime: 60_000,
  });
  useEffect(() => { query.data?.forEach((blocked) => setUserHidden(blocked.user_id, true)); }, [query.data]);

  const refresh = () => queryClient.invalidateQueries();
  return {
    blocked: query.data ?? [],
    isLoading: query.isLoading,
    isBlocked: (userId?: string | null) => !!userId && (query.data ?? []).some((blocked) => blocked.user_id === userId),
    block: async (userId: string) => { await blockUser(userId); await refresh(); },
    unblock: async (userId: string) => { await unblockUser(userId); await refresh(); },
    refresh,
  };
}
