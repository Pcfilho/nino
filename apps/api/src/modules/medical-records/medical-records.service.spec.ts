import type {
  MedicalRecordRow,
  NewMedicalRecordRow,
} from '../../db/schema/medical-records';
import { InMemoryStorage } from '../generation/storage.port';
import type {
  MedicalRecordPatch,
  MedicalRecordsRepositoryPort,
} from './medical-records.repository.port';
import { MedicalRecordsService } from './medical-records.service';

const PET_ID = '018f47e2-7d9a-7f21-a506-4b6be6f27abe';
const USER_ID = '018f47e2-7d9a-7f21-a506-4b6be6f27abc';

class FakeMedicalRecordsRepo implements MedicalRecordsRepositoryPort {
  allowed = true;
  row: MedicalRecordRow | null = null;
  lastPatch: MedicalRecordPatch | null = null;
  /** Espião do que o service manda agendar — o agendamento em si agora é responsabilidade do
   * repositório real (mesma transação do UPDATE/soft delete, ver medical-records.repository.ts). */
  lastReplacedAttachmentUrls: readonly string[] | null = null;

  async canAccess() {
    return this.allowed;
  }

  async create(input: NewMedicalRecordRow) {
    if (!this.allowed) return null;
    this.row = {
      ...input,
      notes: input.notes ?? null,
      attachments: input.attachments ?? [],
      createdBy: input.createdBy ?? null,
      createdAt: new Date('2026-07-19T12:00:00Z'),
      updatedAt: new Date('2026-07-19T12:00:00Z'),
      deletedAt: null,
    };
    return this.row;
  }

  async list() {
    return this.allowed ? (this.row ? [this.row] : []) : null;
  }

  async find() {
    return this.allowed ? this.row : null;
  }

  async update(
    _id: string,
    _petId: string,
    _userId: string,
    patch: MedicalRecordPatch,
    replacedAttachmentUrls: readonly string[] = []
  ) {
    this.lastPatch = patch;
    this.lastReplacedAttachmentUrls = replacedAttachmentUrls;
    if (!this.row || !this.allowed) return null;
    this.row = { ...this.row, ...patch, updatedAt: new Date('2026-07-19T13:00:00Z') };
    return this.row;
  }

  async softDelete() {
    return this.allowed ? this.row : null;
  }
}

