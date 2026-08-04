# CONTEXT — Glossário do domínio (apps/mobile)

Linguagem ubíqua do Nino, vocabulário de **apresentação/UX** — o que o tutor vê e interage no
app. Ver também [apps/api/CONTEXT.md](../api/CONTEXT.md) (vocabulário de dados/negócio) e
[/CONTEXT-MAP.md](../../CONTEXT-MAP.md).

> **Onde cada tela mora:** a gramática de navegação é a **lei dos 4 baldes** (tab · push dentro
> da tab · sheet · full-screen só no funil), em
> [docs/design/navegacao.md](../../docs/design/navegacao.md). **Toda tela nova declara o seu
> balde**, e o doc traz as quatro perguntas que classificam a tela sem depender de bom senso.

## Companheiro
O personagem vivo que habita o app e **evolui com o cuidado real** do tutor (anti-punição).
Ocupa um único "lugar de companheiro". Começa como um **Arquétipo** (placeholder) e, após a
geração, passa a ser o **pet do tutor vivo**.
**V1 (atual):** o companheiro é o **Cartoon do Pet estático** em estilo fixo. O rig Rive animado
+ Skin por IA é o **norte futuro** (adiado: complexidade + curva de Rive).

## Arquétipo (mascote padrão)
Companheiro-base apresentado no onboarding: **Nenis**, **Timtim** (gatos), **Bubu** (cão).
É o companheiro **placeholder** mostrado antes de o tutor gerar o próprio pet, escolhido por tipo
de corpo (espécie). Esqueleto e animação do arquétipo são **autorais e fixos** ("um rig, muitas
skins").

## Skin
A aparência do pet real (cor de pelagem, cor dos olhos, padrão) extraída da foto e **pintada pela
IA** sobre o rig do Arquétipo — o que faz o companheiro padrão "virar" o pet do tutor. Esqueleto e
animação não mudam; só a skin. _(Conceito do norte futuro Rive — não confundir com **Fantasia**.)_

## Fantasia (traje)
Traje/acessório aplicado ao **Cartoon do Pet** mantendo o estilo fixo — óculos, roupa de praia,
camisa de futebol. Frequentemente **sazonal** (Copa, Natal, Dia do Animal). É variação de
composição, não de estilo: o traço/paleta do Nino não mudam.

## Cartoon do Pet
Retrato estilizado do **pet real** exibido no app (likeness crítica). É o **hook viral** (imagem
compartilhável). **No V1, o Cartoon do Pet É o Companheiro** (estático, estilo fixo). No norte
futuro, cartoon (retrato viral) e companheiro (rig + Skin animado) são artefatos distintos da
mesma geração.
_(Facet de geração/pipeline — custo, modelo de IA — em `apps/api/CONTEXT.md`.)_

## Cuidado → Estados
O Companheiro reage ao cuidado real com estados (descansando, feliz, lembrete, comemorando…).
Cuidar evolui/anima; **não há punição** por falhar.
**V1:** estados = **Set de Expressões** estáticas do pet (estilo fixo) exibidas em **Placeholders**
pelo app. O usuário grátis tem o **Cartoon do Pet herói** (1) + um **Mini-set** (3 expressões,
gerado no signup) — o cuidado sempre gera reação visível. O set **completo** é gerado só após a
assinatura (custo alinhado à receita).

## Set de Expressões / Placeholders
Conjunto de imagens estáticas do pet do tutor (um por estado/cena) que preenchem os lugares
("placeholders") onde o Companheiro aparece pelo app. No V1: **Mini-set** (3 expressões) grátis
no signup; set completo pré-gerado **pós-assinatura**.
_(Economia de geração do set — free vs. assinante — em `apps/api/CONTEXT.md`.)_

## Preview de paywall
Demo do uso day-to-day (companheiro em vários estados/cenas) usando os **Arquétipos** pré-gerados
(Nenis/Timtim/Bubu) — ex: GIFs. **Custo zero por usuário** (assets prontos): mostra o valor sem
gerar nada do pet do tutor.
