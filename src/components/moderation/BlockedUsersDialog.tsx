import { useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { useBlockedUsers } from "@/hooks/useBlockedUsers";

export const BlockedUsersDialog = ({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) => {
  const { blocked, isLoading, unblock } = useBlockedUsers();
  const [working, setWorking] = useState<string | null>(null);

  const release = async (userId: string, username: string) => {
    setWorking(userId);
    try {
      await unblock(userId);
      toast.success(`@${username} foi desbloqueado`);
    } catch {
      toast.error("Não foi possível desbloquear. Tente novamente.");
    } finally {
      setWorking(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm rounded-2xl">
        <DialogHeader>
          <DialogTitle>Usuários bloqueados</DialogTitle>
          <DialogDescription>Quem está aqui não aparece para você nem consegue interagir com você.</DialogDescription>
        </DialogHeader>
        {isLoading ? (
          <div className="flex justify-center py-8"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>
        ) : blocked.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">Você não bloqueou ninguém.</p>
        ) : (
          <ul className="max-h-[50dvh] space-y-1 overflow-y-auto">
            {blocked.map((person) => (
              <li key={person.user_id} className="flex min-h-14 items-center gap-3">
                <Avatar className="h-10 w-10">
                  <AvatarImage src={person.avatar_url || undefined} alt="" />
                  <AvatarFallback className="bg-muted">{person.username[0]?.toUpperCase() || "U"}</AvatarFallback>
                </Avatar>
                <span className="min-w-0 flex-1 truncate text-sm font-medium">@{person.username}</span>
                <Button size="sm" variant="outline" className="rounded-xl" disabled={working === person.user_id} onClick={() => release(person.user_id, person.username)}>
                  {working === person.user_id ? <Loader2 className="h-4 w-4 animate-spin" /> : "Desbloquear"}
                </Button>
              </li>
            ))}
          </ul>
        )}
      </DialogContent>
    </Dialog>
  );
};
