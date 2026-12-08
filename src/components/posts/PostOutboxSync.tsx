import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "@/hooks/use-toast";
import { flushPostOutbox, onPostPublished, startPostOutbox } from "@/lib/postOutbox";

/** Keeps waiting posts moving for the whole app and announces each arrival. */
export function PostOutboxSync() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  useEffect(() => startPostOutbox(), []);
  useEffect(() => { if (user?.id) void flushPostOutbox(); }, [user?.id]);
  useEffect(() => onPostPublished((post) => {
    void queryClient.invalidateQueries({ queryKey: ["feed-posts"] });
    void queryClient.invalidateQueries({ queryKey: ["own-profile", post.userId] });
    if (post.automatic) return;
    toast({ title: "Post publicado!", description: post.itemTitle ? `${post.itemTitle} já está no feed.` : "Seu post já está no feed." });
  }), [queryClient]);

  return null;
}
