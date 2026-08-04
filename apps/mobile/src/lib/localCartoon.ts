import AsyncStorage from '@react-native-async-storage/async-storage';
import { Directory, File, Paths } from 'expo-file-system';

import { clearPendingGeneration } from './pendingGeneration';

/**
 * Guarda local do cartoon (#339, spec-06 §9.4).
 *
 * O `portraitUrl` entregue pelo poll é uma **signed URL com TTL de 1h**
 * (`docs/backend/generation-funnel-contract.md` §1.2, armadilha nº 3): guardar a URL não é
 * guardar o cartoon. Este módulo baixa os BYTES para o document directory do app assim que a
 * geração conclui, antes de qualquer decisão de conta, e mantém um índice consultável
 * (`uri` + `jobId` + `createdAt`) para que uma tela posterior consiga mostrar o presente.
 *
 * O arquivo é apagável: a retirada de consentimento precisa conseguir erguer o cartoon do
 * device (`deleteCartoon` / `deleteAllCartoons`). A metade servidor dessa exclusão é a #392.
 *
 * Nenhuma função deste módulo lança: o reveal é o clímax do funil e não pode quebrar porque o
 * disco encheu. Falha vira `null` / no-op, e o reveal segue com a URL remota.
 *
 * LACUNA DECLARADA (aberta na #339, NÃO fechada pela #347): o índice continua sem teto e nenhuma
 * tela mostra mais de um cartoon. A casa anônima serve só o MAIS RECENTE (`getLatestCartoon`),
 * que é o que a spec-06 §9.6 pede. Isso ganhou consequência com a #347: o ramo "de outro pet"
 * do sheet produz um segundo cartoon e faz o primeiro sumir da UI, ainda que o arquivo fique no
 * disco. Galeria, teto do índice e o que fazer com o cartoon do primeiro pet não foram grilados
 * e não aparecem nem no §9 nem nas lacunas do §12: é decisão de produto, e vai ao gate como
 * lacuna em vez de ser preenchida aqui em silêncio (§12, a lei desta seção).
 */

/** Registro de um cartoon salvo no device. É o que a #347 (casa anônima) consome. */
export interface LocalCartoon {
  /** jobId da geração que produziu o cartoon (chave do registro). */
  jobId: string;
  /** URI `file://` do arquivo no document directory. Serve direto em `<Image source={{ uri }} />`. */
  uri: string;
  /** ISO 8601 do momento em que o cartoon foi salvo no device. */
  createdAt: string;
}

const INDEX_KEY = 'nino_local_cartoons_v1';
const DIRECTORY_NAME = 'cartoons';
const DEFAULT_EXTENSION = '.png';
/**
 * Sufixo do arquivo de trabalho. O download NUNCA aponta para o nome final: no Android o corpo da
 * resposta é escrito direto no destino (`FileSystemDownload.kt`, `FileOutputStream(destination)`),
 * o que TRUNCA no lugar. Baixar por cima do nome final destruiria um cartoon bom se a conexão
 * caísse no meio. O `.tmp` nunca entra no índice, então nada aqui é visível para o resto do app.
 */
const TEMPORARY_SUFFIX = '.tmp';

function cartoonsDirectory(): Directory {
  return new Directory(Paths.document, DIRECTORY_NAME);
}

function ensureDirectory(): Directory {
  const directory = cartoonsDirectory();
  if (!directory.exists) directory.create({ intermediates: true, idempotent: true });
  return directory;
}

/**
 * Extensão vinda da URL assinada. A entrega de hoje é PNG (cutout Recraft), mas a signed URL
 * carrega query string, então a extensão sai do PATH, nunca da string inteira.
 */
function extensionFromUrl(url: string): string {
  const path = url.split('?')[0]?.split('#')[0] ?? '';
  const match = /\.(png|jpg|jpeg|webp)$/i.exec(path);
  return match ? `.${match[1].toLowerCase()}` : DEFAULT_EXTENSION;
}

function isLocalCartoon(value: unknown): value is LocalCartoon {
  if (typeof value !== 'object' || value === null) return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.jobId === 'string' &&
    typeof record.uri === 'string' &&
    typeof record.createdAt === 'string'
  );
}

