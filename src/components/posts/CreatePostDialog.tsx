import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Heart, MessageCircle, Send } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/contexts/AuthContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { supabase } from "@/integrations/supabase/client";
import { enqueuePost } from "@/lib/postOutbox";
import { isOffline } from "@/lib/network";

interface CreatePostDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  imageBase64?: string;
  videoUrl?: string;
  videoBlob?: Blob;
  collectionItemId?: string;
  itemTitle?: string;
  onSuccess?: () => void;
  /** Asked right after a car joins the garage: the caller publishes once the car is saved. */
  onPublish?: (caption?: string) => void;
  /** The collector chose not to share this car. */
  onDecline?: () => void;
}

const MAX_CAPTION = 500;

export function CreatePostDialog({
  open,
  onOpenChange,
  imageBase64,
  videoUrl,
  videoBlob,
  collectionItemId,
  itemTitle,
  onSuccess,
  onPublish,
  onDecline,
}: CreatePostDialogProps) {
  const [caption, setCaption] = useState("");
  const { toast } = useToast();
  const { user } = useAuth();
  const { t } = useLanguage();
  const asking = !!onPublish;

  const { data: author } = useQuery({
    queryKey: ["post-author", user?.id],
    enabled: !!user?.id && open,
    staleTime: 1000 * 60 * 10,
    queryFn: async () => {
      const { data } = await supabase.from("profiles").select("username, avatar_url").eq("user_id", user!.id).maybeSingle();
      return data;
    },
  });
  const username = author?.username || "Você";

  // Each car starts with an empty caption.
  useEffect(() => { if (open) setCaption(""); }, [open, imageBase64, videoUrl]);

  const isVideo = !!videoUrl && !!videoBlob;

  const notifyOnTheWay = () => toast(isOffline()
    ? { title: "Sem internet no momento", description: "Seu post está guardado e será publicado assim que a conexão voltar." }
    : { title: "Publicando…", description: "Seu post aparece no feed em instantes." });

  const handlePublish = () => {
    const text = caption.trim() || undefined;
    if (onPublish) {
      onPublish(text);
      notifyOnTheWay();
      return;
    }
    if (!user) {
      toast({ title: t.scanner.signInRequired, description: t.scanner.signInRequiredDesc, variant: "destructive" });
      return;
    }
    const media = isVideo && videoBlob ? videoBlob : imageBase64;
    if (!media) {
      toast({ title: t.posts.postError, description: t.posts.postErrorDesc, variant: "destructive" });
      return;
    }
    // Confirm now; the outbox delivers it, waiting for the network when needed.
    enqueuePost({ userId: user.id, kind: isVideo ? "video" : "image", media, caption: text, collectionItemId, itemTitle });
    notifyOnTheWay();
    onOpenChange(false);
    onSuccess?.();
  };

  const handleOpenChange = (next: boolean) => {
    if (!next) onDecline?.();
    onOpenChange(next);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="z-[80] max-h-[92dvh] gap-0 overflow-y-auto p-0 sm:max-w-md">
        <DialogHeader className="px-4 pb-3 pt-4 text-left">
          <DialogTitle>{asking ? "Publicar na rede?" : t.posts.createPost}</DialogTitle>
          <DialogDescription>
            {asking
              ? "Seu carrinho já está na garagem. Veja como o post vai aparecer e escreva o que quiser."
              : "Veja como o post vai aparecer no feed."}
          </DialogDescription>
        </DialogHeader>

        {/* Preview shaped like the feed post */}
        <article aria-label="Prévia da publicação" className="border-y border-border">
          <div className="flex items-center gap-3 px-4 py-3">
            <Avatar className="h-9 w-9 ring-2 ring-primary/20">
              <AvatarImage src={author?.avatar_url || ""} alt={username} />
              <AvatarFallback className="bg-muted text-foreground">{username[0]?.toUpperCase() || "U"}</AvatarFallback>
            </Avatar>
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-foreground">{username}</p>
              <p className="text-xs text-muted-foreground">agora</p>
            </div>
          </div>
          <div className="relative aspect-[4/3] w-full overflow-hidden bg-muted">
            {isVideo && videoUrl ? (
              <video src={videoUrl} autoPlay loop muted playsInline className="h-full w-full object-cover" />
            ) : imageBase64 ? (
              <img src={imageBase64} alt={itemTitle || "Foto da publicação"} className="h-full w-full object-cover" />
            ) : null}
          </div>
          <div className="flex items-center gap-4 px-4 pt-3 text-foreground" aria-hidden="true">
            <Heart className="h-6 w-6" />
            <MessageCircle className="h-6 w-6" />
            <Send className="h-6 w-6" />
          </div>
          <div className="px-4 pb-3 pt-2">
            {itemTitle && <p className="text-xs font-medium text-primary">{itemTitle}</p>}
            <div className="mt-1 flex items-start gap-2">
              <span className="pt-2 text-sm font-medium text-foreground">{username}</span>
              <Textarea
                aria-label="Legenda da publicação"
                placeholder={t.posts.writeCaption}
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                className="min-h-[72px] flex-1 resize-none border-0 bg-transparent px-0 py-2 text-sm focus-visible:ring-0 focus-visible:ring-offset-0"
                maxLength={MAX_CAPTION}
              />
            </div>
            <p className="text-right text-xs text-muted-foreground">{caption.length}/{MAX_CAPTION}</p>
          </div>
        </article>

        <div className="flex gap-3 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <Button variant="outline" className="flex-1" onClick={() => handleOpenChange(false)}>
            {asking ? "Agora não" : t.common.cancel}
          </Button>
          <Button className="flex-1" onClick={handlePublish}>
            <Send className="mr-2 h-4 w-4" />
            {t.posts.publish}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
