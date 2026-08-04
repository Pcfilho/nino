import { collectAccountStorageRefs } from './account-deletion.repository';

describe('collectAccountStorageRefs', () => {
  it('inclui artefatos comprovados do pet exclusivo, anexos e jobs sem pet do tutor', () => {
    const refs = collectAccountStorageRefs(
      'user-1',
      new Set(['pet-exclusive']),
      [{ attachments: [{ url: 'memory://exam' }] }],
      [
        {
          id: 'job-pet',
          petId: 'pet-exclusive',
          requestedBy: null,
          inputPhotoRef: 'memory://jobs/job-pet/input',
          result: {
            portraitUrl: 'memory://jobs/job-pet/heroi.png',
            bustUrl: 'memory://jobs/job-pet/bust.png',
            portraits: [{ expression: 'feliz', url: 'memory://jobs/job-pet/feliz.png' }],
          },
        },
        {
          id: 'job-detached',
          petId: null,
          requestedBy: 'user-1',
          // Era `memory://pre-upload/original.jpg` — uma ref fora do padrão `jobs/<id>/input`,
          // que a cerca de segurança agora recusa (ver o teste da ref plantada). Não existe rota
          // de pre-upload: todo input real é gravado pelo servidor sob a chave do próprio job.
          inputPhotoRef: 'memory://jobs/job-detached/input',
          result: { portraitUrl: 'memory://jobs/job-detached/heroi.png' },
        },
      ],
    );

    expect(new Set(refs)).toEqual(new Set([
      'memory://exam',
      'memory://jobs/job-pet/input',
      'memory://jobs/job-pet/heroi.png',
      'memory://jobs/job-pet/bust.png',
      'memory://jobs/job-pet/feliz.png',
      'memory://jobs/job-detached/input',
      'memory://jobs/job-detached/heroi.png',
    ]));
  });

  it('preserva cartoon e set de pet compartilhado, removendo só a entrada original do tutor', () => {
    const refs = collectAccountStorageRefs(
      'user-1',
      new Set(),
      [],
      [{
        id: 'job-shared',
        petId: 'pet-shared',
        requestedBy: 'user-1',
        inputPhotoRef: 'memory://jobs/job-shared/input',
        result: {
          portraitUrl: 'memory://jobs/job-shared/heroi.png',
          portraits: [{ expression: 'feliz', url: 'memory://jobs/job-shared/feliz.png' }],
        },
      }],
    );

    expect(refs).toEqual(['memory://jobs/job-shared/input']);
  });

  /**
   * SEGURANÇA. `inputPhotoRef` vem do corpo do enqueue — o cliente escolhe a string, e o portão
   * do enqueue (`storage.owns`) aceita qualquer chave do bucket. Sem a cerca, bastaria enfileirar
   * um job apontando para o anexo médico de outra pessoa e excluir a própria conta para destruí-lo.
   */
  it('NÃO apaga ref arbitrária que o cliente plantou em inputPhotoRef', () => {
    const alvoDaVitima = 'memory://medical-records/pet-da-vitima/rec/exame.pdf';
    const refs = collectAccountStorageRefs(
      'atacante',
      new Set(['pet-do-atacante']),
      [],
      [
        {
          id: 'job-plantado',
          petId: 'pet-do-atacante',
          requestedBy: 'atacante',
          inputPhotoRef: alvoDaVitima,
          result: null,
        },
        {
          id: 'job-sem-pet',
          petId: null,
          requestedBy: 'atacante',
          inputPhotoRef: alvoDaVitima,
          result: null,
        },
      ],
    );

    expect(refs).not.toContain(alvoDaVitima);
    expect(refs).toEqual([]);
  });

  it('não apaga cartoon reutilizado como input por um mini-set de pet compartilhado', () => {
    const refs = collectAccountStorageRefs(
      'user-1',
      new Set(),
      [],
      [{
        id: 'job-mini-set',
        petId: 'pet-shared',
        requestedBy: 'user-1',
        inputPhotoRef: 'memory://jobs/source/heroi.png',
        result: { portraitUrl: 'memory://jobs/job-mini-set/soninho.png' },
      }],
    );

    expect(refs).toEqual([]);
  });
});
