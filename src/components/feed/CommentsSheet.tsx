import { useState } from "react";
import { Loader2, Send } from "lucide-react";
import { toast } from "sonner";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { createNotification } from "@/lib/api/notifications";
import { useHidden } from "@/lib/moderation";
import { ContentMenu } from "@/components/moderation/ContentMenu";

const COMMENT_MAX = 500;

interface CommentRow { id: string; content: string; user_id: string; created_at: string; username: string; avatar_url: string | null }

async function fetchComments(postId: string): Promise<CommentRow[]> {
  const { data, error } = await supabase.from("post_comments").select("id, content, user_id, created_at")
    .eq("post_id", postId).order("created_at", { ascending: true }).order("id", { ascending: true }).limit(200);
  if (error) throw error;
  const ids = [...new Set((data ?? []).map((comment) => comment.user_id))];
  const { data: profiles } = ids.length
    ? await supabase.from("profiles").select("user_id, username, avatar_url").in("user_id", ids)
    : { data: [] as { user_id: string; username: string; avatar_url: string | null }[] };
  const byId = new Map((profiles ?? []).map((profile) => [profile.user_id, profile]));
  return (data ?? []).map((comment) => ({
    ...comment,
    username: byId.get(comment.user_id)?.username ?? "Usuário",
    avatar_url: byId.get(comment.user_id)?.avatar_url ?? null,
  }));
}

interface CommentsSheetProps { open: boolean; onOpenChange: (open: boolean) => void; postId: string; postOwnerId?: string }

export const CommentsSheet = ({ open, onOpenChange, postId, postOwnerId }: CommentsSheetProps) => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { isContentHidden, isUserHidden } = useHidden();
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const { data, isLoading, isError } = useQuery({ queryKey: ["post-comments", postId], queryFn: () => fetchComments(postId), enabled: open });

  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: ["post-comments", postId] });
    void queryClient.invalidateQueries({ queryKey: ["feed-posts"] });
  };

  const send = async (event: React.FormEvent) => {
    event.preventDefault();
    const content = text.trim();
    if (!content || sending) return;
    if (!user) { navigate("/auth"); return; }
    setSending(true);
    const { error } = await supabase.from("post_comments").insert({ post_id: postId, user_id: user.id, content });
    setSending(false);
    if (error) { toast.error("Não foi possível comentar nesta publicação."); return; }
    setText("");
    if (postOwnerId) void createNotification({ userId: postOwnerId, type: "comment", postId });
    await refresh();
  };

  const remove = async (id: string) => {
    const { error } = await supabase.from("post_comments").delete().eq("id", id);
    if (error) throw error;
    await refresh();
  };

  const comments = (data ?? []).filter((comment) => !isContentHidden("comment", comment.id) && !isUserHidden(comment.user_id));

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="flex h-[75dvh] flex-col rounded-t-2xl p-0">
        <SheetHeader className="border-b border-border px-4 py-3">
          <SheetTitle className="text-base">Comentários</SheetTitle>
          <SheetDescription className="sr-only">Comentários desta publicação</SheetDescription>
        </SheetHeader>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-2">
          {isLoading ? (
            <div className="flex justify-center py-10"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>
          ) : isError ? (
            <p className="py-10 text-center text-sm text-muted-foreground">Não foi possível carregar os comentários.</p>
          ) : comments.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted-foreground">Nenhum comentário ainda. Seja o primeiro.</p>
          ) : (
            <ul className="space-y-1">
              {comments.map((comment) => (
                <li key={comment.id} className="flex items-start gap-3 py-2">
                  <Avatar className="h-8 w-8">
                    <AvatarImage src={comment.avatar_url || undefined} alt="" />
                    <AvatarFallback className="bg-muted text-xs">{comment.username[0]?.toUpperCase() || "U"}</AvatarFallback>
                  </Avatar>
                  <p className="min-w-0 flex-1 break-words pt-1 text-sm">
                    <span className="font-semibold">{comment.username}</span>{" "}
                    <span className="text-foreground/90">{comment.content}</span>
                  </p>
                  <ContentMenu
                    contentType="comment"
                    contentId={comment.id}
                    ownerId={comment.user_id}
                    ownerName={comment.username}
                    onDelete={comment.user_id === user?.id ? () => remove(comment.id) : undefined}
                    onReported={refresh}
                    onBlocked={refresh}
                    className="-mr-2 -mt-1 shrink-0"
                  />
                </li>
              ))}
            </ul>
          )}
        </div>
        <form onSubmit={send} className="flex items-center gap-2 border-t border-border px-4 py-3 pb-safe">
          <Input
            value={text}
            onChange={(event) => setText(event.target.value)}
            maxLength={COMMENT_MAX}
            aria-label="Escreva um comentário"
            placeholder="Adicione um comentário..."
            className="h-11 flex-1 border-0 bg-muted"
          />
          <Button type="submit" size="icon" aria-label="Enviar comentário" disabled={!text.trim() || sending} className="h-11 w-11 rounded-full">
            {sending ? <Loader2 className="h-5 w-5 animate-spin" /> : <Send className="h-5 w-5" />}
          </Button>
        </form>
      </SheetContent>
    </Sheet>
  );
};
