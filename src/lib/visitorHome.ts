export interface VisitorHomeState {
  pathname: string;
  search: string;
  hash: string;
  native: boolean;
  standalone: boolean;
  loading: boolean;
  signedIn: boolean;
  oauthCallback: boolean;
}

export function visitorHomeDestination(state: VisitorHomeState): string | null {
  if (state.pathname !== "/" || state.native || state.standalone || state.loading || state.signedIn || state.oauthCallback) return null;
  const params = new URLSearchParams(state.search);
  if (params.has("listing") || params.has("code") || params.has("access_token") || params.has("refresh_token") || params.has("error") || /(?:access_token|refresh_token|type)=/.test(state.hash)) return null;
  return "/conheca.html" + state.search + state.hash;
}