# Roteiro de screenshots — gate visual do Paulo (fila da madrugada de 2026-07-25)

> **O que é este arquivo.** A leva de 2026-07-25 (#385, #384, #387, #388, #386, #374) foi
> construída sem simulador — o mandato daquela madrugada era unit + lint + review adversarial,
> sem Metro e sem device. Então o gate visual ficou pendente por decisão, não por esquecimento,
> e este é o roteiro dele.
>
> **Por que ele existe como arquivo, e não como recado.** Roteiro montado na hora, com o
> simulador já aberto, é onde se perde tempo e paciência: cada issue puxa o caminho da sua
> própria tela, e sem uma ordem pensada o mesmo funil é percorrido quatro vezes. Ele está
> agrupado por **ESTADO DE TELA**, não por issue, exatamente para não fazer isso.
>
> **Padrão para as próximas levas:** `docs/design/gates/<data>-<assunto>.md`. Quando o gate
> acontecer, o resultado (aprovado / reprovado, e o quê) volta para as issues, não para cá — este
> arquivo é o roteiro, não o registro.

## Bloco 1 — Reveal, estado feliz  (fecha #385 e #386)

Caminho: funil até o cartoon aparecer (`imageState === 'loaded'`).

1. **Reveal inteiro, de cima a baixo.** O que ele checa: nada em cima do cartoon (#385) e a barra
   de compartilhar/salvar abaixo do herói, em tratamento `secondary`.
2. **Detalhe do CTA laranja, três vezes** (#386, e é o item de RISCO):
   - nome curto (ex.: "Bidu")
   - nome longo (ex.: "Aristóteles")
   - **fallback anônimo "seu pet"** — este é o caminho PADRÃO do funil novo, e é onde a quebra de
     linha é mais provável
   O que ele checa: a copy "Ver o que eu posso fazer pelo {nome}" cabe, e se quebrar em duas
   linhas elas ficam CENTRADAS (o `text-center` entrou junto). Duas linhas centradas é aceitável;
   rasgado à esquerda não é.

## Bloco 2 — Reveal, erro de CARREGAMENTO da imagem  (fecha #384)

Caminho: forçar falha de carregamento da URL do retrato.

3. **A caixa de recuperação.** O que ele checa: sumiu o quadradão de 280pt com o padding enorme;
   a altura vem do conteúdo, sem card em volta dos dois botões, e o "Refazer foto" não compete
   mais com a pílula de retry (foi de `text-primary` para `ink-soft`).

## Bloco 3 — Erro de GERAÇÃO  (fecha #387, confirma #388)

4. **Banner de falha de conexão** na tela de captura (#387). O que ele checa: sumiu a barra
   vermelha de 3px, o componente está mais arredondado (14px → 22px) e tem o sticker
   `nino-emoji-preocupado` a 32pt. Conferir a 100% de zoom que o sticker não vira borrão.
5. **Tela de limite de geração atingido** (#388). O que ele checa: o Nino de palco já está lá —
   isto é confirmação de que o pedido dele foi atendido pelo #344, não trabalho novo.

## Bloco 4 — Shell autenticado  (#374, mergeado)

Não é gate visual, é gate de comportamento, e só se vê no device:

6. `nino://medical-history` e `nino://pet-health-export` **sem sessão** → tem que cair no funil
   (ou na casa anônima, se houver cartoon no device), nunca numa tela vazia.
7. Com sessão, as quatro tabs abrem normalmente.

## O que NÃO está nos shots, e é decisão dele

- **#386 fica ABERTA** até ele aprovar a copy nova. É o único caso da leva em que o artefato é
  novo (nas outras três ele já tinha pedido a mudança).
- **#470** (a11y): o tratamento `secondary` falha WCAG 1.4.11 em todo o app, e um dos call-sites é
  o botão de compartilhar. Ele decide entre quatro caminhos; a issue tem os números.
- **#478**: o app não tem tela de login.
- **#479**: `/nino-interview` por deep link sem sessão.
