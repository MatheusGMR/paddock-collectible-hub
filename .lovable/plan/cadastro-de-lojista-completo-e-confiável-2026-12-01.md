# Cadastro de lojista completo e confiável

## O que encontrei hoje
- A escolha "Lojista" no cadastro só marca a conta como lojista 1 segundo depois, pelo navegador. Se a página fechar ou o perfil demorar, a conta fica como colecionador sem aviso.
- Nenhum registro de dados da loja é criado no cadastro: hoje existem 2 lojistas e 1 deles não tem dados da loja; 1 também não tem conta de recebimento conectada.
- Não existe link próprio para cadastro de lojista (a landing page cai no cadastro genérico).

## Como vai funcionar
1. Link dedicado: `paddockonline.com/auth?perfil=lojista` (e `/lojista`, que redireciona para ele). Pode levar origem da campanha (`&origem=landing`).
2. Pelo link, o cadastro já vem com "Lojista" escolhido e mostra a etapa extra "Sua loja" (nome da loja, CPF/CNPJ, cidade/UF). Sem o link, o fluxo de colecionador continua igual.
3. Toda conta de lojista é também um perfil de colecionador: mesma conta, mesma garagem, feed e compras. A loja é um vínculo a mais, nunca uma conta separada.
4. Ao confirmar o cadastro, tudo é criado de uma vez: perfil, marcação de lojista e ficha da loja. Se algo falhar, nada fica pela metade.
5. Depois do cadastro, o lojista cai num checklist no painel: dados da loja, endereço de envio, conta de recebimento (Stripe) e primeiro anúncio. Itens pendentes ficam visíveis até concluídos; publicar anúncios continua liberado, e o repasse automático depende da conta de recebimento.
6. Colecionador existente que abrir o link e entrar: recebe a opção "Ativar minha loja" e completa só a etapa "Sua loja", sem nova conta.
7. Login com Google pelo link também preserva a intenção de lojista.
8. Correção dos lojistas atuais: criar a ficha da loja que falta e mostrar o checklist para o que não conectou recebimento.

## Detalhes técnicos
- Migração: `handle_new_user` lê `raw_user_meta_data->>'account_type' = 'seller'` e, na mesma transação, define `profiles.is_seller = true` e insere `seller_details` (business_name, document_number, address_city/state, phone). Gatilho testado para não bloquear cadastro.
- RPC `activate_seller_profile(p_business_name, p_document, p_city, p_state)` security definer, só para `auth.uid()`, idempotente (upsert em seller_details), para colecionadores existentes e OAuth.
- `Auth.tsx`: ler `perfil`/`origem` dos search params, guardar a intenção em sessionStorage (sobrevive ao OAuth), enviar `account_type` no `signUp` e remover o `setTimeout` com update direto.
- Rota `/lojista` → `/auth?perfil=lojista`. Redirecionamento pós-login mantém a regra atual (web lojista → /seller).
- Componente `SellerOnboardingChecklist` em Seller/SellerMobile lendo seller_details, profile e `stripe_account_id`.
- Backfill: inserir seller_details para `is_seller` sem ficha.
- Testes: cadastro com `account_type=seller` cria perfil + ficha; ativação idempotente; usuário não ativa loja de outra conta.
- AGENTS.md: regra "vínculos de lojista criados no servidor, nunca por update tardio no navegador".

## Ideias opcionais
- Registrar a origem do cadastro (landing, campanha) para medir conversão.
