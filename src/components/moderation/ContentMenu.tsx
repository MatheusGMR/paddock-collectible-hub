import { useState } from "react";
import { Ban, Flag, MoreHorizontal, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { useAuth } from "@/contexts/AuthContext";
import { useBlockedUsers } from "@/hooks/useBlockedUsers";
import { CONTENT_LABELS, ReportContentType } from "@/lib/moderation";
import { cn } from "@/lib/utils";
import { ReportDialog } from "./ReportDialog";

interface ContentMenuProps {
  contentType: ReportContentType;
  contentId: string;
  ownerId?: string | null;
  ownerName?: string | null;
  /** Apagar o próprio conteúdo; sem ela, o dono não vê o menu. */
  onDelete?: () => Promise<void>;
  onReported?: () => void;
  onBlocked?: () => void;
  className?: string;
  /** Conteúdo próprio a ser usado como gatilho (ex.: balão de mensagem). */
  children?: React.ReactNode;
}

/** Menu "…" de qualquer conteúdo de usuário: denunciar, bloquear o autor ou apagar o que é seu. */
export const ContentMenu = ({ contentType, contentId, ownerId, ownerName, onDelete, onReported, onBlocked, className, children }: ContentMenuProps) => {
  const { user } = useAuth();
  const { block } = useBlockedUsers();
  const [reportOpen, setReportOpen] = useState(false);
  const [confirm, setConfirm] = useState<"block" | "delete" | null>(null);
  const [working, setWorking] = useState(false);

  if (!user) return null;
  const isOwner = !!ownerId && ownerId === user.id;
  if (isOwner && !onDelete) return null;
  const label = CONTENT_LABELS[contentType];

  const run = async () => {
    setWorking(true);
    try {
      if (confirm === "block" && ownerId) {
        await block(ownerId);
        toast.success(`@${ownerName || "usuário"} foi bloqueado`, { description: "Você não verá mais o conteúdo dessa pessoa." });
        onBlocked?.();
      } else if (confirm === "delete" && onDelete) {
        await onDelete();
        toast.success(`${label.charAt(0).toUpperCase()}${label.slice(1)} apagad${contentType === "post" || contentType === "message" ? "a" : "o"}`);
      }
      setConfirm(null);
    } catch {
      toast.error("Não foi possível concluir. Tente novamente.");
    } finally {
      setWorking(false);
    }
  };

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          {children ?? (
            <button type="button" aria-label={`Mais opções d${contentType === "post" || contentType === "message" ? "a" : "o"} ${label}`} className={cn("flex h-11 w-11 items-center justify-center rounded-full text-foreground-secondary transition-colors hover:text-foreground", className)}>
              <MoreHorizontal className="h-5 w-5" />
            </button>
          )}
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-48 rounded-xl" onClick={(event) => event.stopPropagation()}>
          {isOwner ? (
            <DropdownMenuItem className="min-h-11 gap-3 text-destructive focus:text-destructive" onSelect={() => setConfirm("delete")}>
              <Trash2 className="h-4 w-4" /> Apagar
            </DropdownMenuItem>
          ) : (
            <>
              <DropdownMenuItem className="min-h-11 gap-3" onSelect={() => setReportOpen(true)}>
                <Flag className="h-4 w-4" /> Denunciar
              </DropdownMenuItem>
              {ownerId && (
                <DropdownMenuItem className="min-h-11 gap-3 text-destructive focus:text-destructive" onSelect={() => setConfirm("block")}>
                  <Ban className="h-4 w-4" /> Bloquear {ownerName ? `@${ownerName}` : "usuário"}
                </DropdownMenuItem>
              )}
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      <ReportDialog open={reportOpen} onOpenChange={setReportOpen} contentType={contentType} contentId={contentId} ownerName={ownerName} onReported={onReported} />

      <AlertDialog open={confirm !== null} onOpenChange={(open) => { if (!open && !working) setConfirm(null); }}>
        <AlertDialogContent className="max-w-sm rounded-2xl" onClick={(event) => event.stopPropagation()}>
          <AlertDialogHeader>
            <AlertDialogTitle>{confirm === "delete" ? `Apagar ${label}?` : `Bloquear ${ownerName ? `@${ownerName}` : "usuário"}?`}</AlertDialogTitle>
            <AlertDialogDescription>
              {confirm === "delete"
                ? "Essa ação não pode ser desfeita."
                : "Você deixa de ver publicações, comentários, anúncios e mensagens dessa pessoa, e ela não consegue interagir com você. Dá para desbloquear em Configurações."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={working}>Cancelar</AlertDialogCancel>
            <AlertDialogAction disabled={working} onClick={(event) => { event.preventDefault(); void run(); }} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              {confirm === "delete" ? "Apagar" : "Bloquear"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
};
