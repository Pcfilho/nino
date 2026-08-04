import { PromptRegistryService } from './prompt-registry.service';
import type { PromptRegistryRepositoryPort } from './prompt-registry.repository.port';

describe('PromptRegistryService', () => {
  it('resolve retorna a versão ativa persistida', async () => {
    const repo: PromptRegistryRepositoryPort = {
      findActive: jest.fn().mockResolvedValue({
        key: 'vision',
        version: 'vision-db-v8',
        content: 'prompt administrado',
      }),
    };

    await expect(new PromptRegistryService(repo).resolve('vision')).resolves.toEqual({
      key: 'vision',
      version: 'vision-db-v8',
      content: 'prompt administrado',
      source: 'database',
    });
  });

  it.each([
    ['sem versão ativa', null],
    ['banco indisponível', new Error('connection refused')],
  ])('resolve usa o embarcado quando %s', async (_case, repositoryResult) => {
    const findActive = repositoryResult instanceof Error
      ? jest.fn().mockRejectedValue(repositoryResult)
      : jest.fn().mockResolvedValue(repositoryResult);
    const repo: PromptRegistryRepositoryPort = { findActive };

    const resolved = await new PromptRegistryService(repo).resolve('vision');

    expect(resolved).toMatchObject({
      key: 'vision',
      version: 'vision-pet-identity-v7',
      source: 'embedded',
    });
    expect(resolved.content).toContain('extract the visual identity of a PET');
  });

  it('resolve o fallback versionado do Dr. Pet', async () => {
    const repo: PromptRegistryRepositoryPort = { findActive: jest.fn().mockResolvedValue(null) };

    const resolved = await new PromptRegistryService(repo).resolve('drpet');

    expect(resolved).toMatchObject({ key: 'drpet', version: 'drpet-teleorientation-v2', source: 'embedded' });
    expect(resolved.content).toContain('nunca diagnostica');
    expect(resolved.content).toContain('EMERGÊNCIA exige atendimento veterinário imediato');
  });
});
