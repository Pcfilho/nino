# CONTEXT — Glossário do domínio (apps/api)

Linguagem ubíqua do Nino, vocabulário de **dados/negócio** — o que é persistido, processado e
gerado no backend. Ver também [apps/mobile/CONTEXT.md](../mobile/CONTEXT.md) (vocabulário de
apresentação/UX) e [/CONTEXT-MAP.md](../../CONTEXT-MAP.md).

## Tutor
O usuário B2C dono do pet. V1 = tutor-only B2C; V2 = B2B2C (vet/petshop).

## Membro do pet (co-tutor)
Relação **N:N** entre tutor e pet: um pet tem vários donos, um dono tem vários pets. Casal/família
compartilham o mesmo pet. Na V1 todos os membros são **planos** (iguais; qualquer um faz tudo no
pet). Acesso ao pet = ser membro (não "ser o dono"). A V2 acrescenta a **clínica** como mais um
tipo de membro (acesso de leitura à carteira + escrita de registro clínico).

## Carteira
O registro de saúde do pet — vacina, medicação/dose, peso, dieta. É **portátil**: segue o **pet**,
não a clínica. É o que o compartilhamento da V2 torna visível à clínica (tutor puxa a clínica).

## Carteira vacinal
Documento da Carteira que nasce com as **linhas de núcleo da espécie** já impressas. Uma linha sem
registro está **não registrada**; confirmar a aplicação vincula um registro de imunização à linha
e passa a derivar o estado pela próxima data. O tutor confirma uma linha, não precisa criá-la por
nome livre. O núcleo inicial é orientação geral WSAVA VGG 2024, nunca prescrição ou calendário.

## Dr. Pet
IA de teleorientação: avatar do **pet** de jaleco, ancorada nos logs da carteira, com disclaimer
CFMV e handoff (estritamente orientação, nunca conduta/diagnóstico). Conversa é **por usuário**
(thread minha), com opção futura de compartilhar com outros membros do pet.

## Cartoon do Pet (geração)
Artefato de IA gerado pelo pipeline (Gemini vision+guard → Nano Banana Pro + style-anchor
embarcado → cutout Recraft) a partir de uma foto do pet. Cost-staging: usuário grátis gera só o
cartoon herói (tier top); Fantasias/expressões do set usam tier barato (Flash/Batch), para todos
os planos. _(Definição de produto/UX completa — hook viral, likeness — em
`apps/mobile/CONTEXT.md`.)_

## Versão de Prompt (geração)
Configuração server-side imutável identificada por chave+versão. Uma versão ativa alimenta o
pipeline e sua versão efetiva acompanha a métrica do estágio; o prompt embarcado é o fallback
seguro quando o registry Postgres não responde. Ativação/rollback são operações administrativas,
nunca dados enviados pelo cliente.

## Set de Expressões (geração)
Geração assíncrona: Mini-set (3 expressões) grátis no signup; set completo gerado só **pós-
assinatura** (custo alinhado à receita). _(Definição de produto/UX completa — placeholders, onde
aparece no app — em `apps/mobile/CONTEXT.md`.)_
