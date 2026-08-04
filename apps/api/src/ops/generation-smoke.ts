/**
 * Smoke da geração — exercita o pipeline REAL de ponta a ponta sem device e sem App Attest (#401).
 *
 * O selo "vale instalar" era o Paulo tocando o botão num telefone. Este script é esse selo virando
 * comando. Ele NÃO é um teste de unidade: fala HTTP com uma API de verdade, e só declara sucesso
 * quando o retrato existe como imagem — não quando o enqueue devolve 202.
 *
 * Uso (ver docs/backend/generation-smoke.md):
 *   pnpm api generation:smoke
 *
 * Configuração por env:
 *   SMOKE_API_ORIGIN        default http://localhost:8080
 *   SMOKE_PHOTO             caminho local, gs://… ou https://…  (default: gs://nino-assets/smoke/pet-fixture.jpg)
 *   SMOKE_APP_CHECK_TOKEN   valor do header X-Firebase-AppCheck (local: APP_CHECK_DEV_BYPASS_TOKEN)
 *   SMOKE_STYLE             pixar (default) | anime | aquarela | super-heroi
 *   SMOKE_MODE              single (default) | set
 *   SMOKE_TIMEOUT_MS        default 300000 (5 min — o pipeline real é lento)
 *   SMOKE_MIN_DIMENSION     default 256 (espelha GENERATION_QC_MIN_DIMENSION)
 */
import { readFile } from 'node:fs/promises';

import { Storage } from '@google-cloud/storage';
import { isGenerationGuardErrorCode } from '@nino/shared';
import sharp from 'sharp';

const ORIGIN = (process.env.SMOKE_API_ORIGIN ?? 'http://localhost:8080').replace(/\/$/, '');
const PHOTO = process.env.SMOKE_PHOTO ?? 'gs://nino-assets/smoke/pet-fixture.jpg';
const APP_CHECK_TOKEN = process.env.SMOKE_APP_CHECK_TOKEN;
const STYLE = process.env.SMOKE_STYLE ?? 'pixar';
const MODE = process.env.SMOKE_MODE ?? 'single';
const TIMEOUT_MS = Number(process.env.SMOKE_TIMEOUT_MS ?? 300_000);
const MIN_DIMENSION = Number(process.env.SMOKE_MIN_DIMENSION ?? 256);
const POLL_INTERVAL_MS = 2_000;

class SmokeFailure extends Error {}

function log(message: string): void {
  const stamp = new Date().toISOString().slice(11, 19);
  process.stdout.write(`[${stamp}] ${message}\n`);
}

/**
 * O fixture é a única peça que um humano precisa colocar uma vez: a vision tem que enxergar um pet
 * de verdade, e nenhuma imagem sintética passa pelo guard. Mantê-lo no GCS (e não no repo) evita
 * carregar foto de alguém no git e faz todos os agentes rodarem contra exatamente a mesma entrada.
 */
async function loadPhotoAsDataUrl(source: string): Promise<string> {
  if (source.startsWith('data:')) return source;

  if (source.startsWith('gs://')) {
    const [, bucket, ...rest] = source.match(/^gs:\/\/([^/]+)\/(.+)$/) ?? [];
    if (!bucket || rest.length === 0) throw new SmokeFailure(`SMOKE_PHOTO gs:// inválido: ${source}`);
    const key = rest.join('/');
    try {
      const [bytes] = await new Storage().bucket(bucket).file(key).download();
      return toDataUrl(bytes);
    } catch (error) {
      throw new SmokeFailure(
        `não consegui ler o fixture em ${source} (${(error as Error).message}).\n` +
        '  Setup de uma vez só: suba uma foto real de pet com\n' +
        `    gcloud storage cp <foto.jpg> ${source}\n` +
        '  Ou aponte para outra origem com SMOKE_PHOTO=<caminho|gs://…|https://…>.',
      );
    }
  }

  if (source.startsWith('http://') || source.startsWith('https://')) {
    const res = await fetch(source);
    if (!res.ok) throw new SmokeFailure(`fixture HTTP ${res.status} em ${source}`);
    return toDataUrl(Buffer.from(await res.arrayBuffer()));
  }

  try {
    return toDataUrl(await readFile(source));
  } catch (error) {
    throw new SmokeFailure(`não consegui ler o fixture local ${source}: ${(error as Error).message}`);
  }
}

