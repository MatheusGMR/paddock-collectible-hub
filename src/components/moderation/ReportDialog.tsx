import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { CONTENT_LABELS, REPORT_DETAILS_MAX, REPORT_REASONS, ReportContentType, ReportReason, reportError, submitReport } from "@/lib/moderation";

interface ReportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  contentType: ReportContentType;
  contentId: string;
  ownerName?: string | null;
  /** Chamado depois que a denúncia foi registrada e o conteúdo ocultado. */
  onReported?: () => void;
}

export const ReportDialog = ({ open, onOpenChange, contentType, contentId, ownerName, onReported }: ReportDialogProps) => {
  const queryClient = useQueryClient();
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [details, setDetails] = useState("");
  const [block, setBlock] = useState(contentType === "profile");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) { setReason(null); setDetails(""); setBlock(contentType === "profile"); setError(null); }
  }, [open, contentType]);

  const send = async () => {
    const problem = reportError(reason, details);
    setError(problem);
    if (problem || !reason) return;
    setSending(true);
    try {
      await submitReport({ type: contentType, id: contentId, reason, details, block });
      onOpenChange(false);
      toast.success("Denúncia enviada", { description: "Vamos analisar em até 24 horas. Você não verá mais este conteúdo." });
      onReported?.();
      void queryClient.invalidateQueries();
    } catch {
      setError("Não foi possível enviar a denúncia. Tente novamente.");
    } finally {
      setSending(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!sending) onOpenChange(next); }}>
      <DialogContent className="max-w-sm rounded-2xl" onClick={(event) => event.stopPropagation()}>
        <DialogHeader>
          <DialogTitle>Denunciar {CONTENT_LABELS[contentType]}</DialogTitle>
          <DialogDescription>Conte o motivo. A denúncia é anônima para quem publicou.</DialogDescription>
        </DialogHeader>
        <RadioGroup value={reason ?? ""} onValueChange={(value) => { setReason(value as ReportReason); setError(null); }} className="gap-1">
          {REPORT_REASONS.map((item) => (
            <Label key={item.value} htmlFor={`report-${item.value}`} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl px-2 text-sm font-normal hover:bg-muted/60">
              <RadioGroupItem id={`report-${item.value}`} value={item.value} />
              {item.label}
            </Label>
          ))}
        </RadioGroup>
        <Textarea
          value={details}
          onChange={(event) => { setDetails(event.target.value); setError(null); }}
          maxLength={REPORT_DETAILS_MAX}
          rows={3}
          aria-label="Detalhes da denúncia"
          placeholder={reason === "other" ? "Descreva o problema" : "Detalhes (opcional)"}
          className="resize-none rounded-xl bg-muted border-0"
        />
        {ownerName && (
          <Label htmlFor="report-block" className="flex min-h-11 cursor-pointer items-center gap-3 text-sm font-normal">
            <Checkbox id="report-block" checked={block} onCheckedChange={(value) => setBlock(value === true)} />
            Também bloquear @{ownerName}
          </Label>
        )}
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <DialogFooter className="gap-2">
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={sending}>Cancelar</Button>
          <Button onClick={send} disabled={sending} className="rounded-xl">
            {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : "Enviar denúncia"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
