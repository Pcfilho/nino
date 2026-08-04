// Env do servidor (sem prefixo EXPO_PUBLIC_ — nunca vai pro bundle do client).
export function serverEnv(key: string): string {
  // Helper genérico de env de servidor — o acesso dinâmico é intencional (chave vem por parâmetro).
  const v = process.env[key];
  if (!v) throw new Error(`[server] env ausente: ${key}`);
  return v;
}
