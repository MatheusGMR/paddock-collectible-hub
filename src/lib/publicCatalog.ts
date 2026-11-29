export interface PublicListing {
  id: string;
  title: string;
  description: string | null;
  price: number;
  currency: string;
  image_url: string;
  status: string;
  items: {
    real_car_brand: string;
    real_car_model: string;
    collectible_manufacturer: string | null;
    collectible_scale: string | null;
    collectible_condition: string | null;
  } | null;
}

export interface CatalogEntry extends PublicListing {
  brand: string;
  model: string;
  photo: string | null;
  brandPath: string;
  modelPath: string;
}

export const catalogOrigin = "https://paddockonline.com";
export const catalogPath = "/miniaturas.html";
export const escapeHtml = (value: unknown) => String(value ?? "").replace(/[&<>"']/g, character => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[character] ?? character));
export const slug = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const meaningful = (value: string | null | undefined) => Boolean(value?.trim() && !/^(n\/a|unknown|desconhecid[oa]|não identificado)$/i.test(value.trim()));

export function realPhoto(url: string): string | null {
  try {
    const parsed = new URL(url);
    // Only existing Paddock uploads: never publish placeholder or unrelated stock images.
    return parsed.protocol === "https:" && parsed.hostname.endsWith(".supabase.co") && parsed.pathname.startsWith("/storage/v1/object/public/collection-images/") ? parsed.href : null;
  } catch { return null; }
}

export function catalogEntries(listings: PublicListing[]): CatalogEntry[] {
  return listings.flatMap(listing => {
    if (listing.status !== "active" || listing.currency !== "BRL" || !Number.isFinite(Number(listing.price)) || Number(listing.price) <= 0) return [];
    const photo = realPhoto(listing.image_url);
    if (!photo) return [];
    let brand = meaningful(listing.items?.real_car_brand) ? listing.items?.real_car_brand.trim() ?? "" : "";
    let model = meaningful(listing.items?.real_car_model) ? listing.items?.real_car_model.trim() ?? "" : "";
    // Explicit seller title is a fallback, not a new AI identification.
    if (!brand || !model) {
      const match = listing.title.match(/^(Ford|Chevrolet|Volkswagen|Ferrari|Fiat|Citroën|Porsche|BMW|Mercedes-Benz|Toyota|Honda|Nissan)\s+(.+)$/i);
      if (!match) return [];
      brand = match[1]; model = match[2];
    }
    if (!slug(brand) || !slug(model) || /\b(avião|aviação|aeromodelo|aircraft|airplane)\b/i.test(`${brand} ${model} ${listing.title}`)) return [];
    return [{ ...listing, price: Number(listing.price), brand, model, photo, brandPath: `/miniaturas/${slug(brand)}.html`, modelPath: `/miniaturas/${slug(brand)}/${slug(model)}.html` }];
  });
}

export const formatCatalogPrice = (value: number) => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const structured = (data: unknown) => JSON.stringify(data).replace(/</g, "\\u003c");

function page(title: string, description: string, path: string, content: string, schema: unknown) {
  return `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${escapeHtml(title)} | Paddock</title><meta name="description" content="${escapeHtml(description)}">
<link rel="canonical" href="${catalogOrigin}${path}"><link rel="icon" href="/favicon.png"><link rel="stylesheet" href="/catalogo.css">
<meta property="og:title" content="${escapeHtml(title)} | Paddock"><meta property="og:description" content="${escapeHtml(description)}"><meta property="og:type" content="website"><meta property="og:url" content="${catalogOrigin}${path}"><meta name="twitter:card" content="summary">
<script type="application/ld+json">${structured(schema)}</script></head>
<body><header class="site-header"><a href="${catalogPath}" aria-label="Paddock — catálogo de miniaturas"><img src="/landing/logo.png" alt="Paddock" width="140" height="36"></a><nav aria-label="Navegação"><a href="/conheca.html">Conheça</a><a href="/auth">Entrar</a></nav></header>
<main>${content}</main><footer><a href="${catalogPath}">Miniaturas</a><a href="/instalar">Instalar Paddock</a><a href="/privacy">Privacidade</a></footer></body></html>`;
}

function photo(entry: CatalogEntry, eager = false) {
  return entry.photo ? `<img class="vehicle-photo" src="${escapeHtml(entry.photo)}" alt="Miniatura ${escapeHtml(entry.title)} — foto do anúncio" width="800" height="600" loading="${eager ? "eager" : "lazy"}" decoding="async">` : `<div class="photo-missing">Foto não disponibilizada pelo anunciante</div>`;
}

function cards(entries: CatalogEntry[]) {
  const models = new Map<string, CatalogEntry[]>();
  for (const entry of entries) models.set(entry.modelPath, [...(models.get(entry.modelPath) ?? []), entry]);
  return `<div class="model-grid">${[...models.values()].map(group => {
    const entry = group.find(item => item.photo) ?? group[0];
    return `<article class="model-card"><a href="${entry.modelPath}">${photo(entry)}<div class="card-body"><p class="eyebrow">${escapeHtml(entry.brand)}</p><h2>${escapeHtml(entry.model)}</h2><p>${group.length > 1 ? "A partir de " : ""}${formatCatalogPrice(Math.min(...group.map(item => item.price)))}</p><span>Ver miniatura →</span></div></a></article>`;
  }).join("")}</div>`;
}

const crumbs = (entries: { name: string; path: string }[]) => ({ "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: entries.map((entry, index) => ({ "@type": "ListItem", position: index + 1, name: entry.name, item: catalogOrigin + entry.path })) });
const priceNote = `<p class="price-note">Preços pedidos pelos anunciantes, em reais. Não são avaliações nem valores de vendas concluídas. Disponibilidade e preço final devem ser conferidos no anúncio.</p>`;

export function renderCatalog(entries: CatalogEntry[], updatedAt: string): Map<string, string> {
  const pages = new Map<string, string>();
  const brands = [...new Set(entries.map(entry => entry.brand))].sort((a, b) => a.localeCompare(b, "pt-BR"));
  const update = `<p class="updated">Anúncios consultados em ${escapeHtml(new Date(updatedAt).toLocaleDateString("pt-BR", { timeZone: "UTC" }))}.</p>`;
  pages.set(catalogPath, page("Miniaturas de carros por marca e modelo", "Encontre miniaturas de carros por marca e modelo, com descrições, fotos disponíveis e preços dos anúncios públicos no Paddock.", catalogPath,
    `<p class="eyebrow">Catálogo Paddock</p><h1>Miniaturas de carros</h1><p class="intro">Marcas, modelos e peças para a sua coleção.</p><nav class="brands" aria-label="Marcas de miniaturas">${brands.map(brand => `<a href="/miniaturas/${slug(brand)}.html">${escapeHtml(brand)} <span>→</span></a>`).join("")}</nav>${priceNote}${cards(entries)}${entries.length ? "" : "<p>Nenhum anúncio disponível no momento.</p>"}${update}`, { "@context": "https://schema.org", "@type": "CollectionPage", name: "Miniaturas de carros", url: catalogOrigin + catalogPath }));
  for (const brand of brands) {
    const group = entries.filter(entry => entry.brand === brand);
    const path = group[0].brandPath;
    const title = `Miniaturas ${brand}`;
    pages.set(path, page(title, `Miniaturas de carros ${brand}: modelos, descrições e preços anunciados em reais no Paddock.`, path,
      `<nav class="breadcrumbs" aria-label="Localização"><a href="${catalogPath}">Miniaturas</a><span> / ${escapeHtml(brand)}</span></nav><h1>${escapeHtml(title)}</h1><p class="intro">${new Set(group.map(entry => entry.modelPath)).size} modelos com anúncios no Paddock.</p>${priceNote}${cards(group)}${update}`,
      crumbs([{ name: "Miniaturas", path: catalogPath }, { name: brand, path }])));
    for (const modelPath of new Set(group.map(entry => entry.modelPath))) {
      const offers = group.filter(entry => entry.modelPath === modelPath);
      const featured = offers.find(entry => entry.photo) ?? offers[0];
      const title = `Miniatura ${brand} ${featured.model}`;
      const description = `${title}: ${featured.items?.collectible_manufacturer ? `fabricante ${featured.items.collectible_manufacturer}, ` : ""}anúncios a partir de ${formatCatalogPrice(Math.min(...offers.map(entry => entry.price)))}. Veja descrição e disponibilidade no Paddock.`;
      const schema = { "@context": "https://schema.org", "@graph": [crumbs([{ name: "Miniaturas", path: catalogPath }, { name: brand, path }, { name: featured.model, path: modelPath }]), { "@type": "ItemList", itemListElement: offers.map((offer, index) => ({ "@type": "ListItem", position: index + 1, item: { "@type": "Product", name: offer.title, description: offer.description ?? title, ...(offer.photo ? { image: offer.photo } : {}), ...(offer.items?.collectible_manufacturer ? { brand: { "@type": "Brand", name: offer.items.collectible_manufacturer } } : {}), url: `${catalogOrigin}/listing/${offer.id}`, offers: { "@type": "Offer", price: offer.price, priceCurrency: "BRL", url: `${catalogOrigin}/listing/${offer.id}` } } })) }] };
      pages.set(modelPath, page(title, description, modelPath,
        `<nav class="breadcrumbs" aria-label="Localização"><a href="${catalogPath}">Miniaturas</a><span> / </span><a href="${path}">${escapeHtml(brand)}</a><span> / ${escapeHtml(featured.model)}</span></nav><h1>${escapeHtml(title)}</h1><div class="detail-photo">${photo(featured, true)}</div><section class="offers"><h2>Anúncios desta miniatura</h2>${offers.map(offer => `<article class="offer"><div><h3>${escapeHtml(offer.title)}</h3><p class="offer-description">${escapeHtml(offer.description || "O anunciante ainda não informou uma descrição.")}</p><dl>${[["Fabricante", offer.items?.collectible_manufacturer], ["Escala", offer.items?.collectible_scale], ["Estado informado", offer.items?.collectible_condition]].filter(([, value]) => value).map(([label, value]) => `<div><dt>${escapeHtml(label)}</dt><dd>${escapeHtml(value)}</dd></div>`).join("")}</dl></div><div class="offer-action"><strong>${formatCatalogPrice(offer.price)}</strong><a class="primary-link" href="/listing/${escapeHtml(offer.id)}">Ver anúncio →</a></div></article>`).join("")}${priceNote}${update}</section><section><h2>Outras miniaturas ${escapeHtml(brand)}</h2>${cards(group.filter(entry => entry.modelPath !== modelPath))}</section>`, schema));
    }
  }
  return pages;
}