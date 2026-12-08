import { useMemo, useSyncExternalStore } from "react";
import { getPendingPosts, subscribeToPendingPosts } from "@/lib/postOutbox";

/** Posts this account confirmed that are still on their way to the feed. */
export function usePendingPosts(userId?: string) {
  const all = useSyncExternalStore(subscribeToPendingPosts, getPendingPosts, getPendingPosts);
  return useMemo(() => (userId ? all.filter(post => post.userId === userId) : []), [all, userId]);
}