function toDataUrl(bytes: Buffer): string {
  const mime = bytes.subarray(0, 8).toString('hex').startsWith('89504e47') ? 'image/png' : 'image/jpeg';
  return `data:${mime};base64,${bytes.toString('base64')}`;
}

interface JobView {
  id: string;
  status: 'queued' | 'processing' | 'done' | 'failed';
  portraitUrl: string | null;
  portraits?: Array<{ expression: string; url: string }> | null;
  error: string | null;
  identity: { species?: string | null; confidence?: number } | null;
  stage?: string;
  requestId?: string;
}

async function enqueue(photo: string, anonSessionId: string): Promise<string> {
  const res = await fetch(`${ORIGIN}/generation`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(APP_CHECK_TOKEN ? { 'X-Firebase-AppCheck': APP_CHECK_TOKEN } : {}),
    },
    body: JSON.stringify({
      photo,
      style: STYLE,
      mode: MODE,
      anonSessionId,
      consent: { acceptedAt: new Date().toISOString(), policyVersion: 'smoke-401' },
    }),
  });

  const body = (await res.json().catch(() => undefined)) as Record<string, unknown> | undefined;
  if (res.status !== 202) {
    throw new SmokeFailure(explainEnqueueFailure(res.status, body));
  }
  const jobId = body?.jobId;
  if (typeof jobId !== 'string') throw new SmokeFailure(`202 sem jobId: ${JSON.stringify(body)}`);
  return jobId;
}

/** Os modos de falha do enqueue são poucos e conhecidos; cada um tem uma saída diferente. */
function explainEnqueueFailure(status: number, body: Record<string, unknown> | undefined): string {
  const raw = JSON.stringify(body);
  if (status === 401) {
    return `enqueue 401 — App Check recusou. ${raw}\n` +
      '  Contra prod isso é esperado: só device com App Attest passa (é o problema da #401).\n' +
      '  Local: suba a API com APP_CHECK_DEV_BYPASS_TOKEN e passe o mesmo valor em SMOKE_APP_CHECK_TOKEN.';
  }
  if (status === 429) {
    return typeof body?.code === 'string'
      ? `enqueue 429 — cota estourada (${body.code}, limite ${String(body.limit)}). Vira à meia-noite UTC. ${raw}`
      : `enqueue 429 — rate-limit de burst (3/min por identidade). Espere e rode de novo. ${raw}`;
  }
  return `enqueue HTTP ${status}: ${raw}`;
}

async function pollUntilSettled(jobId: string): Promise<JobView> {
  const deadline = Date.now() + TIMEOUT_MS;
  let lastStage: string | undefined;

  while (Date.now() < deadline) {
    const res = await fetch(`${ORIGIN}/generation/${jobId}`);
    if (!res.ok) throw new SmokeFailure(`poll HTTP ${res.status} para o job ${jobId}`);
    const job = (await res.json()) as JobView;

    if (job.stage !== lastStage) {
      lastStage = job.stage;
      log(`  status=${job.status}${job.stage ? ` stage=${job.stage}` : ''}`);
    }
    if (job.status === 'done' || job.status === 'failed') return job;

    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
  }

  throw new SmokeFailure(
    `timeout de ${TIMEOUT_MS} ms sem o job ${jobId} chegar a done/failed. ` +
    'Pipeline travado ou provider muito lento.',
  );
}

/**
 * A asserção que dá sentido ao smoke. 202 não prova nada, e nem mesmo `done` prova: o gerador stub
 * também chega a `done`. O que prova é o BYTE — imagem real, do tamanho mínimo, com recorte de
 * fundo de verdade (alpha com frente E transparência), que é o produto que o usuário vê.
 */
