import { describe, it, expect } from "vitest";
import { visitorHomeDestination, type VisitorHomeState } from "../lib/visitorHome";
import { detectLanguage } from "../lib/i18n";

const visitor: VisitorHomeState = { pathname: "/", search: "", hash: "", native: false, standalone: false, loading: false, signedIn: false, oauthCallback: false };
describe("visitor homepage", () => {
  it("opens presentation for signed-out browser visitors", () => {
    expect(visitorHomeDestination(visitor)).toBe("/conheca.html");
  });
  it("keeps connected users in the app", () => {
    expect(visitorHomeDestination({ ...visitor, signedIn: true })).toBeNull();
  });
  it("waits for session restoration", () => {
    expect(visitorHomeDestination({ ...visitor, loading: true })).toBeNull();
  });
  it("preserves installed app login", () => {
    expect(visitorHomeDestination({ ...visitor, standalone: true })).toBeNull();
    expect(visitorHomeDestination({ ...visitor, native: true })).toBeNull();
  });
  it("preserves OAuth and recovery callbacks", () => {
    for (const search of ["?code=callback", "?access_token=callback", "?refresh_token=callback", "?error=denied"]) {
      expect(visitorHomeDestination({ ...visitor, search })).toBeNull();
    }
    expect(visitorHomeDestination({ ...visitor, hash: "#access_token=callback" })).toBeNull();
    expect(visitorHomeDestination({ ...visitor, oauthCallback: true })).toBeNull();
  });
  it("preserves shared listing links", () => {
    expect(visitorHomeDestination({ ...visitor, search: "?listing=public-id" })).toBeNull();
    expect(visitorHomeDestination({ ...visitor, pathname: "/listing/public-id" })).toBeNull();
  });
  it("does not interfere with explicit login or scanner routes", () => {
    for (const pathname of ["/auth", "/scanner", "/profile", "/conheca"]) expect(visitorHomeDestination({ ...visitor, pathname })).toBeNull();
  });
  it("preserves campaign attribution and anchors", () => {
    expect(visitorHomeDestination({ ...visitor, search: "?utm_source=google", hash: "#colecao" })).toBe("/conheca.html?utm_source=google#colecao");
  });
  it("defaults the homepage language to Brazilian Portuguese", () => {
    expect(detectLanguage()).toBe("pt-BR");
  });
});