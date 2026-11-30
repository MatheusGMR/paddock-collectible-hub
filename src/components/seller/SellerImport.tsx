import { useState, useRef, useCallback } from "react";
import {
  Upload,
  FileSpreadsheet,
  Image as ImageIcon,
  Loader2,
  Check,
  X,
  Pencil,
  ChevronDown,
  ChevronUp,
  ShoppingBag,
  AlertCircle,
  FileText,
  Camera,
  Trash2,
  Download,
  Share2,
  Copy,
  Package,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";
import { formatPrice } from "@/data/marketplaceSources";
import { requireListingPhoto } from "@/lib/listingPhoto";
import { isHeicUpload, prepareSellerImportImage, sellerImportImageAccept } from "@/lib/sellerImportImage";
import { buildListingShareText, getListingShareUrl, shareViaWhatsApp } from "@/lib/shareWhatsApp";
import type { InventoryItem } from "@/hooks/useSellerData";

interface BoundingBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface ImportedItem {
  id: string;
  title: string;
  brand: string;
  model: string;
  year?: string;
  manufacturer?: string;
  scale?: string;
  condition?: string;
  color?: string;
  suggestedPrice: number;
  currency: string;
  notes?: string;
  selected: boolean;
  editing: boolean;
  boundingBox?: BoundingBox;
  croppedImageUrl?: string;      // client-side cropped blob URL
  customImageBase64?: string;    // user-uploaded replacement
  uploadedStorageUrl?: string;   // final URL after upload to storage
}

type Phase = "upload" | "processing" | "review" | "publishing" | "published";

// Crop a region from an image using canvas
const cropImageFromSource = (
  sourceDataUrl: string,
  box: BoundingBox
): Promise<string> => {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      const sx = (box.x / 100) * img.naturalWidth;
      const sy = (box.y / 100) * img.naturalHeight;
      const sw = (box.width / 100) * img.naturalWidth;
      const sh = (box.height / 100) * img.naturalHeight;

      const canvas = document.createElement("canvas");
      // Ensure minimum dimensions
      canvas.width = Math.max(Math.round(sw), 1);
      canvas.height = Math.max(Math.round(sh), 1);
      const ctx = canvas.getContext("2d");
      if (!ctx) return reject(new Error("Canvas not supported"));

      ctx.drawImage(
        img,
        Math.round(sx),
        Math.round(sy),
        Math.round(sw),
        Math.round(sh),
        0,
        0,
        canvas.width,
        canvas.height
      );

      resolve(canvas.toDataURL("image/jpeg", 0.85));
    };
    img.onerror = () => reject(new Error("Failed to load image for cropping"));
    img.src = sourceDataUrl;
  });
};

