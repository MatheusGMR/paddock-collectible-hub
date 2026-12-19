import { ArrowLeft } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import paddockWordmark from "@/assets/paddock-wordmark-new.png";
import { PRIVACY_PATH, SUPPORT_EMAIL, TERMS_UPDATED_AT } from "@/lib/legal";

const Section = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <section>
    <h2 className="mb-3 text-lg font-semibold text-foreground">{title}</h2>
    <div className="space-y-2">{children}</div>
  </section>
);

const Terms = () => {
  const navigate = useNavigate();
  const back = () => (window.history.length > 1 ? navigate(-1) : navigate("/"));

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-40 border-b border-border bg-background/95 pt-safe backdrop-blur-lg">
        <div className="flex h-14 items-center justify-between px-4">
          <button onClick={back} aria-label="Voltar" className="-ml-2 rounded-lg p-2 transition-colors hover:bg-muted">
            <ArrowLeft className="h-5 w-5" />
          </button>
          <img src={paddockWordmark} alt="Paddock" style={{ height: 24, width: "auto" }} className="object-contain" />
          <div className="w-9" />
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 py-8 pb-safe">
        <h1 className="mb-2 text-2xl font-bold text-foreground">Termos de Uso</h1>
        <p className="mb-8 text-sm text-muted-foreground">Última atualização: {TERMS_UPDATED_AT}</p>

        <div className="space-y-8 text-sm leading-relaxed text-foreground/90">
          <Section title="1. Aceitação">
            <p>
              O Paddock é uma rede social e um mercado para colecionadores de miniaturas. Ao criar uma conta ou usar o
              Paddock, você concorda com estes Termos de Uso e com a nossa{" "}
              <Link to={PRIVACY_PATH} className="underline">Política de Privacidade</Link>. Se não concordar, não use o Paddock.
            </p>
          </Section>

          <Section title="2. Sua conta">
            <p>Você é responsável pelas informações que fornece, por manter sua senha em segurança e por tudo o que acontece na sua conta. Cada pessoa deve ter uma única conta, com dados verdadeiros.</p>
            <p>Você pode excluir sua conta a qualquer momento em Perfil → Configurações → Excluir conta.</p>
          </Section>

          <Section title="3. Conteúdo publicado por você">
            <p>Fotos, legendas, comentários, mensagens, anúncios e informações do seu perfil são de sua responsabilidade. Você mantém os direitos sobre o que publica e autoriza o Paddock a exibir esse conteúdo dentro da plataforma.</p>
            <p>Você pode apagar suas próprias publicações e comentários a qualquer momento pelo menu “…” de cada um.</p>
          </Section>

          <Section title="4. Tolerância zero com conteúdo ofensivo e usuários abusivos">
            <p><strong>O Paddock não tolera conteúdo ofensivo nem comportamento abusivo.</strong> É proibido publicar ou enviar:</p>
            <ul className="list-disc space-y-1 pl-5">
              <li>conteúdo de ódio, discriminação, ameaça, assédio ou intimidação;</li>
              <li>nudez, conteúdo sexual ou violência explícita;</li>
              <li>spam, golpes, fraudes ou informações enganosas;</li>
              <li>conteúdo que viole direitos autorais, marcas ou outros direitos de terceiros;</li>
              <li>qualquer conteúdo ilegal ou que coloque outras pessoas em risco.</li>
            </ul>
            <p>Quem descumprir estas regras terá o conteúdo removido e poderá ter a conta bloqueada de forma definitiva, sem aviso prévio.</p>
          </Section>

          <Section title="5. Denúncias e bloqueio">
            <p>Qualquer publicação, comentário, perfil, anúncio ou mensagem pode ser denunciado pelo menu “…”. O conteúdo denunciado deixa de aparecer imediatamente para quem denunciou.</p>
            <p><strong>Analisamos todas as denúncias em até 24 horas.</strong> Quando a denúncia procede, removemos o conteúdo e bloqueamos a conta responsável.</p>
            <p>Você também pode bloquear qualquer usuário: deixa de ver o conteúdo dessa pessoa, e ela não consegue mais interagir com você. Os bloqueios podem ser desfeitos em Configurações → Usuários bloqueados.</p>
          </Section>

          <Section title="6. Regras do mercado">
            <ul className="list-disc space-y-1 pl-5">
              <li>O mercado é destinado à compra e venda de miniaturas e colecionáveis físicos.</li>
              <li>Os anúncios devem mostrar fotos reais da peça à venda e descrevê-la com fidelidade, incluindo estado de conservação.</li>
              <li>O preço exibido é o preço pedido pelo vendedor. O vendedor é responsável pela peça, pela embalagem e pelo envio.</li>
              <li>É proibido anunciar réplicas ou falsificações como originais, itens ilegais ou itens que o vendedor não possui.</li>
              <li>Os pagamentos são processados pela Stripe (cartão ou Pix). O Paddock não armazena os dados do seu cartão.</li>
              <li>Sobre cada venda o Paddock retém do vendedor uma taxa de serviço de R$ 1,99 mais 4,99% do valor.</li>
              <li>O vendedor deve enviar a peça ao endereço confirmado na compra e informar o andamento do envio; o comprador confirma o recebimento no app.</li>
              <li>Negociações combinadas fora do Paddock não contam com o nosso acompanhamento.</li>
              <li>Anúncios e lojas que descumprirem estas regras podem ser removidos.</li>
            </ul>
          </Section>

          <Section title="7. Identificação, raridade e valores">
            <p>A identificação pelo scanner, o índice de raridade e as estimativas de valor são informativos e podem conter erros. Eles não constituem avaliação oficial nem garantia de preço.</p>
          </Section>

          <Section title="8. Marcas e propriedade intelectual">
            <p>O nome, a marca e o software do Paddock pertencem ao Paddock. As marcas de fabricantes e montadoras citadas no aplicativo pertencem aos seus respectivos titulares e são mencionadas apenas para identificar as peças; o Paddock não é afiliado a elas.</p>
          </Section>

          <Section title="9. Suspensão e encerramento">
            <p>Podemos remover conteúdo e suspender ou encerrar contas que descumpram estes Termos. Você pode deixar de usar o Paddock e excluir sua conta quando quiser.</p>
          </Section>

          <Section title="10. Medição de uso e cookies">
            <p>Com a conta aberta, o Paddock registra as telas visitadas e as ações feitas no aplicativo, ligadas à sua conta, para melhorar o serviço. Sua sessão fica guardada no seu aparelho para manter você conectado, e a Stripe recebe os dados necessários quando você faz um pagamento.</p>
            <p>No site, também usamos a medição de visitas da Lovable. Ela não usa cookies, não guarda nada no seu aparelho, não guarda endereços IP e não identifica visitantes. Ela registra as páginas visitadas, de onde o visitante veio, país, navegador, sistema operacional e tipo de aparelho, o tempo de permanência, a velocidade das páginas, erros e cliques em botões e links. Os dados detalhados são mantidos por 90 dias e os resumos diários por um ano. A Lovable coleta esses dados para nós. A <a href="https://lovable.dev/privacy" target="_blank" rel="noopener noreferrer" className="underline">política de privacidade da Lovable</a> explica como ela os trata.</p>
            <p>Registramos cliques e outras ações de todo visitante, a menos que o navegador envie um sinal de Global Privacy Control. Contamos estatísticas básicas de visita de todo visitante: páginas visitadas, tempo na página, velocidade e erros. Isso não usa cookies e não identifica você.</p>
            <p>Nosso provedor de hospedagem define um cookie estritamente necessário. Ele garante que todas as páginas que você carrega venham da mesma versão do site. Ele não contém informações sobre você e expira em até 7 dias.</p>
          </Section>

          <Section title="11. Alterações">
            <p>Podemos atualizar estes Termos; a data da última atualização aparece no topo desta página. Continuar usando o Paddock depois da atualização significa que você aceita a nova versão.</p>
          </Section>

          <Section title="12. Contato e suporte">
            <p>Dúvidas, suporte ou denúncias fora do aplicativo:</p>
            <p><strong>E-mail:</strong> <a className="underline" href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a></p>
          </Section>
        </div>

        <div className="mt-12 border-t border-border pt-6 text-center text-xs text-muted-foreground">
          <p>© {new Date().getFullYear()} Paddock. Todos os direitos reservados.</p>
        </div>
      </main>
    </div>
  );
};

export default Terms;
