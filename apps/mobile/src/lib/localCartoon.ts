import AsyncStorage from '@react-native-async-storage/async-storage';
import { Directory, File, Paths } from 'expo-file-system';

import { clearPendingGeneration } from './pendingGeneration';


export interface LocalCartoon {
  jobId: string;
  uri: string;
  createdAt: string;
}

const INDEX_KEY = 'nino_local_cartoons_v1';
const DIRECTORY_NAME = 'cartoons';
const DEFAULT_EXTENSION = '.png';
const TEMPORARY_SUFFIX = '.tmp';

function cartoonsDirectory(): Directory {
  return new Directory(Paths.document, DIRECTORY_NAME);
}

function ensureDirectory(): Directory {
  const directory = cartoonsDirectory();
  if (!directory.exists) directory.create({ intermediates: true, idempotent: true });
  return directory;
}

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
  }
}

function fileExists(uri: string): boolean {
  try {
    return new File(uri).exists;
  } catch {
    return true;
  }
}

function deleteFile(uri: string): void {
  try {
    const file = new File(uri);
    if (file.exists) file.delete();
  } catch {
  }
}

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
    const downloaded = await File.downloadFileAsync(remoteUrl, temporary, { idempotent: true });
    await downloaded.move(destination, { overwrite: true });
    if (previous && previous.uri !== destination.uri) deleteFile(previous.uri);
    const record: LocalCartoon = {
      jobId,
      uri: destination.uri,
      createdAt: new Date().toISOString(),
    };
    await writeIndex([record, ...existing.filter((entry) => entry.jobId !== jobId)]);
    return record;
  } catch {
    if (temporaryUri) deleteFile(temporaryUri);
    return null;
  }
}

export async function listCartoons(): Promise<LocalCartoon[]> {
  const records = await readIndex();
  const alive = records.filter((record) => fileExists(record.uri));
  if (alive.length !== records.length) await writeIndex(alive);
  return [...alive].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function getCartoon(jobId: string): Promise<LocalCartoon | null> {
  const records = await listCartoons();
  return records.find((record) => record.jobId === jobId) ?? null;
}

export async function getLatestCartoon(): Promise<LocalCartoon | null> {
  const [latest] = await listCartoons();
  return latest ?? null;
}

export async function deleteCartoon(jobId: string): Promise<void> {
  const records = await readIndex();
  const target = records.find((record) => record.jobId === jobId);
  if (target) deleteFile(target.uri);
  await writeIndex(records.filter((record) => record.jobId !== jobId));
}

export async function deleteAllCartoons(): Promise<void> {
  await clearPendingGeneration();
  const records = await readIndex();
  records.forEach((record) => deleteFile(record.uri));
  try {
    const directory = cartoonsDirectory();
    if (directory.exists) directory.delete();
  } catch {
  }
  await writeIndex([]);
}
