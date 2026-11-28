# Scanner: captura no primeiro toque e jornada mais rápida

## O que foi encontrado no código
- O botão de captura ignora o toque em silêncio quando a câmera ainda não terminou de ligar (vídeo sem quadro pronto ou câmera marcada como inativa). Não há aviso nem nova tentativa, então o primeiro toque parece "não funcionar".
- O toque é tratado só no fim do clique (`onClick`), que no iPhone pode chegar atrasado ou se perder quando o dedo se move levemente.
- Cada captura limpa vários estados de uma vez antes de tirar a foto, causando renderizações extras no momento mais sensível.
- O botão usa a variante visual social, que soma efeitos de toque aos do próprio botão.

## O que vou mudar
1. Toque registrado na hora: a captura dispara ao encostar o dedo (pointer down), com proteção contra toque duplo, e mostra o flash imediatamente.
2. Toque nunca perdido: se a câmera ainda estiver ligando, o toque fica guardado e a foto é tirada automaticamente assim que o primeiro quadro estiver pronto (limite de ~3 s; depois disso, aviso curto "Câmera ainda iniciando").
3. Botão com estado claro: enquanto a câmera liga, o anel mostra um leve indicador em vez de ficar apagado e bloqueado; nunca fica preso desabilitado após erro ou cancelamento.
4. Câmera mais rápida para ficar pronta: começa a ligar logo que o scanner abre, em paralelo com o carregamento do detector, que deixa de atrasar a captura.
5. Menos trabalho no momento da foto: limpeza dos resultados anteriores agrupada e feita depois de capturar.
6. Revisão de erros do fluxo: garantir que todos os caminhos (navegador, app instalado, versão nativa) liberam o botão em falha, timeout ou fechamento; fechar e trocar câmera continuam respondendo durante a captura.

## Detalhes técnicos
- `CaptureButton.tsx`: `onPointerDown` + guarda por ref; remover `disabled` durante inicialização (estado visual `pending`).
- `ScannerView.tsx`: `pendingCaptureRef`; efeito que dispara a captura quando `cameraActive` e `video.readyState >= 2` (web) ou sessão nativa iniciada; `finally` que zera `isCapturing`/`previewCaptureBusyRef` em todos os ramos; reset de estados com `startTransition` após captura.
- `useNativeCameraPreview.ts`: expor `isReady` assim que `start` resolve, mantendo os timeouts atuais.
- Teste unitário da regra "toque durante inicialização gera exatamente uma captura" e verificação no navegador (393×706) com câmera simulada.

## Limitações
- Não consigo testar num iPhone físico; para o app salvo na Tela de Início será preciso publicar e reabrir.