async function assertRealPortrait(url: string, label: string): Promise<void> {
  if (url.startsWith('stub://')) {
    throw new SmokeFailure(
      `${label}: a API respondeu com o gerador STUB (${url}).\n` +
      '  O smoke existe para exercitar o pipeline pago — suba a API com GENERATION_MODE=real.',
    );
  }

  const bytes = url.startsWith('data:')
    ? Buffer.from(url.slice(url.indexOf(',') + 1), 'base64')
    : await downloadPortrait(url, label);

  if (bytes.length === 0) throw new SmokeFailure(`${label}: retrato veio com 0 byte`);

  const image = sharp(bytes, { failOn: 'warning' });
  const metadata = await image.metadata();
  if (!metadata.width || !metadata.height) {
    throw new SmokeFailure(`${label}: bytes não são uma imagem decodificável`);
  }
  if (metadata.width < MIN_DIMENSION || metadata.height < MIN_DIMENSION) {
    throw new SmokeFailure(
      `${label}: ${metadata.width}x${metadata.height} abaixo do mínimo de ${MIN_DIMENSION}px`,
    );
  }
  if (!metadata.hasAlpha) {
    throw new SmokeFailure(`${label}: sem canal alpha — o cutout do Recraft não rodou`);
  }

  const { data, info } = await image.ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  let hasForeground = false;
  let hasTransparency = false;
  for (let offset = info.channels - 1; offset < data.length; offset += info.channels) {
    const alpha = data[offset]!;
    if (alpha > 0) hasForeground = true;
    if (alpha < 255) hasTransparency = true;
    if (hasForeground && hasTransparency) break;
  }
  if (!hasForeground) throw new SmokeFailure(`${label}: imagem totalmente transparente`);
  if (!hasTransparency) throw new SmokeFailure(`${label}: alpha sem transparência — fundo não foi recortado`);

  log(`  ✓ ${label}: ${metadata.width}x${metadata.height} ${metadata.format}, alpha recortado, ${bytes.length} bytes`);
}

async function downloadPortrait(url: string, label: string): Promise<Buffer> {
  const res = await fetch(url);
  if (!res.ok) {
    throw new SmokeFailure(
      `${label}: portraitUrl respondeu HTTP ${res.status}. ` +
      'Em produção a URL é assinada com TTL de 1 h; expirada, refaça o poll.',
    );
  }
  return Buffer.from(await res.arrayBuffer());
}

async function main(): Promise<void> {
  log(`smoke da geração → ${ORIGIN} (style=${STYLE} mode=${MODE})`);
  if (!APP_CHECK_TOKEN) {
    log('  aviso: sem SMOKE_APP_CHECK_TOKEN — só funciona onde o App Check está desligado');
  }

  const photo = await loadPhotoAsDataUrl(PHOTO);
  log(`  fixture carregado de ${PHOTO}`);

  const anonSessionId = `smoke-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const startedAt = Date.now();
  const jobId = await enqueue(photo, anonSessionId);
  log(`  job ${jobId} enfileirado`);

  const job = await pollUntilSettled(jobId);

  if (job.status === 'failed') {
    // Um guard_* aponta o dedo para o FIXTURE, não para o pipeline: o servidor está saudável e
    // rejeitou a foto. Sem essa distinção, toda falha do smoke viraria caça ao bug errado.
    const culprit = isGenerationGuardErrorCode(job.error)
      ? '  A vision rejeitou a FOTO, não o pipeline — o servidor está de pé. Troque o fixture por\n' +
        '  uma foto de um único pet, nítida e bem iluminada.'
      : '  Falha do lado do servidor/provider. Ver docs/backend/generation-funnel-contract.md §4.';
    throw new SmokeFailure(
      `job ${jobId} falhou: error=${job.error} requestId=${job.requestId ?? '(ausente)'}\n${culprit}`,
    );
  }

  if (!job.portraitUrl) throw new SmokeFailure(`job ${jobId} chegou a done SEM portraitUrl`);

  // A identidade prova que a vision rodou de verdade — sem ela, o "done" poderia vir de um
  // caminho que pulou a leitura da foto.
  if (!job.identity?.species) {
    throw new SmokeFailure(
      `job ${jobId} chegou a done sem identity.species — a vision não produziu identidade. ` +
      `identity=${JSON.stringify(job.identity)}`,
    );
  }
  log(`  ✓ identidade: species=${job.identity.species} confidence=${job.identity.confidence ?? '?'}`);

  await assertRealPortrait(job.portraitUrl, 'retrato herói');
  for (const portrait of job.portraits ?? []) {
    if (portrait.url !== job.portraitUrl) await assertRealPortrait(portrait.url, `expressão ${portrait.expression}`);
  }

  const seconds = ((Date.now() - startedAt) / 1000).toFixed(1);
  log(`SMOKE VERDE — geração real completa em ${seconds}s (job ${jobId})`);
}

// Só executa quando ESTE arquivo é o entrypoint (#459) — ver o mesmo guarda em `storage-sweep.ts`.
if (require.main === module) {
  main().catch((error: unknown) => {
    const message = error instanceof Error ? error.message : String(error);
    process.stderr.write(`\nSMOKE VERMELHO\n  ${message}\n`);
    process.exit(1);
  });
}