describe('MedicalRecordsService', () => {
  it('uploads manual attachments and returns only persisted metadata', async () => {
    const repo = new FakeMedicalRecordsRepo();
    const service = new MedicalRecordsService(repo, new InMemoryStorage('memory://medical'));

    const record = await service.create(PET_ID, USER_ID, {
      type: 'exam',
      title: 'Hemograma',
      occurredAt: '2026-07-18',
      notes: null,
      attachments: [
        {
          name: 'resultado.pdf',
          mimeType: 'application/pdf',
          dataUrl: 'data:application/pdf;base64,QUJD',
        },
      ],
    });

    expect(record?.attachments[0]).toMatchObject({
      name: 'resultado.pdf',
      mimeType: 'application/pdf',
    });
    expect(record?.attachments[0]?.url).toMatch(/^memory:\/\/medical\//);
    expect(record?.attachments[0]).not.toHaveProperty('dataUrl');
  });

  it('entrega attachment privado por URL materializada sem alterar o registro', async () => {
    const repo = new FakeMedicalRecordsRepo();
    const storage = new InMemoryStorage('memory://medical');
    const service = new MedicalRecordsService(repo, storage);
    const record = await service.create(PET_ID, USER_ID, {
      type: 'exam', title: 'Raio-X', occurredAt: '2026-07-18', notes: null,
      attachments: [{ name: 'xray.png', mimeType: 'image/png', dataUrl: 'data:image/png;base64,QUJD' }],
    });
    const persisted = repo.row!.attachments[0].url;
    jest.spyOn(storage, 'deliveryUrl').mockResolvedValueOnce('https://signed.example/xray');

    const view = await service.get(record!.id, PET_ID, USER_ID);

    expect(view?.attachments[0].url).toBe('https://signed.example/xray');
    expect(repo.row!.attachments[0].url).toBe(persisted);
  });

  it('does not upload when the tutor is not a pet member', async () => {
    const repo = new FakeMedicalRecordsRepo();
    repo.allowed = false;
    const storage = new InMemoryStorage('memory://medical');
    const put = jest.spyOn(storage, 'put');
    const service = new MedicalRecordsService(repo, storage);

    await expect(
      service.create(PET_ID, USER_ID, {
        type: 'other',
        title: 'Consulta',
        occurredAt: '2026-07-18',
        notes: null,
        attachments: [],
      })
    ).resolves.toBeNull();
    expect(put).not.toHaveBeenCalled();
  });

  it('preserves omitted PATCH fields', async () => {
    const repo = new FakeMedicalRecordsRepo();
    const service = new MedicalRecordsService(repo, new InMemoryStorage('memory://medical'));
    await service.create(PET_ID, USER_ID, {
      type: 'prescription',
      title: 'Receita',
      occurredAt: '2026-07-18',
      notes: 'manter',
      attachments: [],
    });

    await service.update(repo.row!.id, PET_ID, USER_ID, { title: 'Receita atualizada' });

    expect(repo.lastPatch).toEqual({ title: 'Receita atualizada', attachments: undefined });
    expect(repo.row?.notes).toBe('manter');
  });

  it('atualizar sem mexer em anexo não pede exclusão de nenhum anexo', async () => {
    const repo = new FakeMedicalRecordsRepo();
    const service = new MedicalRecordsService(repo, new InMemoryStorage('memory://medical'));
    await service.create(PET_ID, USER_ID, {
      type: 'exam',
      title: 'Hemograma',
      occurredAt: '2026-07-18',
      notes: null,
      attachments: [
        { name: 'a.pdf', mimeType: 'application/pdf', dataUrl: 'data:application/pdf;base64,QUJD' },
      ],
    });

    await service.update(repo.row!.id, PET_ID, USER_ID, { title: 'Hemograma revisado' });

    expect(repo.lastReplacedAttachmentUrls).toEqual([]);
  });

  it('atualizar com attachments pede exclusão de TODOS os anexos anteriores, não só dos que sumiram', async () => {
    // Defeito corrigido: o contrato de PATCH (medicalAttachmentInputSchema) não referencia um
    // anexo existente por id, só aceita bytes crus (`dataUrl`) — e uploadAttachments gera uma
    // chave nova por item mesmo quando o cliente reenvia o arquivo idêntico. Não existe forma de
    // o cliente dizer "mantém este": um PATCH com `attachments` é sempre a troca do conjunto
    // inteiro, então TODO anexo anterior fica órfão, mantido ou não na lista nova.
    const repo = new FakeMedicalRecordsRepo();
    const storage = new InMemoryStorage('memory://medical');
    const service = new MedicalRecordsService(repo, storage);
    await service.create(PET_ID, USER_ID, {
      type: 'exam',
      title: 'Hemograma',
      occurredAt: '2026-07-18',
      notes: null,
      attachments: [
        { name: 'mantido.pdf', mimeType: 'application/pdf', dataUrl: 'data:application/pdf;base64,QUJD' },
        { name: 'antigo.pdf', mimeType: 'application/pdf', dataUrl: 'data:application/pdf;base64,QUJD' },
      ],
    });
    const [mantidoUrl, antigoUrl] = repo.row!.attachments.map((a) => a.url);

    await service.update(repo.row!.id, PET_ID, USER_ID, {
      attachments: [
        { name: 'mantido.pdf', mimeType: 'application/pdf', dataUrl: 'data:application/pdf;base64,QUJD' },
        { name: 'novo.pdf', mimeType: 'application/pdf', dataUrl: 'data:application/pdf;base64,QUJD' },
      ],
    });

    expect(repo.lastReplacedAttachmentUrls).toEqual([mantidoUrl, antigoUrl]);
  });

  it('remover registro delega ao repositório, que agenda os anexos dele', async () => {
    // O agendamento em si aconteceu por baixo do soft delete, na mesma transação (ver
    // medical-records.repository.spec.ts) — aqui só interessa que o service não engole o
    // resultado nem inventa um `true` quando o repositório não encontrou a linha.
    const repo = new FakeMedicalRecordsRepo();
    const service = new MedicalRecordsService(repo, new InMemoryStorage('memory://medical'));
    await service.create(PET_ID, USER_ID, {
      type: 'exam',
      title: 'Hemograma',
      occurredAt: '2026-07-18',
      notes: null,
      attachments: [
        { name: 'laudo.pdf', mimeType: 'application/pdf', dataUrl: 'data:application/pdf;base64,QUJD' },
      ],
    });

    const removed = await service.remove(repo.row!.id, PET_ID, USER_ID);

    expect(removed).toBe(true);
  });

  it('registro inexistente não aciona nenhuma escrita', async () => {
    const repo = new FakeMedicalRecordsRepo();
    repo.allowed = false;
    const service = new MedicalRecordsService(repo, new InMemoryStorage('memory://medical'));

    await expect(service.remove('missing-id', PET_ID, USER_ID)).resolves.toBe(false);
    await expect(
      service.update('missing-id', PET_ID, USER_ID, { title: 'Novo título' })
    ).resolves.toBeNull();

    expect(repo.lastReplacedAttachmentUrls).toBeNull();
  });
});
