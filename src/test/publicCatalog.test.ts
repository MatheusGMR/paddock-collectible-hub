import { describe, expect, it } from "vitest";
import { catalogEntries, realPhoto, slug, type PublicListing } from "../lib/publicCatalog";

const listing: PublicListing = {
  id: "public-listing", title: "Ferrari F40", description: null,
  price: 350, currency: "BRL", status: "active",
  image_url: "https://example.supabase.co/storage/v1/object/public/collection-images/u/photo.jpg",
  items: { real_car_brand: "Ferrari", real_car_model: "F40", collectible_manufacturer: "Bburago", collectible_scale: "1/18", collectible_condition: "Mint" },
};

describe("public miniature catalog boundaries", () => {
  it("publishes only active public listings", () => {
    expect(catalogEntries([listing, { ...listing, status: "sold" }, { ...listing, status: "draft" }]).map(entry => entry.id)).toEqual(["public-listing"]);
  });
  it("uses only positive BRL asking prices without converting estimates", () => {
    const entries = catalogEntries([listing, { ...listing, currency: "USD" }, { ...listing, price: 0 }, { ...listing, price: -10 }]);
    expect(entries.map(entry => entry.price)).toEqual([350]);
  });
  it("does not treat temporary placeholder images as product photos", () => {
    expect(realPhoto("https://placehold.co/400x400?text=Ferrari")).toBeNull();
    expect(catalogEntries([{ ...listing, image_url: "https://placehold.co/400x400" }])[0].photo).toBeNull();
    expect(realPhoto(listing.image_url)).toBe(listing.image_url);
  });
  it("does not publish private storage objects as photos", () => {
    expect(realPhoto("https://example.supabase.co/storage/v1/object/sign/collection-images/photo.jpg?token=private")).toBeNull();
  });
  it("groups models by their vehicle brand and retains manufacturer separately", () => {
    const [entry] = catalogEntries([listing]);
    expect(entry.brandPath).toBe("/miniaturas/ferrari.html");
    expect(entry.modelPath).toBe("/miniaturas/ferrari/f40.html");
    expect(entry.items?.collectible_manufacturer).toBe("Bburago");
    expect(slug("Citroën Traction Avant")).toBe("citroen-traction-avant");
  });
  it("uses an explicit seller title when identification is missing, without inventing a brand", () => {
    expect(catalogEntries([{ ...listing, title: "Ford Beller", items: null }])[0].modelPath).toBe("/miniaturas/ford/beller.html");
    expect(catalogEntries([{ ...listing, title: "Carrinho amarelo", items: null }])).toEqual([]);
  });
});