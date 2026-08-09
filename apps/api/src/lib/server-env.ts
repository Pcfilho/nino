export function serverEnv(key: string): string {
  const v = process.env[key];
  if (!v) throw new Error(`[server] env ausente: ${key}`);
  return v;
}
