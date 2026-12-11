# Paddock mais rápido e scanner que aprende sozinho

## O que encontrei

Velocidade
- As telas já são carregadas sob demanda e as quatro abas principais já são pré-aquecidas após a abertura.
- Há poucas medições de visitantes reais na última semana (15 leituras de primeira pintura, 75% delas em até 2,1 s; só 3 leituras da imagem principal). É pouco para apontar uma tela lenta, então a primeira etapa é medir.
- A abertura do app carrega junto itens que a maioria das visitas não usa: apresentação inicial, checkout de assinatura, celebração do desafio e dicas guiadas.
- Das 74 imagens do app, só 8 são carregadas sob demanda, e as fotos são baixadas no tamanho original mesmo em miniaturas.

Scanner
- Já existe uma base de aprendizado: correções (15), variações de instrução (4) e padrões aprendidos (0).
- Ela depende quase só de o colecionador tocar em "reportar erro": foram 2 relatos no total, e o último retorno é de setembro.
- O registro de qual variação de instrução acerta mais parou em 30 de março.
- Não há nenhuma rotina periódica revisando os resultados; o aprendizado só acontece no instante de um relato.
- O relato é gravado com um nome de tipo e a detecção de padrões procura outro; preciso confirmar se é por isso que nenhum padrão foi aprendido.

## Parte 1 — Velocidade

1. Medir antes de mexer: gerar o relatório de tamanho da abertura e de cada tela, e cronometrar abertura, troca de abas, feed, vitrine e anúncio no celular. Guardar os números como linha de base.
2. Abertura mais leve: tirar da carga inicial a apresentação, o checkout de assinatura, a celebração e as dicas guiadas, carregando cada um só quando for aparecer.
3. Imagens:
   - carregar sob demanda as fotos fora da tela (feed, vitrine, garagem, estoque, notificações), mantendo prioridade para a primeira foto visível;
   - servir miniaturas no tamanho em que aparecem, mantendo o original para ampliar;
   - reservar o espaço da foto antes de ela chegar, para a tela não "pular".
4. Dados: revisar as consultas das telas principais para buscar em paralelo, pedir só as colunas usadas e mostrar o conteúdo já guardado enquanto atualiza. Rodar a análise de consultas lentas e criar índices onde ela apontar.
5. Transições: manter a troca só por opacidade (regra atual), encurtar onde houver espera perceptível e pré-carregar a tela de destino ao tocar em links de anúncio, perfil e loja.
6. Medir de novo e comparar com a linha de base; só fica o que melhorar sem alterar comportamento.

Garantias: nenhuma regra de compra, pagamento, envio, scanner ou notificação muda. Testes existentes rodam a cada etapa e cada tela principal é conferida no celular e no computador.

## Parte 2 — Scanner que melhora sozinho

1. Consertar o que parou: registro de acertos por variação de instrução e detecção de padrões a partir de relatos.
2. Aprender sem depender de relato: quando o colecionador corrige marca, fabricante, modelo, escala ou ano de um item escaneado (na revisão ou depois, na garagem), isso vira uma correção automaticamente. Adicionar sem alterar conta como acerto.
3. Rotina semanal autônoma que:
   - agrupa as correções repetidas e as transforma em lições (ex.: "Majorette costuma ser confundida com Matchbox quando…");
   - só ativa uma lição confirmada por pelo menos 3 correções de 2 pessoas diferentes;
   - escolhe a variação de instrução com mais acertos e aposenta as piores;
   - lista marcas e fabricantes que mais geram erro ou "desconhecido".
4. Ampliar o repertório: catálogo de referência de fabricantes e linhas (Hot Wheels, Matchbox, Majorette, Mini GT, Tarmac, Greenlight, Tomica, Kyosho, Maisto, Bburago, Inno64, Pop Race etc.) com as pistas visuais de cada um, usado pelo scanner e ampliado pela rotina semanal quando surgem marcas novas nas correções.
5. Rede de segurança:
   - conjunto fixo de fotos já confirmadas da coleção serve de prova; uma lição nova só fica ativa se a taxa de acerto nessa prova não cair;
   - lições que passarem a piorar o resultado são desligadas sozinhas;
   - tudo fica registrado e reversível.
6. Painel do administrador: taxa de acerto por semana, lições ativas, marcas problemáticas e botão para desligar uma lição.

## Detalhes técnicos

- Abertura: `React.lazy` para `OnboardingCarousel`, `EmbeddedCheckout`, `SubscriptionGate`, `ChallengeCelebrationModal` e `SpotlightOverlay` em `src/App.tsx`; conferir chunks com o visualizador do build.
- Imagens: componente compartilhado de foto com `loading="lazy"`, `decoding="async"`, `fetchpriority` na primeira e largura/altura; miniaturas via transformação de imagem do armazenamento, com fallback para o original.
- Dados: `supabase--slow_queries` + `EXPLAIN` antes de qualquer índice; `placeholderData` e `select` de colunas nas queries do React Query.
- Scanner: `ml-feedback` alinhado ao valor real de `scan_feedback.feedback_type`; correções implícitas gravadas em `ml_corrections` a partir da edição do item; nova função `ml-learn` agendada semanalmente (service-only, conforme regra do projeto), escrevendo em `ml_learned_patterns` e `ml_prompt_variants`; nova tabela de catálogo de referência e de execuções da rotina; `analyze-collectible` passa a buscar correções relevantes ao que foi detectado, não só as 3 mais recentes.
- Testes: regras de ativação de lição (3 correções / 2 pessoas) e de desligamento automático.

## Ideias opcionais

- Segunda opinião automática com um modelo mais forte quando a confiança for baixa (custo maior por scan).
- Pedir ao colecionador uma foto da base do carrinho quando o fabricante for incerto.
