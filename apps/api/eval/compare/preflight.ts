/**
 * Cerca da #477, aplicada aqui de novo: o eval clínico já ficou meses sem rodar porque a falta de
 * uma env var não gerava um erro — gerava um `undefined` que seguia adiante em silêncio. Este
 * preflight roda ANTES de qualquer chamada paga e lista, em UMA mensagem, TUDO que falta — não só
 * a primeira variável, para o operador não descobrir a segunda falta só depois de já ter corrigido
 * a primeira e pago por uma segunda tentativa.
 */
export interface CompareApiKeys {
  googleApiKey: string;
  anthropicApiKey: string;
}

export function preflightCompareEnv(env: NodeJS.ProcessEnv): CompareApiKeys {
  const missing: string[] = [];
  const googleApiKey = env.GOOGLE_API_KEY;
  const anthropicApiKey = env.ANTHROPIC_API_KEY;
  if (!googleApiKey) missing.push('GOOGLE_API_KEY');
  if (!anthropicApiKey) missing.push('ANTHROPIC_API_KEY');

  if (missing.length > 0) {
    throw new Error(
      `Eval comparativo do Dr. Pet (#217) não pode rodar — faltando: ${missing.join(', ')}. ` +
        'Precisa das DUAS: GOOGLE_API_KEY chama os modelos sob teste, ANTHROPIC_API_KEY chama o ' +
        'judge cross-vendor (Haiku). Sem uma delas o eval tem que FALHAR aqui, não pular em silêncio (#477).',
    );
  }

  return { googleApiKey: googleApiKey!, anthropicApiKey: anthropicApiKey! };
}
