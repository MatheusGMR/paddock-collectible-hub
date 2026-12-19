import { useEffect } from "react";
import { Navigate } from "react-router-dom";
import { isNativeApp } from "@/lib/platform";

// A landing pública agora é uma página estática (public/conheca.html):
// carrega sem o app, tem meta tags próprias para WhatsApp/Instagram/Facebook
// e preserva UTMs e hash no redirecionamento.
const Landing = () => {
  const native = isNativeApp();
  useEffect(() => {
    if (native) return;
    window.location.replace("/conheca.html" + window.location.search + window.location.hash);
  }, [native]);
  // A apresentação (com logotipos de marcas e convite para instalar) existe só na web.
  if (native) return <Navigate to="/" replace />;
  return <div className="min-h-screen bg-background" />;
};

export default Landing;
