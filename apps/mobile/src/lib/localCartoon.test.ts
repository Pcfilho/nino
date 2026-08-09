import AsyncStorage from '@react-native-async-storage/async-storage';

jest.mock('expo-file-system', () => {
  const files = new Map<string, string>();
  const directories = new Set<string>();
  const state = { failDownload: false, failMidStream: false, downloadTargets: [] as string[] };

  function toUri(part: unknown): string {
    if (typeof part === 'string') return part;
    return String((part as { uri: string }).uri);
  }

  function join(parts: unknown[]): string {
    return parts
      .map(toUri)
      .map((part, index) => (index === 0 ? part.replace(/\/$/, '') : part.replace(/^\//, '')))
      .join('/');
  }

  class MockDirectory {
    uri: string;
    constructor(...parts: unknown[]) {
      this.uri = join(parts);
    }
    get exists() {
      return directories.has(this.uri);
    }
    create() {
      directories.add(this.uri);
    }
    delete() {
      directories.delete(this.uri);
      [...files.keys()].forEach((key) => {
        if (key.startsWith(`${this.uri}/`)) files.delete(key);
      });
    }
  }

  class MockFile {
    uri: string;
    constructor(...parts: unknown[]) {
      this.uri = join(parts);
    }
    get exists() {
      return files.has(this.uri);
    }
    delete() {
      files.delete(this.uri);
    }
    async move(destination: MockFile, options?: { overwrite?: boolean }) {
      if (files.has(destination.uri) && !options?.overwrite) {
        throw new Error('DestinationAlreadyExists');
      }
      const content = files.get(this.uri);
      files.delete(this.uri);
      if (content !== undefined) files.set(destination.uri, content);
      this.uri = destination.uri;
    }
    static downloadFileAsync = jest.fn(async (url: string, destination: MockFile) => {
      state.downloadTargets.push(destination.uri);
      if (state.failDownload) throw new Error('UnableToDownload: 403');
      if (state.failMidStream) {
        files.set(destination.uri, 'bytes-parciais');
        throw new Error('UnableToDownload: conexão caiu');
      }
      files.set(destination.uri, `bytes-of:${url}`);
      return destination;
    });
  }

  return {
    Directory: MockDirectory,
    File: MockFile,
    Paths: { get document() { return new MockDirectory('file:///document'); } },
    __fs: { files, directories, state },
  };
});

const fs = (jest.requireMock('expo-file-system') as {
  __fs: {
    files: Map<string, string>;
    directories: Set<string>;
    state: { failDownload: boolean; failMidStream: boolean; downloadTargets: string[] };
  };
  File: { downloadFileAsync: jest.Mock };
});

import {
  deleteAllCartoons,
  deleteCartoon,
  getCartoon,
  getLatestCartoon,
  listCartoons,
  saveCartoon,
} from './localCartoon';
import { getPendingGeneration, markGenerationPending } from './pendingGeneration';

const INDEX_KEY = 'nino_local_cartoons_v1';

beforeEach(async () => {
  await AsyncStorage.clear();
  fs.__fs.files.clear();
  fs.__fs.directories.clear();
  fs.__fs.state.failDownload = false;
  fs.__fs.state.failMidStream = false;
  fs.__fs.state.downloadTargets.length = 0;
  fs.File.downloadFileAsync.mockClear();
});

describe('saveCartoon', () => {
  it('escreve os BYTES no device e registra o cartoon de forma consultável', async () => {
    const record = await saveCartoon('job-1', 'https://storage/portrait.png?X-Goog-Signature=abc');

    expect(record).toEqual({
      jobId: 'job-1',
      uri: 'file:///document/cartoons/job-1.png',
      createdAt: expect.any(String),
    });
    expect(fs.__fs.files.get('file:///document/cartoons/job-1.png')).toContain('bytes-of:');
    await expect(getCartoon('job-1')).resolves.toEqual(record);
    await expect(getLatestCartoon()).resolves.toEqual(record);
  });

  it('tira a extensão do PATH da signed URL, ignorando a query string', async () => {
    const record = await saveCartoon('job-2', 'https://storage/x.jpg?alt=media&sig=.png');
    expect(record?.uri).toBe('file:///document/cartoons/job-2.jpg');
  });

  it('é idempotente por jobId: salvar duas vezes mantém um único registro', async () => {
    await saveCartoon('job-1', 'https://storage/a.png');
    await saveCartoon('job-1', 'https://storage/b.png');

    await expect(listCartoons()).resolves.toHaveLength(1);
  });

  it('lista do mais novo para o mais antigo', async () => {
    await saveCartoon('job-antigo', 'https://storage/a.png');
    await saveCartoon('job-novo', 'https://storage/b.png');

    await expect(listCartoons()).resolves.toEqual([
      expect.objectContaining({ jobId: 'job-novo' }),
      expect.objectContaining({ jobId: 'job-antigo' }),
    ]);
  });

  it('devolve null sem lançar quando o download falha (URL expirada, disco cheio)', async () => {
    fs.__fs.state.failDownload = true;

    await expect(saveCartoon('job-1', 'https://storage/a.png')).resolves.toBeNull();
    await expect(listCartoons()).resolves.toEqual([]);
  });

  it('não deixa arquivo órfão no disco quando o download falha', async () => {
    fs.__fs.state.failMidStream = true;

    await saveCartoon('job-1', 'https://storage/a.png');

    expect(fs.__fs.files.has('file:///document/cartoons/job-1.png')).toBe(false);
    expect([...fs.__fs.files.keys()]).toEqual([]);
  });

  it('falha no meio de um RE-save não destrói o cartoon que já estava salvo', async () => {
    const original = await saveCartoon('job-1', 'https://storage/a.png');
    expect(original).not.toBeNull();
    fs.__fs.state.failMidStream = true;

    await expect(saveCartoon('job-1', 'https://storage/a.png')).resolves.toBeNull();

    expect(fs.__fs.files.get('file:///document/cartoons/job-1.png')).toBe(
      'bytes-of:https://storage/a.png',
    );
    await expect(getCartoon('job-1')).resolves.toEqual(original);
    expect([...fs.__fs.files.keys()].filter((key) => key.endsWith('.tmp'))).toEqual([]);
  });

  it('baixa para um temporário e só então promove ao nome final', async () => {
    await saveCartoon('job-1', 'https://storage/a.png');

    expect(fs.__fs.state.downloadTargets).toEqual(['file:///document/cartoons/job-1.tmp']);
    expect(fs.__fs.files.has('file:///document/cartoons/job-1.tmp')).toBe(false);
    expect(fs.__fs.files.has('file:///document/cartoons/job-1.png')).toBe(true);
  });

  it('re-salvar com outra extensão não deixa o arquivo antigo órfão', async () => {
    await saveCartoon('job-1', 'https://storage/a.png');
    await saveCartoon('job-1', 'https://storage/a.jpg');

    expect(fs.__fs.files.has('file:///document/cartoons/job-1.png')).toBe(false);
    await expect(getCartoon('job-1')).resolves.toMatchObject({
      uri: 'file:///document/cartoons/job-1.jpg',
    });
  });
});

describe('exclusão (retirada de consentimento)', () => {
  it('deleteCartoon apaga o arquivo e não deixa registro pendurado', async () => {
    await saveCartoon('job-1', 'https://storage/a.png');
    await saveCartoon('job-2', 'https://storage/b.png');

    await deleteCartoon('job-1');

    expect(fs.__fs.files.has('file:///document/cartoons/job-1.png')).toBe(false);
    await expect(getCartoon('job-1')).resolves.toBeNull();
    await expect(listCartoons()).resolves.toEqual([expect.objectContaining({ jobId: 'job-2' })]);
  });

  it('deleteAllCartoons apaga todo arquivo, o diretório e zera o índice', async () => {
    await saveCartoon('job-1', 'https://storage/a.png');
    await saveCartoon('job-2', 'https://storage/b.png');

    await deleteAllCartoons();

    expect(fs.__fs.files.size).toBe(0);
    expect(fs.__fs.directories.has('file:///document/cartoons')).toBe(false);
    await expect(listCartoons()).resolves.toEqual([]);
    await expect(AsyncStorage.getItem(INDEX_KEY)).resolves.toBeNull();
  });

  it('deleteAllCartoons derruba também o marcador de job em voo', async () => {
    await markGenerationPending('job-em-voo');

    await deleteAllCartoons();

    await expect(getPendingGeneration()).resolves.toBeNull();
  });
});

describe('índice', () => {
  it('descarta registro cujo arquivo sumiu do disco, e reescreve o índice', async () => {
    await saveCartoon('job-1', 'https://storage/a.png');
    fs.__fs.files.delete('file:///document/cartoons/job-1.png');

    await expect(listCartoons()).resolves.toEqual([]);
    await expect(AsyncStorage.getItem(INDEX_KEY)).resolves.toBeNull();
  });

  it('ordena por createdAt, não pela posição no índice', async () => {
    await AsyncStorage.setItem(
      INDEX_KEY,
      JSON.stringify([
        { jobId: 'job-antigo', uri: 'file:///a.png', createdAt: '2026-07-01T00:00:00.000Z' },
        { jobId: 'job-novo', uri: 'file:///b.png', createdAt: '2026-07-25T00:00:00.000Z' },
      ]),
    );
    fs.__fs.files.set('file:///a.png', 'x');
    fs.__fs.files.set('file:///b.png', 'y');

    await expect(listCartoons()).resolves.toEqual([
      expect.objectContaining({ jobId: 'job-novo' }),
      expect.objectContaining({ jobId: 'job-antigo' }),
    ]);
    await expect(getLatestCartoon()).resolves.toMatchObject({ jobId: 'job-novo' });
  });

  it('sobrevive a índice corrompido sem lançar', async () => {
    await AsyncStorage.setItem(INDEX_KEY, '{ isto não é json válido');

    await expect(listCartoons()).resolves.toEqual([]);
    await expect(getLatestCartoon()).resolves.toBeNull();
  });
});
