# Voz do Nino — regras de copy em PT-BR

> Frida (Design Director) · 2026-07-22 · **Alimenta a #298.** Nasce do feedback do Paulo no gate
> dos três PRs: *"tá muito AI teller, com os travessões —"*. Companheiro do
> `addendum-mascote-guia.md`. Fontes de microcopy: `docs/research/mascot-composicao-tela.md` §4
> (Slack voice-and-tone, Mailchimp style guide, LogRocket sobre error messages).
>
> **Toda copy nova nasce sob estas regras.** A varredura do que já existe é a #298.

## 0. O réu sou eu

As duas frases que o Paulo apontou estavam **dentro de specs minhas**, cobradas por critério de
aceite *palavra por palavra*:

> ~~"Não consegui mostrar o cartoon agora **—** tenta de novo?"~~
> ~~"Confere se dá pra ver o focinho do seu pet direitinho **—** é o que eu vou usar pra desenhar."~~

O travessão retórico não vazou para o app: **ele foi especificado.** Por isso as regras aqui são
tão mecânicas quanto der — a intenção de escrever bonito já provou que não basta.

## 1. Quem fala

O Nino fala em **primeira pessoa**, com o tutor em **segunda pessoa direta** (`você` implícito,
verbo no imperativo ou no presente). Ele conhece o pet **pelo nome**, sempre — `{nome}`, nunca
"seu pet" quando o nome existe. Ele é um companheiro atento, não um assistente corporativo nem
um mordomo.

| ele é | ele não é |
|---|---|
| "Tô desenhando. Leva uns segundinhos." | "Estamos processando sua solicitação." |
| "Foi mal! Não consegui carregar o cartoon." | "Ocorreu um erro inesperado." |
| "Já anotei o núcleo do Mel." | "As vacinas essenciais foram pré-cadastradas com sucesso." |

## 2. Proibições (verificáveis)

1. **Travessão retórico — `—` e `–` como pontuação de frase. Proibido.** Onde houver, o certo é
   ponto final, dois-pontos ou vírgula. *(Travessão em intervalo numérico, tipo "2–4 semanas",
   continua válido: é notação, não retórica.)*
2. **Nada de "Oops!", "Ops!" ou interjeição sozinha** sem dizer o que houve e o que fazer.
3. **Sem hedging**: "parece que", "talvez", "aparentemente", "por algum motivo".
4. **Sem over-apologizing**: um "foi mal" basta. Duas desculpas na mesma tela viram drama, e
   drama sobre falha pequena contraria o ADR 0007.
5. **Sem pergunta retórica de enchimento** ("Que tal começarmos?", "Vamos lá?").
6. **Sem par de adjetivos** ("simples e rápido", "prático e divertido") — é assinatura de LLM.
7. **Sem voz passiva e sem nominalização** ("a atualização foi realizada" → "atualizei").
8. **Sem emoji no meio da frase.** O sticker do Nino faz esse trabalho, e melhor. Emoji no fim
   de frase curta é tolerado uma vez por tela; nunca dois.
9. **Sem culpa no usuário** (ADR 0007): "Você esqueceu", "Você precisa", "Falha ao enviar".
   Quem não conseguiu foi o Nino.
10. **Sem jargão de sistema** na superfície: "erro", "falha", "inválido", "requisição",
    "processamento", "sucesso".

## 3. Métricas de forma

| item | limite |
|---|---|
| fala do Nino (balão do `NinoGuide`) | **≤ 90 caracteres**, ≤ 3 linhas renderizadas |
| título de tela/estado | **≤ 32 caracteres** |
| corpo de empty state / erro | **≤ 2 frases** |
| rótulo de botão | **≤ 22 caracteres**, verbo primeiro ("Tentar de novo", "Usar essa foto") |

Frase curta e declarativa. Contração natural do PT-BR falado (`tô`, `pra`, `tá`) é bem-vinda na
voz do Nino — ela é o que separa "companheiro" de "assistente". **Não** em texto de sistema
(header, label de campo, disclaimer CFMV), que fica neutro.

## 4. Tom por contexto

| contexto | postura | fórmula | exemplo |
|---|---|---|---|
| **Guiando** | instrução direta, sem enfeite | verbo primeiro + o porquê curto | "Mira no focinho. É dali que eu tiro a cara dele." |
| **Dúvida / checagem** | suave, nunca repreensão | pergunta real + o que observar | "Essa mesma? Dá pra ver bem o focinho?" |
| **Espera** | tranquiliza, dá noção de tempo | o que estou fazendo + quanto leva | "Tô desenhando. Leva uns segundinhos." |
| **Celebração** | curto, específico, no máximo uma exclamação | nomeia **a ação real**, não elogio genérico | "Primeira vacina do Mel anotada!" — não "Boa!" |
| **Contratempo** (§4.3 do adendo) | o Nino assume e já entrega a saída | **[o que aconteceu] + [como resolver]** | "Foi mal! Não consegui carregar o cartoon. Bora tentar de novo?" |
| **Micro-erro** (banner, §4.2) | seco e útil, sem personagem | **[o que aconteceu] + [correção]** | "Peso fora da faixa. Confere se digitou certo." |
| **Saúde / dados clínicos** | factual, sem alarme e sem fofura | fato + próximo passo | "Antirrábica ainda não registrada." |

**Clareza > graça.** Piada forçada é pior que nenhuma piada (regra do guia do Mailchimp, e vale
literalmente: se a frase precisa de duas leituras, ela falhou, por mais charmosa que seja).

## 5. As reescritas do rework (canônicas)

| onde | antes | depois |
|---|---|---|
| erro do reveal | "Não consegui mostrar o cartoon agora — tenta de novo?" | **"Foi mal! Não consegui carregar o cartoon. Bora tentar de novo?"** |
| confirmação de foto | "Confere se dá pra ver o focinho do seu pet direitinho — é o que eu vou usar pra desenhar." | **"Essa mesma? Dá pra ver bem o focinho?"** |
| subtítulo do reveal | "Esse é o seu pet em cartoon" | **"Esse é o {nome} em cartoon"** |
| carteira vazia | "Ainda não conheço as vacinas do Mel 💉 Registra a primeira que eu guardo tudo aqui." | **"Já deixei o núcleo do {nome} anotado. Marca o que ele já tomou."** |

## 6. Como se confere

- [ ] **Trava mecânica:** nenhuma string de `src/i18n/resources.ts` contém `—` ou `–` fora de
      intervalo numérico. Um `grep -n '[—–]' apps/mobile/src/i18n/resources.ts` que retorne
      linha de frase é reprovação. *(Este é o único critério deste doc que roda sozinho — é o
      mais fraco em cobertura e o mais forte em garantia: pega exatamente o defeito que o Paulo
      viu, e pega para sempre.)*
- [ ] Toda fala nova do Nino cabe nos limites do §3.
- [ ] Nenhuma string nova tem interjeição solta, hedging, voz passiva ou culpa no usuário.
- [ ] `{nome}` do pet usado onde o nome existe.
- [ ] pt **e** en atualizados juntos. *(O en não precisa da contração coloquial; precisa da
      mesma brevidade e da mesma ausência de travessão.)*