export const SellerImport = ({ onPublished, onViewInventory, storeName }: {
  onPublished?: () => void | Promise<void>;
  onViewInventory?: () => void;
  storeName?: string | null;
}) => {
  const { user } = useAuth();
  const [phase, setPhase] = useState<Phase>("upload");
  const [items, setItems] = useState<ImportedItem[]>([]);
  const [processing, setProcessing] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [expandedItem, setExpandedItem] = useState<string | null>(null);
  const [publishProgress, setPublishProgress] = useState({ current: 0, total: 0 });
  const [sourceImage, setSourceImage] = useState<string | null>(null);
  const [publishedItems, setPublishedItems] = useState<InventoryItem[]>([]);
  const publishLock = useRef(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const itemImageInputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  const readFileAsText = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = reject;
      reader.readAsText(file);
    });
  };

  const cropItemsFromSource = useCallback(
    async (sourceDataUrl: string, rawItems: ImportedItem[]) => {
      const cropped: ImportedItem[] = [];
      for (const item of rawItems) {
        if (item.boundingBox) {
          try {
            const croppedUrl = await cropImageFromSource(sourceDataUrl, item.boundingBox);
            cropped.push({ ...item, croppedImageUrl: croppedUrl });
          } catch (err) {
            console.warn("Crop failed for", item.title, err);
            cropped.push(item);
          }
        } else {
          cropped.push(item);
        }
      }
      return cropped;
    },
    []
  );

  const processContent = useCallback(
    async (type: "csv" | "text" | "image", content: string, sourceDataUrl?: string) => {
      setPhase("processing");
      setProcessing(true);

      try {
        const { data, error } = await supabase.functions.invoke("process-seller-import", {
          body: { type, content },
        });

        if (error) {
          if (error.context instanceof Response) {
            const details = await error.context.json().catch(() => null);
            if (typeof details?.error === "string") throw new Error(details.error);
          }
          throw error;
        }
        if (data?.error) throw new Error(data.error);

        const rawItems = data?.items || [];
        if (rawItems.length === 0) {
          toast.error("Nenhum item identificado no arquivo.");
          setPhase("upload");
          return;
        }

        let mapped: ImportedItem[] = rawItems.map(
          (item: Record<string, unknown>, idx: number) => ({
            id: `import-${Date.now()}-${idx}`,
            title:
              (item.title as string) ||
              `${item.brand || ""} ${item.model || ""}`.trim() ||
              "Item desconhecido",
            brand: (item.brand as string) || "",
            model: (item.model as string) || "",
            year: (item.year as string) || "",
            manufacturer: (item.manufacturer as string) || "",
            scale: (item.scale as string) || "",
            condition: (item.condition as string) || "",
            color: (item.color as string) || "",
            suggestedPrice: Number(item.suggestedPrice) || 0,
            currency: (item.currency as string) || "BRL",
            notes: (item.notes as string) || "",
            selected: true,
            editing: false,
            boundingBox: item.boundingBox as BoundingBox | undefined,
          })
        );

        // If we have a source image, crop individual items
        if (sourceDataUrl && type === "image") {
          setSourceImage(sourceDataUrl);
          mapped = await cropItemsFromSource(sourceDataUrl, mapped);
        }

        setItems(mapped);
        setPhase("review");
        toast.success(`${mapped.length} itens identificados!`);
      } catch (err) {
        console.error("Import error:", err);
        toast.error(err instanceof Error ? err.message : "Erro ao processar o arquivo. Tente novamente.");
        setPhase("upload");
      } finally {
        setProcessing(false);
      }
    },
    [cropItemsFromSource]
  );

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const ext = file.name.split(".").pop()?.toLowerCase();
    const isImage = file.type.startsWith("image/") || isHeicUpload(file);
    const isCsv = ext === "csv" || file.type === "text/csv";
    const isText = ext === "txt" || ext === "tsv";
    const isPdf = ext === "pdf";

    if (isPdf) {
      toast.info("PDFs serão processados como texto. Aguarde...");
      try {
        const text = await readFileAsText(file);
        if (text.length > 100) {
          await processContent("text", text);
        } else {
          toast.error("PDF não pôde ser lido como texto. Tente com uma imagem ou CSV.");
        }
      } catch {
        toast.error("Erro ao ler o PDF. Tente com CSV ou imagem.");
      }
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }

    if (isImage) {
      setPhase("processing");
      setProcessing(true);
      try {
        const { content, original } = await prepareSellerImportImage(file);
        await processContent("image", content, original);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Não foi possível abrir a foto.");
        setPhase("upload");
      } finally {
        setProcessing(false);
        if (fileInputRef.current) fileInputRef.current.value = "";
      }
      return;
    }

    if (isCsv || isText) {
      const text = await readFileAsText(file);
      await processContent("csv", text);
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }

    try {
      const text = await readFileAsText(file);
      if (text.length > 20) {
        await processContent("text", text);
      } else {
        toast.error("Formato não suportado. Use CSV, imagem ou texto.");
      }
    } catch {
      toast.error("Não foi possível ler o arquivo.");
    }

    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhase("processing");
    setProcessing(true);
    try {
      const { content, original } = await prepareSellerImportImage(file);
      await processContent("image", content, original);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Não foi possível abrir a foto.");
      setPhase("upload");
    } finally {
      setProcessing(false);
      if (imageInputRef.current) imageInputRef.current.value = "";
    }
  };

  const handleItemImageUpload = async (itemId: string, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    let base64: string;
    try { base64 = (await prepareSellerImportImage(file)).content; }
    catch (err) {
      toast.error(err instanceof Error ? err.message : "Não foi possível abrir a foto.");
      e.target.value = "";
      return;
    }
    setItems((prev) =>
      prev.map((i) =>
        i.id === itemId
          ? { ...i, customImageBase64: base64, croppedImageUrl: undefined }
          : i
      )
    );
    toast.success("Imagem atualizada!");
  };

  const removeItemImage = (itemId: string) => {
    setItems((prev) =>
      prev.map((i) =>
        i.id === itemId
          ? { ...i, customImageBase64: undefined, croppedImageUrl: undefined }
          : i
      )
    );
  };

  const toggleItem = (id: string) => {
    setItems((prev) =>
      prev.map((i) => (i.id === id ? { ...i, selected: !i.selected } : i))
    );
  };

  const toggleAll = (selected: boolean) => {
    setItems((prev) => prev.map((i) => ({ ...i, selected })));
  };

  const updateItem = (id: string, field: keyof ImportedItem, value: string | number) => {
    setItems((prev) =>
      prev.map((i) => (i.id === id ? { ...i, [field]: value } : i))
    );
  };

  const selectedItems = items.filter((i) => i.selected);

  const uploadImageToStorage = async (
    dataUrl: string,
    userId: string,
    index: number
  ): Promise<string | null> => {
    try {
      const res = await fetch(dataUrl);
      const blob = await res.blob();
      const fileName = `${userId}/import-${Date.now()}-${index}.jpg`;

      const { error } = await supabase.storage
        .from("collection-images")
        .upload(fileName, blob, { contentType: "image/jpeg", upsert: true });

      if (error) {
        console.error("Storage upload error:", error);
        return null;
      }

      const { data: urlData } = supabase.storage
        .from("collection-images")
        .getPublicUrl(fileName);

      return urlData?.publicUrl || null;
    } catch (err) {
      console.error("Upload error:", err);
      return null;
    }
  };

  const publishItems = async () => {
    if (!user || selectedItems.length === 0 || publishLock.current) return;
    if (selectedItems.some(item => !item.customImageBase64 && !item.croppedImageUrl)) {
      toast.error("Adicione a foto real de cada colecionável selecionado antes de publicar.");
      return;
    }
    publishLock.current = true;
    setPhase("publishing");
    setPublishing(true);
    setPublishProgress({ current: 0, total: selectedItems.length });

    const confirmed: InventoryItem[] = [];
    const confirmedIds = new Set<string>();

    for (let idx = 0; idx < selectedItems.length; idx++) {
      const item = selectedItems[idx];
      setPublishProgress({ current: idx + 1, total: selectedItems.length });

      try {
        // 1. Upload image if available
        let imageUrl: string | null = null;
        const imageSource = item.customImageBase64 || item.croppedImageUrl;
        if (imageSource) {
          imageUrl = await uploadImageToStorage(imageSource, user.id, idx);
        }

        // A failed upload never becomes a public announcement with a text tile.
        imageUrl = await requireListingPhoto(imageUrl);

        // 2. Create item in items table
        const { data: itemData, error: itemError } = await supabase
          .from("items")
          .insert({
            real_car_brand: item.brand || "N/A",
            real_car_model: item.model || "N/A",
            real_car_year: item.year || null,
            collectible_manufacturer: item.manufacturer || null,
            collectible_scale: item.scale || null,
            collectible_condition: item.condition || null,
            collectible_color: item.color || null,
            collectible_notes: item.notes || null,
          })
          .select("id")
          .single();

        if (itemError) {
          console.error("Item insert error:", itemError);
          continue;
        }

        // 3. Create listing
        const { data: listingData, error: listingError } = await supabase.from("listings").insert({
          user_id: user.id,
          item_id: itemData.id,
          title: item.title,
          description: [
            item.manufacturer && `Fabricante: ${item.manufacturer}`,
            item.scale && `Escala: ${item.scale}`,
            item.condition && `Condição: ${item.condition}`,
            item.color && `Cor: ${item.color}`,
            item.year && `Ano: ${item.year}`,
            item.notes,
          ]
            .filter(Boolean)
            .join("\n"),
          price: item.suggestedPrice,
          currency: item.currency,
          image_url: imageUrl,
          source: "paddock",
          source_name: storeName || "Paddock",
          source_country: "BR",
          status: "active",
        }).select("id,title,price,currency,image_url,description,source,source_name,created_at,status").single();

        if (listingError || !listingData) {
          console.error("Listing insert error:", listingError);
          continue;
        }

        confirmed.push(listingData);
        confirmedIds.add(item.id);
      } catch (err) {
        console.error("Publish error for item:", item.title, err);
      }
    }

    setPublishing(false);
    publishLock.current = false;

    if (confirmed.length > 0) {
      setPublishedItems(previous => [...previous, ...confirmed]);
      setItems(previous => previous.filter(item => !confirmedIds.has(item.id)));
      setPhase("published");
      toast.success(confirmed.length === 1 ? "Anúncio publicado e ativo no estoque!" : `${confirmed.length} anúncios publicados e ativos no estoque!`);
      try { await onPublished?.(); }
      catch { toast.error("Os anúncios foram publicados, mas o estoque não atualizou. Abra o estoque novamente."); }
    } else {
      toast.error("Nenhum anúncio pôde ser publicado.");
      setPhase("review");
    }
  };

  const copyText = async (text: string) => {
    try { await navigator.clipboard.writeText(text); toast.success("Links copiados!"); }
    catch { toast.error("Não foi possível copiar. Use o botão do WhatsApp de cada anúncio."); }
  };

  const getItemImage = (item: ImportedItem): string | null => {
    return item.customImageBase64 || item.croppedImageUrl || null;
  };

  if (phase === "published") {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold text-foreground">Estoque publicado</h2>
            <p className="text-sm text-muted-foreground mt-1">{publishedItems.length} {publishedItems.length === 1 ? "anúncio ativo" : "anúncios ativos"}</p>
          </div>
          {onViewInventory && <Button variant="outline" onClick={onViewInventory} className="gap-2"><Package className="h-4 w-4" />Ver estoque</Button>}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" className="gap-2" onClick={() => void copyText(publishedItems.map(item => `${item.title}\n${getListingShareUrl(item.id)}`).join("\n\n"))}><Copy className="h-4 w-4" />Copiar links separados</Button>
          <Button variant="ghost" onClick={() => { setPublishedItems([]); setPhase(items.length ? "review" : "upload"); }}>{items.length ? `Revisar ${items.length} itens restantes` : "Importar mais itens"}</Button>
        </div>
        {publishedItems.map(item => (
          <div key={item.id} className="grid grid-cols-[5rem_minmax(0,1fr)] sm:grid-cols-[5rem_minmax(0,1fr)_auto] items-center gap-3 border-b border-border pb-4">
            <img src={item.image_url} alt={item.title} className="h-16 w-20 rounded-md object-contain bg-muted" />
            <div className="flex-1 min-w-0">
              <p className="font-medium text-foreground break-words">{item.title}</p>
              <p className="text-sm text-muted-foreground">{formatPrice(item.price, item.currency)}</p>
              <Badge variant="secondary" className="mt-1">Ativo</Badge>
            </div>
            <div className="col-span-2 sm:col-span-1 flex justify-end gap-2">
              <Button variant="outline" size="icon" title={`Copiar link de ${item.title}`} onClick={() => void copyText(getListingShareUrl(item.id))}><Copy className="h-4 w-4" /></Button>
              <Button variant="outline" className="gap-2" onClick={() => void shareViaWhatsApp(buildListingShareText(item))}><Share2 className="h-4 w-4" />WhatsApp</Button>
            </div>
          </div>
        ))}
      </div>
    );
  }

  // ====== UPLOAD PHASE ======
  if (phase === "upload") {
    return (
      <div className="space-y-6">
        <div>
          <h2 className="text-xl font-bold text-foreground">Importar Inventário</h2>
          <p className="text-sm text-muted-foreground mt-1">
            Carregue seu estoque via planilha, CSV, imagem ou foto do catálogo
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Card
            className="border-border hover:border-primary/40 transition-colors cursor-pointer group"
            onClick={() => fileInputRef.current?.click()}
          >
            <CardContent className="p-6 flex flex-col items-center gap-4 text-center">
              <div className="h-14 w-14 rounded-full bg-primary/10 flex items-center justify-center group-hover:bg-primary/20 transition-colors">
                <FileSpreadsheet className="h-7 w-7 text-primary" />
              </div>
              <div>
                <h3 className="font-semibold text-foreground">Planilha / CSV</h3>
                <p className="text-xs text-muted-foreground mt-1">Formatos: .csv, .tsv, .txt</p>
              </div>
            </CardContent>
          </Card>

          <Card
            className="border-border hover:border-primary/40 transition-colors cursor-pointer group"
            onClick={() => imageInputRef.current?.click()}
          >
            <CardContent className="p-6 flex flex-col items-center gap-4 text-center">
              <div className="h-14 w-14 rounded-full bg-primary/10 flex items-center justify-center group-hover:bg-primary/20 transition-colors">
                <ImageIcon className="h-7 w-7 text-primary" />
              </div>
              <div>
                <h3 className="font-semibold text-foreground">Imagem / Foto</h3>
                <p className="text-xs text-muted-foreground mt-1">
                  Foto de catálogo, lista ou etiquetas
                </p>
              </div>
            </CardContent>
          </Card>

          <Card
            className="border-border hover:border-primary/40 transition-colors cursor-pointer group"
            onClick={() => fileInputRef.current?.click()}
          >
            <CardContent className="p-6 flex flex-col items-center gap-4 text-center">
              <div className="h-14 w-14 rounded-full bg-primary/10 flex items-center justify-center group-hover:bg-primary/20 transition-colors">
                <FileText className="h-7 w-7 text-primary" />
              </div>
              <div>
                <h3 className="font-semibold text-foreground">PDF / Texto</h3>
                <p className="text-xs text-muted-foreground mt-1">Documento com lista de itens</p>
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="flex justify-center">
          <Button
            variant="outline"
            size="sm"
            className="gap-2 text-muted-foreground"
            onClick={() => {
              const headers = "titulo,marca,modelo,ano,fabricante,escala,condicao,cor,preco,moeda,observacoes";
              const example = "Ferrari F40 1992,Ferrari,F40,1992,Bburago,1/18,Mint,Vermelha,350,BRL,Com caixa original";
              const csv = `${headers}\n${example}\n`;
              const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" });
              const url = URL.createObjectURL(blob);
              const a = document.createElement("a");
              a.href = url;
              a.download = "modelo-importacao-paddock.csv";
              a.click();
              URL.revokeObjectURL(url);
              toast.success("Modelo baixado!");
            }}
          >
            <Download className="h-4 w-4" />
            Baixar modelo CSV
          </Button>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept=".csv,.tsv,.txt,.pdf,text/*,image/*,.heic,.heif"
          className="hidden"
          onChange={handleFileUpload}
        />
        <input
          ref={imageInputRef}
          type="file"
          accept={sellerImportImageAccept}
          className="hidden"
          onChange={handleImageUpload}
        />

        <Card className="border-dashed border-2 border-border bg-muted/30">
          <CardContent className="p-8 flex flex-col items-center gap-3 text-center">
            <Upload className="h-10 w-10 text-muted-foreground/50" />
            <p className="text-sm text-muted-foreground">Ou arraste um arquivo aqui</p>
            <p className="text-xs text-muted-foreground/70">
              O sistema identifica automaticamente marca, modelo, escala, recorta fotos individuais e sugere preços
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  // ====== PROCESSING PHASE ======
  if (phase === "processing") {
    return (
      <div className="flex flex-col items-center justify-center py-20 gap-6">
        <Loader2 className="h-12 w-12 animate-spin text-primary" />
        <div className="text-center">
          <h2 className="text-lg font-bold text-foreground">Processando inventário...</h2>
          <p className="text-sm text-muted-foreground mt-1">
            A IA está identificando e recortando cada item do seu arquivo
          </p>
        </div>
      </div>
    );
  }

  // ====== PUBLISHING PHASE ======
  if (phase === "publishing") {
    return (
      <div className="flex flex-col items-center justify-center py-20 gap-6">
        <Loader2 className="h-12 w-12 animate-spin text-primary" />
        <div className="text-center">
          <h2 className="text-lg font-bold text-foreground">Publicando anúncios...</h2>
          <p className="text-sm text-muted-foreground mt-1">
            {publishProgress.current} de {publishProgress.total} itens
          </p>
          <div className="w-48 h-1.5 bg-muted rounded-full mt-3 overflow-hidden">
            <div
              className="h-full bg-primary rounded-full transition-all duration-300"
              style={{
                width: `${
                  publishProgress.total > 0
                    ? (publishProgress.current / publishProgress.total) * 100
                    : 0
                }%`,
              }}
            />
          </div>
        </div>
      </div>
    );
  }

  // ====== REVIEW PHASE ======
  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold text-foreground">Revisar Itens</h2>
          <p className="text-sm text-muted-foreground mt-1">
            {selectedItems.length} de {items.length} selecionados para publicação
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setItems([]);
              setSourceImage(null);
              setPhase("upload");
            }}
          >
            <X className="h-4 w-4 mr-1" /> Cancelar
          </Button>
          <Button
            size="sm"
            disabled={selectedItems.length === 0 || publishing}
            onClick={publishItems}
            className="gap-2"
          >
            <ShoppingBag className="h-4 w-4" />
            Publicar {selectedItems.length} {selectedItems.length === 1 ? "anúncio" : "anúncios"}
          </Button>
        </div>
      </div>

      {/* Select All */}
      <div className="flex items-center gap-3 px-1">
        <Checkbox
          checked={items.every((i) => i.selected)}
          onCheckedChange={(v) => toggleAll(!!v)}
        />
        <span className="text-sm text-muted-foreground">Selecionar todos</span>
      </div>

      {/* Items List */}
      <div className="space-y-3">
        <AnimatePresence>
          {items.map((item, idx) => {
            const itemImage = getItemImage(item);

            return (
              <motion.div
                key={item.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: idx * 0.02 }}
              >
                <Card
                  className={`border-border transition-colors ${
                    item.selected ? "bg-card" : "bg-muted/30 opacity-60"
                  }`}
                >
                  <CardContent className="p-4">
                    {/* Main row */}
                    <div className="flex items-center gap-3">
                      <Checkbox
                        checked={item.selected}
                        onCheckedChange={() => toggleItem(item.id)}
                      />

                      {/* Item thumbnail */}
                      <div className="relative h-14 w-14 rounded-lg overflow-hidden bg-muted shrink-0 group/img">
                        {itemImage ? (
                          <img
                            src={itemImage}
                            alt={item.title}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div className="h-full w-full flex items-center justify-center">
                            <ImageIcon className="h-5 w-5 text-muted-foreground/40" />
                          </div>
                        )}
                        {/* Overlay for image actions */}
                        <div className="absolute inset-0 bg-black/50 opacity-0 group-hover/img:opacity-100 transition-opacity flex items-center justify-center gap-1">
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              itemImageInputRefs.current[item.id]?.click();
                            }}
                            className="p-1 rounded bg-white/20 hover:bg-white/30"
                            title="Trocar imagem"
                          >
                            <Camera className="h-3.5 w-3.5 text-white" />
                          </button>
                          {itemImage && (
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                removeItemImage(item.id);
                              }}
                              className="p-1 rounded bg-white/20 hover:bg-white/30"
                              title="Remover imagem"
                            >
                              <Trash2 className="h-3.5 w-3.5 text-white" />
                            </button>
                          )}
                        </div>
                        <input
                          ref={(el) => {
                            itemImageInputRefs.current[item.id] = el;
                          }}
                          type="file"
                          accept={sellerImportImageAccept}
                          className="hidden"
                          onChange={(e) => handleItemImageUpload(item.id, e)}
                        />
                      </div>

                      <div className="flex-1 min-w-0">
                        <p className="font-medium text-foreground text-sm truncate">
                          {item.title}
                        </p>
                        <div className="flex flex-wrap gap-1.5 mt-1">
                          {item.manufacturer && (
                            <Badge variant="outline" className="text-xs">
                              {item.manufacturer}
                            </Badge>
                          )}
                          {item.scale && (
                            <Badge variant="outline" className="text-xs">
                              {item.scale}
                            </Badge>
                          )}
                          {item.color && (
                            <Badge variant="outline" className="text-xs">
                              {item.color}
                            </Badge>
                          )}
                        </div>
                      </div>

                      {/* Price */}
                      <div className="text-right shrink-0">
                        <p className="font-bold text-foreground">
                          {formatPrice(item.suggestedPrice, item.currency)}
                        </p>
                        <p className="text-xs text-muted-foreground">sugerido</p>
                      </div>

                      {/* Expand/Collapse */}
                      <button
                        aria-label={`Editar ${item.title}`}
                        onClick={() =>
                          setExpandedItem(expandedItem === item.id ? null : item.id)
                        }
                        className="p-1.5 rounded-md hover:bg-muted transition-colors text-muted-foreground"
                      >
                        {expandedItem === item.id ? (
                          <ChevronUp className="h-4 w-4" />
                        ) : (
                          <ChevronDown className="h-4 w-4" />
                        )}
                      </button>
                    </div>

                    {/* Expanded edit area */}
                    <AnimatePresence>
                      {expandedItem === item.id && (
                        <motion.div
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: "auto", opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          className="overflow-hidden"
                        >
                          {/* Image section */}
                          <div className="mt-4 pt-4 border-t border-border">
                            <label className="text-xs text-muted-foreground font-medium mb-2 block">
                              Imagem do Anúncio
                            </label>
                            <div className="flex items-start gap-4">
                              <div className="relative h-28 w-28 rounded-xl overflow-hidden bg-muted shrink-0 border border-border">
                                {itemImage ? (
                                  <img
                                    src={itemImage}
                                    alt={item.title}
                                    className="h-full w-full object-cover"
                                  />
                                ) : (
                                  <div className="h-full w-full flex flex-col items-center justify-center gap-1">
                                    <ImageIcon className="h-6 w-6 text-muted-foreground/40" />
                                    <span className="text-[10px] text-muted-foreground/50">
                                      Sem foto
                                    </span>
                                  </div>
                                )}
                              </div>
                              <div className="flex flex-col gap-2">
                                <Button
                                  variant="outline"
                                  size="sm"
                                  className="gap-2 text-xs"
                                  onClick={() => itemImageInputRefs.current[item.id]?.click()}
                                >
                                  <Camera className="h-3.5 w-3.5" />
                                  {itemImage ? "Trocar Imagem" : "Adicionar Imagem"}
                                </Button>
                                {itemImage && (
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    className="gap-2 text-xs text-destructive hover:text-destructive"
                                    onClick={() => removeItemImage(item.id)}
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                    Remover
                                  </Button>
                                )}
                                {item.croppedImageUrl && !item.customImageBase64 && (
                                  <p className="text-[10px] text-muted-foreground">
                                    ✨ Recortada automaticamente pela IA
                                  </p>
                                )}
                              </div>
                            </div>
                          </div>

                          {/* Fields grid */}
                          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mt-4">
                            <div>
                              <label className="text-xs text-muted-foreground">Título</label>
                              <Input
                                value={item.title}
                                onChange={(e) => updateItem(item.id, "title", e.target.value)}
                                className="mt-1 h-8 text-sm"
                              />
                            </div>
                            <div>
                              <label className="text-xs text-muted-foreground">Marca</label>
                              <Input
                                value={item.brand}
                                onChange={(e) => updateItem(item.id, "brand", e.target.value)}
                                className="mt-1 h-8 text-sm"
                              />
                            </div>
                            <div>
                              <label className="text-xs text-muted-foreground">Modelo</label>
                              <Input
                                value={item.model}
                                onChange={(e) => updateItem(item.id, "model", e.target.value)}
                                className="mt-1 h-8 text-sm"
                              />
                            </div>
                            <div>
                              <label className="text-xs text-muted-foreground">Fabricante</label>
                              <Input
                                value={item.manufacturer || ""}
                                onChange={(e) =>
                                  updateItem(item.id, "manufacturer", e.target.value)
                                }
                                className="mt-1 h-8 text-sm"
                              />
                            </div>
                            <div>
                              <label className="text-xs text-muted-foreground">Escala</label>
                              <Input
                                value={item.scale || ""}
                                onChange={(e) => updateItem(item.id, "scale", e.target.value)}
                                className="mt-1 h-8 text-sm"
                              />
                            </div>
                            <div>
                              <label className="text-xs text-muted-foreground">Preço (R$)</label>
                              <Input
                                type="number"
                                value={item.suggestedPrice}
                                onChange={(e) =>
                                  updateItem(
                                    item.id,
                                    "suggestedPrice",
                                    parseFloat(e.target.value) || 0
                                  )
                                }
                                className="mt-1 h-8 text-sm"
                              />
                            </div>
                            <div>
                              <label className="text-xs text-muted-foreground">Cor</label>
                              <Input
                                value={item.color || ""}
                                onChange={(e) => updateItem(item.id, "color", e.target.value)}
                                className="mt-1 h-8 text-sm"
                              />
                            </div>
                            <div>
                              <label className="text-xs text-muted-foreground">Condição</label>
                              <Input
                                value={item.condition || ""}
                                onChange={(e) =>
                                  updateItem(item.id, "condition", e.target.value)
                                }
                                className="mt-1 h-8 text-sm"
                              />
                            </div>
                            <div>
                              <label className="text-xs text-muted-foreground">Ano</label>
                              <Input
                                value={item.year || ""}
                                onChange={(e) => updateItem(item.id, "year", e.target.value)}
                                className="mt-1 h-8 text-sm"
                              />
                            </div>
                          </div>
                          {item.notes && (
                            <p className="text-xs text-muted-foreground mt-3 italic">
                              💡 {item.notes}
                            </p>
                          )}
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </CardContent>
                </Card>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>

      {/* Bottom action bar */}
      {selectedItems.length > 0 && (
        <div className="sticky bottom-4 flex justify-center">
          <Button
            size="lg"
            onClick={publishItems}
            disabled={publishing}
            className="gap-2 shadow-lg"
          >
            <ShoppingBag className="h-5 w-5" />
            Publicar {selectedItems.length}{" "}
            {selectedItems.length === 1 ? "anúncio" : "anúncios"}
          </Button>
        </div>
      )}
    </div>
  );
};
