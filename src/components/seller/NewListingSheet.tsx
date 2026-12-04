import { useState } from "react";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { Loader2, Plus, ImagePlus, CheckCircle2, Share2, ExternalLink } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { hasListingPhoto, requireListingPhoto } from "@/lib/listingPhoto";
import { convertHeicUpload, imageUploadAccept } from "@/lib/heicUpload";
import { shareListingViaWhatsApp } from "@/lib/shareWhatsApp";
import { useNavigate } from "react-router-dom";

interface NewListingSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: () => void;
  storeName?: string | null;
}

export const NewListingSheet = ({ open, onOpenChange, onCreated, storeName }: NewListingSheetProps) => {
  const { toast } = useToast();
  const { user } = useAuth();
  const [title, setTitle] = useState("");
  const [price, setPrice] = useState("");
  const [description, setDescription] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [published, setPublished] = useState<{ id: string; title: string; price: number; currency: string; image_url: string } | null>(null);
  const navigate = useNavigate();

  const reset = () => {
    setTitle("");
    setPrice("");
    setDescription("");
    setImageUrl("");
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;

    setUploading(true);
    try {
      const photo = await convertHeicUpload(file);
      const ext = photo.name.split(".").pop() || "jpg";
      const path = `${user.id}/${Date.now()}.${ext}`;
      const { error: uploadError } = await supabase.storage
        .from("collection-images")
        .upload(path, photo, { upsert: true });

      if (uploadError) throw uploadError;

      const { data: urlData } = supabase.storage.from("collection-images").getPublicUrl(path);
      setImageUrl(urlData.publicUrl);
      toast({ title: "Foto adicionada!" });
    } catch {
      toast({ title: "Erro ao enviar imagem", variant: "destructive" });
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  };

  const handleCreate = async () => {
    if (!user) {
      toast({ title: "Faça login para anunciar", variant: "destructive" });
      return;
    }
    const parsedPrice = parseFloat(price.replace(",", "."));
    if (!title.trim() || !imageUrl || !Number.isFinite(parsedPrice) || parsedPrice <= 0) {
      toast({ title: "Preencha foto, título e preço válido", variant: "destructive" });
      return;
    }

    setSaving(true);
    try {
      const photoUrl = await requireListingPhoto(imageUrl);
      const { data, error } = await supabase.from("listings").insert({
        user_id: user.id,
        title: title.trim(),
        description: description.trim() || null,
        price: parsedPrice,
        currency: "BRL",
        image_url: photoUrl,
        source: "paddock",
        source_name: storeName || "Paddock",
        source_country: "BR",
        status: "active",
      }).select("id,title,price,currency,image_url").single();

      if (error) throw error;
      if (!data) throw new Error("Não foi possível confirmar a publicação. Tente novamente.");

      toast({ title: "Anúncio publicado!" });
      setPublished(data);
      reset();
      onCreated();
    } catch (err: any) {
      toast({
        title: "Erro ao publicar anúncio",
        description: err?.message,
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet open={open} onOpenChange={(o) => { if (!saving && !uploading) { onOpenChange(o); if (!o) setPublished(null); } }}>
      <SheetContent className="overflow-y-auto">
        <SheetHeader>
          <SheetTitle>{published ? "Anúncio publicado" : "Novo Anúncio"}</SheetTitle>
          <SheetDescription className="sr-only">{published ? "Colecionável ativo na loja" : "Foto, título e preço do colecionável"}</SheetDescription>
        </SheetHeader>

        {published ? <div className="mt-6 space-y-5">
          <img src={published.image_url} alt={published.title} className="aspect-[4/3] w-full rounded-xl bg-muted object-contain" />
          <div className="space-y-2"><p className="flex items-center gap-2 text-sm text-primary"><CheckCircle2 className="h-4 w-4" />Ativo no estoque e na vitrine</p><h3 className="text-lg font-semibold break-words">{published.title}</h3><p className="text-lg font-semibold">{new Intl.NumberFormat("pt-BR", { style: "currency", currency: published.currency }).format(published.price)}</p></div>
          <Button className="w-full gap-2" onClick={() => void shareListingViaWhatsApp(published)}><Share2 className="h-4 w-4" />Compartilhar no WhatsApp</Button>
          <Button variant="outline" className="w-full gap-2" onClick={() => { onOpenChange(false); setPublished(null); navigate(`/listing/${published.id}`); }}><ExternalLink className="h-4 w-4" />Ver anúncio</Button>
          <Button variant="ghost" className="w-full gap-2" onClick={() => setPublished(null)}><Plus className="h-4 w-4" />Anunciar outro colecionável</Button>
        </div> : <div className="space-y-5 mt-6">
          <div className="space-y-2">
            <Label>Foto do colecionável</Label>
            <label className="relative flex h-48 w-full cursor-pointer items-center justify-center overflow-hidden rounded-lg border border-dashed border-border bg-muted/30">
              {imageUrl ? (
                <img src={imageUrl} alt={title || "Novo anúncio"} className="h-full w-full object-contain" />
              ) : uploading ? (
                <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
              ) : (
                <span className="flex flex-col items-center gap-2 text-sm text-muted-foreground">
                  <ImagePlus className="h-6 w-6" />
                  Adicionar foto
                </span>
              )}
              <input
                type="file"
                accept={imageUploadAccept}
                className="hidden"
                onChange={handleImageUpload}
                disabled={uploading || saving}
              />
            </label>
          </div>

          <div className="space-y-2">
            <Label htmlFor="new-title">Título</Label>
            <Input
              id="new-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ex: Hot Wheels Porsche 911 GT3 1/64"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="new-price">Preço (BRL)</Label>
            <Input
              id="new-price"
              type="number"
              inputMode="decimal"
              step="0.01"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              placeholder="0,00"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="new-desc">Descrição (opcional)</Label>
            <Textarea
              id="new-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
              placeholder="Estado, série, embalagem..."
            />
          </div>

          <Button
            onClick={handleCreate}
            disabled={saving || uploading || !title || !price || !hasListingPhoto({ image_url: imageUrl })}
            className="w-full gap-2"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
            Publicar anúncio
          </Button>
        </div>}
      </SheetContent>
    </Sheet>
  );
};
