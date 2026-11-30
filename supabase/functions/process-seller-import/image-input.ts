export const invalidImageMessage = "Não foi possível abrir esta foto. Exporte em JPG ou PNG e tente novamente.";

/** Detect actual bytes rather than trusting the upload's MIME label. */
export function normalizeImportImage(content: string): string {
  const base64 = (content.startsWith("data:") ? content.split(",")[1] : content)?.replace(/\s/g, "");
  if (!base64 || !/^[A-Za-z0-9+/]+={0,2}$/.test(base64) || base64.length % 4 === 1) throw new Error(invalidImageMessage);
  let bytes: string;
  try { bytes = atob(base64.slice(0, 48)); } catch { throw new Error(invalidImageMessage); }
  let mime: string | undefined;
  if (bytes.startsWith("\xff\xd8\xff")) mime = "image/jpeg";
  else if (bytes.startsWith("\x89PNG\r\n\x1a\n")) mime = "image/png";
  else if (bytes.startsWith("GIF87a") || bytes.startsWith("GIF89a")) mime = "image/gif";
  else if (bytes.startsWith("RIFF") && bytes.slice(8, 12) === "WEBP") mime = "image/webp";
  if (!mime) throw new Error(invalidImageMessage);
  return `data:${mime};base64,${base64}`;
}