async function readIndex(): Promise<LocalCartoon[]> {
  try {
    const raw = await AsyncStorage.getItem(INDEX_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter(isLocalCartoon) : [];
  } catch {
    return [];
  }
}

async function writeIndex(records: LocalCartoon[]): Promise<void> {
  try {
    if (records.length === 0) await AsyncStorage.removeItem(INDEX_KEY);
    else await AsyncStorage.setItem(INDEX_KEY, JSON.stringify(records));
  } catch {
    // Índice é best-effort: um write falho não pode derrubar o reveal.
  }
}

function fileExists(uri: string): boolean {
  try {
    return new File(uri).exists;
  } catch {
    // Sem acesso ao FS (ambiente de teste sem módulo nativo), tratamos como presente: apagar
    // um registro válido por causa de uma leitura que falhou é pior que mantê-lo.
    return true;
  }
}

function deleteFile(uri: string): void {
  try {
    const file = new File(uri);
    if (file.exists) file.delete();
  } catch {
    // Arquivo já sumiu (ou FS indisponível): o registro sai do índice de qualquer forma.
  }
}

/**
 * Baixa os bytes do cartoon para o device e registra no índice.
 *
 * Idempotente por `jobId`: chamar duas vezes para o mesmo job substitui o arquivo e mantém
 * um único registro. Devolve `null` quando não foi possível salvar (rede, disco, URL expirada)
 * — nunca lança.
 *
 * ATÔMICO: o download vai para um `.tmp` e só vira o arquivo final por `move()`, depois do
 * último byte. Isso é o que garante a promessa de idempotência acima nas DUAS plataformas — no
 * Android o download escreve direto no destino e trunca no lugar, então re-salvar um jobId já
 * salvo e falhar no meio destruiria a única cópia que o tutor tem. O destino só é substituído
 * por um arquivo completo; uma falha deixa o cartoon anterior exatamente como estava.
 */
export async function saveCartoon(jobId: string, remoteUrl: string): Promise<LocalCartoon | null> {
  if (!jobId || !remoteUrl) return null;
  const existing = await readIndex();
  const previous = existing.find((entry) => entry.jobId === jobId) ?? null;
  let temporaryUri: string | null = null;
  try {
    const directory = ensureDirectory();
    const destination = new File(directory, `${jobId}${extensionFromUrl(remoteUrl)}`);
    const temporary = new File(directory, `${jobId}${TEMPORARY_SUFFIX}`);
    temporaryUri = temporary.uri;
    // `idempotent` só cobre o `.tmp`: sobra de uma tentativa interrompida antes, que ninguém mais
    // referencia. O arquivo final nunca é o alvo do download.
    const downloaded = await File.downloadFileAsync(remoteUrl, temporary, { idempotent: true });
    await downloaded.move(destination, { overwrite: true });
    // Re-salvar o mesmo job a partir de uma URL com outra extensão deixaria o arquivo antigo
    // órfão no disco, fora do índice e invisível para a exclusão de consentimento.
    if (previous && previous.uri !== destination.uri) deleteFile(previous.uri);
    const record: LocalCartoon = {
      jobId,
      uri: destination.uri,
      createdAt: new Date().toISOString(),
    };
    await writeIndex([record, ...existing.filter((entry) => entry.jobId !== jobId)]);
    return record;
  } catch {
    // O que pode ter sobrado é o `.tmp` (parcial ou completo, se o `move` é que falhou). Ele não
    // está no índice, então seria lixo invisível para a exclusão de consentimento.
    if (temporaryUri) deleteFile(temporaryUri);
    return null;
  }
}

/**
 * Cartoons salvos, do mais novo para o mais antigo.
 *
 * A ordem é do `createdAt`, não da posição no índice: quem consome (a #347) pode confiar no
 * campo, e não numa ordem de inserção que qualquer escrita futura poderia mudar sem avisar.
 * Empate resolve pela ordem de inserção (o `sort` do JS é estável).
 *
 * Autolimpeza: registro cujo arquivo sumiu do disco (usuário limpou dados, backup restaurado
 * sem os arquivos) é removido do índice na leitura — o índice nunca devolve registro pendurado.
 */
export async function listCartoons(): Promise<LocalCartoon[]> {
  const records = await readIndex();
  const alive = records.filter((record) => fileExists(record.uri));
  if (alive.length !== records.length) await writeIndex(alive);
  // `createdAt` é ISO 8601 em UTC: comparar as strings já é comparar os instantes.
  return [...alive].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** Registro de um job específico, ou `null` se ele não está salvo neste device. */
export async function getCartoon(jobId: string): Promise<LocalCartoon | null> {
  const records = await listCartoons();
  return records.find((record) => record.jobId === jobId) ?? null;
}

/**
 * O cartoon mais recente salvo no device, pelo `createdAt`. É a porta de entrada da casa
 * anônima (#347).
 */
export async function getLatestCartoon(): Promise<LocalCartoon | null> {
  const [latest] = await listCartoons();
  return latest ?? null;
}

/** Apaga o arquivo e o registro de um cartoon. Retirada de consentimento passa por aqui. */
export async function deleteCartoon(jobId: string): Promise<void> {
  const records = await readIndex();
  const target = records.find((record) => record.jobId === jobId);
  if (target) deleteFile(target.uri);
  await writeIndex(records.filter((record) => record.jobId !== jobId));
}

/**
 * Apaga TODOS os cartoons locais e o índice. Metade local da retirada de consentimento (#392).
 *
 * Derruba junto o marcador de job em voo: sem isso, apagar tudo com uma geração em andamento
 * faria a próxima abertura baixar de volta exatamente o cartoon que o tutor acabou de mandar
 * apagar.
 */
export async function deleteAllCartoons(): Promise<void> {
  await clearPendingGeneration();
  const records = await readIndex();
  records.forEach((record) => deleteFile(record.uri));
  try {
    const directory = cartoonsDirectory();
    if (directory.exists) directory.delete();
  } catch {
    // Diretório já removido ou FS indisponível: o índice zera do mesmo jeito.
  }
  await writeIndex([]);
}
