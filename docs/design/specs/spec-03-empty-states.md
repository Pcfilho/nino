# Spec 03 — EmptyState único (o padrão "nunca vazio")

> Frida (Design Director) · 2026-07-20 · Spec 3 da fila do Direction Pack v1 (§5).
> Alimenta a **#230** (terceiro critério: padrão único reutilizável, não 4 implementações
> ad hoc). Referências: tour build 7+ (`.context/tour-build7/05/06/08/09-*.png` — os 4
> vazios idênticos "Nenhum registro ainda."), `ref-cheatsheet-de-polish` (empty nunca
> vazio), Direction Pack §3.3 (mascote em empty states), `apps/mobile/CONTEXT.md`
> (Companheiro ocupa Placeholders), ADR 0007.
> Gate final: screenshot aprovado pelo Paulo antes do merge.
>
> **Emenda 2026-07-21 (b)** — o alpha único "0.28–0.35 pros dois tints" da emenda (a)
> contradizia a spec 06 §2 (mint de ambiente em 0.22) e a própria implementação. Erro meu
> de instrumento: número seco pra medir percepção. §2 e §6 passam a exigir o **objetivo**
> (peso equivalente, conferido no shot) com valores de **referência** por token. Achado do
> Sherlock no head do #266.
>
> **Emenda 2026-07-21** (review de spec-conformidade do PR #266): §2 ganhou o peso visual
> do blob e a regra do botão solto (proposta pela Mel na implementação); §3 ganhou a nota
> de CTA da Curva de peso (erro meu: a tela tem formulário permanente); §6 ganhou três
> critérios que existiam só na prosa. Doutrina: **o que não está no critério, não existe.**

## 1. Princípio

Estado vazio é a cara do app no primeiro dia de uso — hoje é uma caixa branca com
"Nenhum registro ainda." repetida 4+ vezes (gap S2 do pack). Vira o palco pequeno do
Companheiro: **ilustração + voz do Nino em 1ª pessoa + 1 ação clara**. E, onde o vazio é
uma BOA notícia (sem remédio = pet saudável), a copy diz isso — anti-punição vale também
para o vazio: nunca enquadrar ausência de dado como falha do tutor.

## 2. Anatomia (componente único `EmptyState`, em `components/ui`)

> **Referência de acabamento (Aconchego v2):**
> [Yami](https://mobbin.com/screens/31b56f38-b907-4c9e-995a-e7859d50210d) — os personagens
> saem de dentro de uma forma orgânica e **rompem a borda dela**. É o oposto do círculo com a
> figurinha dentro. *Critério evita o errado; referência exige o bom.*

```
[blob ORGÂNICO de fundo (~180pt) — forma assimétrica de contorno irregular, NUNCA círculo
 (emenda Aconchego v2); radial suave, tint por contexto, sem blur pesado]
[mascote ≥96pt sobre o blob, posicionado de modo que a CABEÇA/ORELHAS CRUZEM a borda
 superior do blob — cutout do COMPANHEIRO (cartoon do pet) quando existir;
 Arquétipo (Nenis/Timtim/Bubu) antes do reveal — regra dos Placeholders do CONTEXT.md]
[título 17 Quicksand bold — o fato, curto]
[corpo 15 Nunito ink-soft, 1ª pessoa do Nino, ≤2 linhas — o convite]
[CTA pill laranja (primary) — a ÚNICA pílula laranja da tela vazia]
```

Variante **compact** (inline em card, ex. "nenhuma dose hoje" dentro da agenda): sem blob,
mascote 56pt à esquerda, título+corpo à direita, sem CTA (ou CTA-texto).

### Regras
- Mascote **≥96pt** na variante cheia (piso de legibilidade do cutout — não recriar o
  achado do #226 em tamanho pequeno); expressão por contexto (tabela §3), nunca aleatória.
- Blob = fundo sólido com radial dos tokens (pêssego pra geral, menta pra saúde-em-dia) —
  **não** é GlassView, não usa blur de material (núcleo emocional).
- **Forma do blob (emenda Aconchego v2, 2026-07-21 — crítica do Paulo no gate):** o blob é
  **orgânico e assimétrico**, desenhado como `<Path>` SVG, não `borderRadius: 50%`. A versão
  implementada saiu círculo perfeito porque "blob" sem forma definida vira o que o CSS oferece
  de graça. Um contorno irregular custa o mesmo e é a diferença entre "ilustração" e "avatar".
- **O mascote ROMPE o blob** (regra do pack, na variante que cabe aqui): a cabeça ou as orelhas
  **cruzam a borda superior** da forma. A lei tem duas saídas — romper a moldura *ou* fazer da
  moldura um palco com luz e chão —; no `EmptyState` a segunda não cabe (o blob é ambiente
  pequeno, não cena), então vale a primeira. O que está banido nas duas é a forma **chapada e
  neutra** com o personagem inteirinho dentro: isso lê como figurinha em bolha.
- **Peso visual do blob (emenda pós-#266, revista):** é ambiente, não disco. `brand-peach`
  a 100% vira uma bolacha laranja atrás do mascote; `mint-soft` a 100% é quase invisível.
  O que a spec exige é o **objetivo**: os dois tints pesam **o mesmo** na tela, na mesma
  família de ambiente dos blobs do onboarding (spec 06 §2). Com alpha, os tokens são
  `brand-peach` e **`mint`** (o `mint-soft` é um pálido de superfície — some em qualquer
  alpha). Valores de **referência**: peach ~0.32 · mint ~0.22.
  **Por que os números diferem** (e por que igualá-los seria o erro): sobre o papel
  `background`, o `mint` é mais escuro *e* mais saturado que o `brand-peach` — no mesmo
  alpha ele pesaria mais. Alpha igual não é peso igual. Os valores de referência se movem
  quando um screenshot mostrar desequilíbrio, não quando alguém quiser simetria numérica.
  Se o radial não for viável sem lib nova, alpha chapado é aceitável — o que não é
  aceitável é um tint gritar e o outro sumir.
- Ilustração é decorativa para o VoiceOver (a11y label fica no título) — sem narrar o blob.
- 1 CTA no máximo; telas vazias têm exatamente uma ação óbvia — é ela.
- **O botão "Adicionar X" solto da tela SOME enquanto a lista está vazia** — o CTA do
  `EmptyState` assume o lugar dele. Sem isso a tela vazia fica com duas pílulas laranja
  dizendo a mesma coisa. *(Regra proposta pela Mel na implementação do #230 e adotada como
  lei do pack — ver §1 do `direction-pack-v1.md`.)* Exceção: telas cujo formulário é
  permanente (Curva de peso) não têm botão solto nem CTA no empty — a ação já está na tela.

## 3. As seis variantes de copy (chaves i18n novas, interpolando {nome})

| Tela | Expressão | Título | Corpo (voz do Nino) | CTA |
|---|---|---|---|---|
| Vacinas | `resting` | "Carteirinha novinha" | "Ainda não conheço as vacinas do {nome} 💉 Registra a primeira que eu guardo tudo aqui." | Adicionar vacina |
| Medicações | `happy` | "Nenhum remédio por aqui" | "Tomara que continue assim! 🌿 Se um dia precisar, eu lembro você de cada dose." | Adicionar medicação |
| Peso | `resting` | "Quanto pesa o {nome}?" | "Registrando de vez em quando, eu desenho a curva dele pra você acompanhar." | — (ver nota) |
| Alimentação | `resting` | "Como o {nome} come?" | "Me conta a rotina de comida que eu ajudo a manter o ritmo — sem cálculo automático, do seu jeito." | Montar plano |
| Histórico | `resting` | "Tudo num lugar só" | "Consultas, exames e receitas do {nome} ficam guardados aqui, sempre à mão." | Adicionar registro |
| Agenda do dia (compact) | `happy` | "Nada agendado pra hoje" | "Dia livre pro carinho 🧡" | — |

Nota de tom: a de Medicações é a mais importante — vazio de remédio é saúde, não lacuna
(ADR 0007 aplicado ao empty). Nenhuma variante usa "nenhum registro ainda"/"no data".

**Nota de CTA (emenda pós-#266):** a Curva de peso tem o formulário de registro **sempre
visível** no topo — um CTA "Registrar peso" no empty seria uma segunda porta pra mesma
ação dois dedos abaixo. Nessa tela o `EmptyState` entra **sem CTA e ACIMA do formulário**
(o convite vem antes do campo, não como rodapé dele) — **issue #270**, que fecha como moot
se o round atual do #266 já tiver subido o bloco. Onde o CTA existe, a copy é a da
tabela: "Adicionar vacina" e "Montar plano" são copies de primeiro contato, não as
genéricas "Adicionar registro"/"Adicionar plano" do botão de lista.

## 4. Onde substitui o quê (varredura desta spec)

- `vaccinations` · `medications` (lista de tratamentos) · `weights` · `diets` ·
  `medical-history`: caixa "Nenhum registro ainda." → `EmptyState` cheio.
- `MedicationCalendar` "nenhuma dose hoje" → variante compact (cruza com spec 02 §6 —
  quem chegar primeiro implementa, o outro reusa).
- **Fora desta spec:** empty do chat Dr. Pet (tem bolha de boas-vindas própria — tratado
  na spec 07) e estados vazios de telas que ainda vão ser redesenhadas inteiras
  (Perfil/#228 usa o componente quando chegar lá).

## 5. Motion

Entrada única e sutil: fade+rise 250ms do conjunto (blob primeiro, mascote com stagger
80ms). Sem loop de float no V1 (floatY fica pro onboarding/#230, onde o mascote é
protagonista — no empty ele é anfitrião discreto). Reduce Motion → sem stagger.

## 6. Critérios de aceite

- [ ] Componente único `EmptyState` (cheio + compact) em `components/ui`, com as regras §2
      (mascote ≥96pt, blob sólido, 1 CTA máx, decorativo no VoiceOver).
- [ ] As 6 variantes de copy §3 em `resources.ts` (i18n, interpolação de {nome}) — zero
      "Nenhum registro ainda." sobrando no app.
- [ ] Companheiro (cartoon do pet) quando existir; Arquétipo antes do reveal.
- [ ] **Blob nos dois tints com peso visual equivalente** (§2) — critério **perceptual**:
      verificado comparando peach e mint no screenshot (mesmo zoom, lado a lado); nenhum
      disco de cor forte nem tint que suma no fundo. Referências: peach ~0.32 · mint ~0.22
      com o token saturado. Divergência entre os números **não** é desvio; desequilíbrio no
      shot é.
- [ ] **Blob é forma orgânica, não círculo** (§2, emenda Aconchego v2): usa os paths
      **blob-a** (pêssego) e **blob-b** (menta) do apêndice §6c de
      `direction-aconchego-v2.md` — os dois são formas diferentes, não o mesmo path em duas
      cores. Critério mecânico: **razão raio máx/mín do contorno ≥ 1.25** (círculo é 1.00),
      **medida a partir do centroide de área da forma** — não do centro do `viewBox` (§6c: a
      origem muda o veredito, e a que vale é a intrínseca à forma).
- [ ] **O mascote rompe a borda do blob** (§2): cabeça ou orelhas cruzam a borda superior.
      Verificação no shot: existe pelo menos um ponto do mascote fora da silhueta do blob.
- [ ] **Tela vazia com exatamente uma pílula laranja**: o botão "Adicionar X" solto some
      enquanto a lista está vazia (§2). Onde o formulário é permanente (peso), o empty
      entra sem CTA e **acima** do formulário (**#270**).
- [ ] **Motion §5 conferido**: entrada fade **+ rise** (~8pt) de 250ms com stagger 80ms
      blob→mascote; Reduce Motion sem stagger. Fade puro não cumpre.
- [ ] Screenshots dos 4 vazios de saúde + compact da agenda para o gate do Paulo.
