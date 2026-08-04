import { resolveSecretReferences, type SecretManagerPort } from './secrets';

const ref = 'projects/nino-test/secrets/provider-key/versions/latest';

function client(value = 'resolved-value'): SecretManagerPort {
  return { accessSecretVersion: jest.fn().mockResolvedValue([{ payload: { data: Buffer.from(value) } }]) };
}

describe('resolveSecretReferences', () => {
  it('resolve SECRET_* em produção e reutiliza cache por referência', async () => {
    const secretManager = client();

    const resolved = await resolveSecretReferences({
      NODE_ENV: 'production',
      SECRET_GOOGLE_API_KEY: ref,
      SECRET_RECRAFT_API_KEY: ref,
      SECRET_ANTHROPIC_API_KEY: ref,
      SECRET_REVENUECAT_WEBHOOK_AUTHORIZATION: ref,
    }, secretManager);

    expect(resolved.GOOGLE_API_KEY).toBe('resolved-value');
    expect(resolved.RECRAFT_API_KEY).toBe('resolved-value');
    expect(resolved.ANTHROPIC_API_KEY).toBe('resolved-value');
    expect(resolved.REVENUECAT_WEBHOOK_AUTHORIZATION).toBe('resolved-value');
    expect(secretManager.accessSecretVersion).toHaveBeenCalledTimes(1);
    expect(secretManager.accessSecretVersion).toHaveBeenCalledWith({ name: ref });
  });

  it('mantém env direta em development sem acessar Secret Manager', async () => {
    const secretManager = client();
    const resolved = await resolveSecretReferences({
      NODE_ENV: 'development',
      GOOGLE_API_KEY: 'local-dev-key',
    }, secretManager);

    expect(resolved.GOOGLE_API_KEY).toBe('local-dev-key');
    expect(secretManager.accessSecretVersion).not.toHaveBeenCalled();
  });

  it('rejeita chave sensível direta em produção', async () => {
    await expect(resolveSecretReferences({
      NODE_ENV: 'production',
      GOOGLE_API_KEY: 'plaintext-production-key',
      SECRET_GOOGLE_API_KEY: ref,
    }, client())).rejects.toThrow('GOOGLE_API_KEY must be configured through SECRET_GOOGLE_API_KEY in production');
  });

  it('falha de resolução informa apenas o alvo, sem vazar referência ou erro do provider', async () => {
    const secretManager: SecretManagerPort = {
      accessSecretVersion: jest.fn().mockRejectedValue(new Error(`permission denied for ${ref}`)),
    };

    let message = '';
    try {
      await resolveSecretReferences({ NODE_ENV: 'production', SECRET_GOOGLE_API_KEY: ref }, secretManager);
    } catch (error) {
      message = error instanceof Error ? error.message : String(error);
    }

    expect(message).toBe('Failed to resolve managed secret for GOOGLE_API_KEY');
    expect(message).not.toContain(ref);
    expect(message).not.toContain('permission denied');
  });
});
