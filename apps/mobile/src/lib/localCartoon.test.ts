import AsyncStorage from '@react-native-async-storage/async-storage';

// Filesystem em memória: o contrato de `localCartoon` é sobre BYTES no device (a signed URL
// expira em 1h, guardar a URL não guarda o cartoon), então o mock precisa distinguir "arquivo
// existe" de "registro existe" — é exatamente essa diferença que os testes de exclusão medem.
jest.mock('expo-file-system', () => {
  const files = new Map<string, string>();
  const directories = new Set<string>();
  // `failMidStream` reproduz o Android: o corpo da resposta vai direto pro destino
  // (`FileOutputStream(destination)`, que trunca no lugar) e SÓ ENTÃO a conexão cai. É a diferença
  // entre "não salvou" e "destruiu o que estava lá".
  // `downloadTargets` guarda a uri NO MOMENTO da chamada: `move()` muda a uri da instância, então
  // ler `mock.calls` depois mostraria o destino final e apagaria justamente o que se quer medir.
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
        // Android: os bytes parciais JÁ estão escritos quando o erro sobe.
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
    // Bytes, não a URL: o arquivo existe no disco depois da chamada.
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

  // No Android o corpo da resposta vai direto pro destino: uma falha no meio deixa um arquivo
  // truncado fora do índice, invisível para a exclusão de consentimento.
  it('não deixa arquivo órfão no disco quando o download falha', async () => {
    fs.__fs.state.failMidStream = true;

    await saveCartoon('job-1', 'https://storage/a.png');

    // Nem os bytes parciais (que caem no `.tmp`) nem o nome final sobram.
    expect(fs.__fs.files.has('file:///document/cartoons/job-1.png')).toBe(false);
    expect([...fs.__fs.files.keys()]).toEqual([]);
  });

  // A promessa "idempotente por jobId" só é verdade se o destino for substituído por um arquivo
  // COMPLETO. Baixando direto no nome final, o Android trunca no lugar e a única cópia do tutor
  // vira lixo — e pior, continua no índice, com `fileExists()` jurando que está viva.
  it('falha no meio de um RE-save não destrói o cartoon que já estava salvo', async () => {
    const original = await saveCartoon('job-1', 'https://storage/a.png');
    expect(original).not.toBeNull();
    fs.__fs.state.failMidStream = true;

    await expect(saveCartoon('job-1', 'https://storage/a.png')).resolves.toBeNull();

    // O arquivo bom continua bom, e o registro continua apontando pra ele.
    expect(fs.__fs.files.get('file:///document/cartoons/job-1.png')).toBe(
      'bytes-of:https://storage/a.png',
    );
    await expect(getCartoon('job-1')).resolves.toEqual(original);
    expect([...fs.__fs.files.keys()].filter((key) => key.endsWith('.tmp'))).toEqual([]);
  });

  // O download nunca aponta para o nome final — é isso que dá a atomicidade.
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

  // Sem isto, apagar tudo com uma geração em voo faria a próxima abertura retomar o job e
  // baixar de volta exatamente o cartoon que o tutor mandou apagar.
  it('deleteAllCartoons derruba também o marcador de job em voo', async () => {
    await markGenerationPending('job-em-voo');

    await deleteAllCartoons();

    await expect(getPendingGeneration()).resolves.toBeNull();
  });
});

describe('índice', () => {
  it('descarta registro cujo arquivo sumiu do disco, e reescreve o índice', async () => {
    await saveCartoon('job-1', 'https://storage/a.png');
    // Usuário limpou os dados do app / restaurou backup sem os arquivos.
    fs.__fs.files.delete('file:///document/cartoons/job-1.png');

    await expect(listCartoons()).resolves.toEqual([]);
    await expect(AsyncStorage.getItem(INDEX_KEY)).resolves.toBeNull();
  });

  // Contrato explícito pra #347: a ordem sai do `createdAt`, não da posição no índice. Sem isso,
  // "o cartoon mais recente" seria "o último que alguém escreveu primeiro na lista".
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
