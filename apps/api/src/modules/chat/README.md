# Dr. Pet — provider e privacidade

O padrão é `gemini-3-flash-preview`. O adapter usa o mesmo client `@google/genai` do pipeline de
imagem.

`DRPET_MODEL` só aceita ID que esteja na allowlist de `chat-provider.registry.ts`, e o schema de
env recusa qualquer outro **no boot** — configuração errada derruba o serviço em vez de virar 503
na primeira pergunta de um tutor. Todo ID da allowlist precisa existir no catálogo VIVO da API
(`GET /v1beta/models`), não só na documentação: o `gemini-3.1-pro` morava aqui como escalação
opt-in e não existe — o catálogo publica `gemini-3.1-pro-preview` (#360). Não há hoje escalação
para um Pro; adicioná-la muda custo e qualidade clínica e depende de decisão do Paulo.

Use somente o tier pago do Gemini em produção. O free tier pode usar prompts/dados para
treino e, portanto, não é compatível com dados de saúde do pet/LGPD. Em Cloud Run,
configure `SECRET_GOOGLE_API_KEY`; nunca uma chave `EXPO_PUBLIC_*`.

O prefixo de cada chamada deve permanecer nesta ordem: prompt do registry, contexto de saúde
estável, histórico e mensagem nova. `usageMetadata.cachedContentTokenCount` e
`thoughtsTokenCount` são persistidos em `chat_messages`, junto do custo. Thinking fica em nível
baixo porque é output faturável nos modelos Gemini 3.x.

Anthropic continua disponível somente como rollback explícito: configure
`DRPET_MODEL=claude-haiku-4-5` (ID allowlisted no registry) e `SECRET_ANTHROPIC_API_KEY` em
produção.
