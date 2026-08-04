export interface SecretManagerPort {
  accessSecretVersion(request: { name: string }): Promise<readonly [{ payload?: { data?: Uint8Array | string | null } }]>;
}

export const MANAGED_SECRET_ENV_NAMES = [
  'GOOGLE_API_KEY',
  'RECRAFT_API_KEY',
  'POSTHOG_API_KEY',
  'CLERK_SECRET_KEY',
  'ANTHROPIC_API_KEY',
  'REVENUECAT_WEBHOOK_AUTHORIZATION',
] as const;

type Environment = Record<string, string | undefined>;

const referencePattern = /^projects\/[^/]+\/secrets\/[^/]+\/versions\/[^/]+$/;
const cacheByClient = new WeakMap<SecretManagerPort, Map<string, Promise<string>>>();

/** Resolve referências antes do ConfigModule validar o ambiente. Nunca loga valores/referências. */
export async function resolveSecretReferences(
  input: Environment,
  client: SecretManagerPort,
): Promise<Environment> {
  const output = { ...input };
  const isProduction = input.NODE_ENV === 'production';

  for (const target of MANAGED_SECRET_ENV_NAMES) {
    const referenceName = `SECRET_${target}` as const;
    const reference = input[referenceName];
    const direct = input[target];

    if (isProduction && direct) {
      throw new Error(`${target} must be configured through ${referenceName} in production`);
    }
    if (!reference) continue;
    if (!referencePattern.test(reference)) {
      throw new Error(`Invalid Secret Manager reference for ${target}`);
    }

    try {
      output[target] = await accessCached(client, reference);
    } catch {
      throw new Error(`Failed to resolve managed secret for ${target}`);
    }
  }

  return output;
}

function accessCached(client: SecretManagerPort, reference: string): Promise<string> {
  let cache = cacheByClient.get(client);
  if (!cache) {
    cache = new Map();
    cacheByClient.set(client, cache);
  }
  const cached = cache.get(reference);
  if (cached) return cached;

  const pending = access(client, reference);
  cache.set(reference, pending);
  return pending;
}

async function access(client: SecretManagerPort, reference: string): Promise<string> {
  const [version] = await client.accessSecretVersion({ name: reference });
  const data = version.payload?.data;
  const value = typeof data === 'string' ? data : data ? Buffer.from(data).toString('utf8') : '';
  if (!value) throw new Error('empty secret payload');
  return value;
}

export function copyResolvedEnvironment(target: NodeJS.ProcessEnv, resolved: Environment): void {
  for (const [key, value] of Object.entries(resolved)) {
    if (value !== undefined) target[key] = value;
  }
}
