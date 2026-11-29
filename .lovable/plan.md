# Fotos mais profissionais: Identificação e Marketplace

## Objetivo
Deixar as telas de Identificação e Marketplace da apresentação com cara profissional, partindo de fotos reais das suas miniaturas.

## Identificação
- Base: uma foto real em alta resolução da sua coleção, escolhida entre as peças que estão nítidas e bem iluminadas (a do Escort na mão tem pouca resolução).
- Edição leve: enquadramento 4:3, ajuste de luz e contraste no tom escuro do app e as marcações de captura azuis nos cantos, como no scanner.

## Marketplace
- Base: a foto real da Kombi Coca-Cola na caixa 1:43.
- Edição: colocar ao lado uma maquininha de pagamento realista sobre um balcão escuro, recebendo pagamento por aproximação de um celular, sem marcas nem textos inventados.
- Se a edição não ficar convincente, uso a foto real da Kombi apenas com ajuste de luz.

## Validação
- Ver as duas telas na apresentação em tamanho de iPhone e conferir nitidez e corte.

## Detalhes técnicos
- Fotos de origem: coleção da conta Matheus (`user_collection.original_image_url`), baixadas em /tmp.
- Edição com a ferramenta de edição de imagem a partir da foto real; resultado salvo sobre `src/assets/onboarding/identify.jpg` e `wallet.jpg` (1024×768), sem mudar código.
