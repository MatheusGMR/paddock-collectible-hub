import { openLegalPage, PRIVACY_PATH, TERMS_PATH } from "@/lib/legal";

const linkClass = "underline underline-offset-2 text-foreground hover:text-primary";

/** Links para Termos e Privacidade que não interrompem o login ou o cadastro. */
export const LegalLinks = ({ prefix }: { prefix: string }) => (
  <span>
    {prefix}{" "}
    <a href={TERMS_PATH} className={linkClass} onClick={(event) => { event.preventDefault(); void openLegalPage(TERMS_PATH); }}>Termos de Uso</a>
    {" "}e a{" "}
    <a href={PRIVACY_PATH} className={linkClass} onClick={(event) => { event.preventDefault(); void openLegalPage(PRIVACY_PATH); }}>Política de Privacidade</a>.
  </span>
);
