import { mkdir, readFile, writeFile, rm } from "node:fs/promises";
import { resolve, dirname } from "node:path";
import { catalogEntries, renderCatalog, catalogOrigin, type PublicListing } from "../src/lib/publicCatalog";

const snapshotPath = resolve("data/public-catalog.json");
const manifestPath = resolve("data/catalog-manifest.json");
interface Snapshot { updatedAt: string; listings: PublicListing[] }

export async function generateCatalog(env?: Record<string, string>) {
  let snapshot: Snapshot | undefined;
  if (env?.VITE_SUPABASE_URL && env.VITE_SUPABASE_PUBLISHABLE_KEY) {
    const url = new URL("/rest/v1/listings", env.VITE_SUPABASE_URL);
    url.searchParams.set("select", "id,title,description,price,currency,image_url,status,items(real_car_brand,real_car_model,collectible_manufacturer,collectible_scale,collectible_condition)");
    url.searchParams.set("status", "eq.active");
    url.searchParams.set("currency", "eq.BRL");
    url.searchParams.set("order", "created_at.desc,id.asc");
    try {
      const listings: PublicListing[] = [];
      for (let offset = 0; ; offset += 500) {
        url.searchParams.set("offset", String(offset)); url.searchParams.set("limit", "500");
        const response = await fetch(url, { headers: { apikey: env.VITE_SUPABASE_PUBLISHABLE_KEY }, signal: AbortSignal.timeout(15000) });
        if (!response.ok) throw new Error("Public catalog unavailable");
        const batch = await response.json() as PublicListing[];
        if (!Array.isArray(batch)) throw new Error("Invalid public catalog");
        listings.push(...batch);
        if (batch.length < 500) break;
      }
      snapshot = { updatedAt: new Date().toISOString(), listings };
      await mkdir(dirname(snapshotPath), { recursive: true });
      await writeFile(snapshotPath, JSON.stringify(snapshot, null, 2) + "\n");
    } catch {
      console.warn("Catálogo: consulta indisponível; utilizando último catálogo público salvo.");
    }
  }
  snapshot ??= JSON.parse(await readFile(snapshotPath, "utf8")) as Snapshot;
  const pages = renderCatalog(catalogEntries(snapshot.listings), snapshot.updatedAt);
  let previous: string[] = [];
  try { previous = JSON.parse(await readFile(manifestPath, "utf8")); } catch { /* First generation */ }
  for (const path of previous) {
    if (!pages.has(path) && /^\/miniaturas(?:\.html|\/[a-z0-9/-]+\.html)$/.test(path)) await rm(resolve("public", path.slice(1)), { force: true });
  }
  for (const [path, html] of pages) {
    const destination = resolve("public", path.slice(1));
    await mkdir(dirname(destination), { recursive: true });
    await writeFile(destination, html);
  }
  const sitemapPath = resolve("public/sitemap.xml");
  // Preserve existing non-catalog URLs and replace only generated catalog entries.
  const existing = (await readFile(sitemapPath, "utf8")).replace(/\s*<url>\s*<loc>https:\/\/paddockonline\.com\/miniaturas(?:\.html|\/[^<]*)<\/loc>[\s\S]*?<\/url>/g, "");
  const urls = [...pages.keys()].map(path => `  <url><loc>${catalogOrigin}${path}</loc><lastmod>${snapshot.updatedAt.slice(0, 10)}</lastmod><changefreq>weekly</changefreq></url>`).join("\n");
  await writeFile(sitemapPath, existing.replace("</urlset>", `${urls}\n</urlset>`));
  await writeFile(manifestPath, JSON.stringify([...pages.keys()], null, 2) + "\n");
  console.info(`Catálogo público: ${pages.size} páginas geradas.`);
}