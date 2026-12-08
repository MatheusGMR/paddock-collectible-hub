import { useEffect, useMemo } from "react";
import { CloudOff, Loader2, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { useOnlineStatus } from "@/hooks/useOnlineStatus";
import { usePendingPosts } from "@/hooks/usePendingPosts";
import { discardPendingPost, retryPendingPost, type PendingPost } from "@/lib/postOutbox";

function PendingPostCard({ post, online }: { post: PendingPost; online: boolean }) {
  const preview = useMemo(() => (typeof post.media === "string" ? post.media : URL.createObjectURL(post.media)), [post.media]);
  useEffect(() => () => { if (preview.startsWith("blob:")) URL.revokeObjectURL(preview); }, [preview]);
  const failed = post.status === "failed";

  return (
    <article className="border-b border-border" aria-label="Publicação a caminho" data-testid="pending-post">
      <div className="flex items-center gap-2 px-4 py-3 text-sm" role="status">
        {failed ? (
          <TriangleAlert className="h-4 w-4 shrink-0 text-destructive" />
        ) : online ? (
          <Loader2 className="h-4 w-4 shrink-0 animate-spin text-primary motion-reduce:animate-none" />
        ) : (
          <CloudOff className="h-4 w-4 shrink-0 text-primary" />
        )}
        <div className="min-w-0">
          <p className="font-medium text-foreground">
            {failed ? "Não foi possível publicar" : online ? "Publicando…" : "Aguardando conexão"}
          </p>
          <p className="text-xs text-muted-foreground">
            {failed
              ? "Seu post continua guardado neste aparelho."
              : online
                ? "Seu post aparece para todos em instantes."
                : "Seu post está guardado e será publicado assim que a internet voltar."}
          </p>
        </div>
      </div>

      <div className="relative aspect-[4/3] w-full overflow-hidden bg-muted">
        {post.kind === "video" ? (
          <video src={preview} muted loop autoPlay playsInline className="h-full w-full object-cover opacity-70" />
        ) : (
          <img src={preview} alt={post.itemTitle || "Publicação a caminho"} className="h-full w-full object-cover opacity-70" />
        )}
        {!failed && (
          <div className="absolute inset-x-0 top-0 h-0.5 overflow-hidden bg-primary/20">
            <div className="h-full w-1/3 bg-primary animate-pulse motion-reduce:animate-none" />
          </div>
        )}
      </div>

      {(post.caption || post.itemTitle) && (
        <p className="px-4 pt-3 text-sm text-foreground">{post.caption || post.itemTitle}</p>
      )}

      {failed ? (
        <div className="flex gap-2 px-4 py-3">
          <Button size="sm" className="flex-1" onClick={() => { void retryPendingPost(post.id); }}>Tentar novamente</Button>
          <Button size="sm" variant="outline" className="flex-1" onClick={() => discardPendingPost(post.id)}>Descartar</Button>
        </div>
      ) : (
        <div className="h-3" />
      )}
    </article>
  );
}

/** The collector's own confirmed posts, shown at the top of the feed until they arrive. */
export function PendingPosts() {
  const { user } = useAuth();
  const online = useOnlineStatus();
  const posts = usePendingPosts(user?.id);
  if (posts.length === 0) return null;
  return (
    <section aria-label="Publicações a caminho">
      {[...posts].reverse().map(post => <PendingPostCard key={post.id} post={post} online={online} />)}
    </section>
  );
}
