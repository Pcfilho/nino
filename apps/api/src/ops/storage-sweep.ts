/**
 * Entrypoint de linha de comando da varredura de storage (#392).
 *
 * A fila `storage_deletions` só é uma promessa cumprida se algo além do processo HTTP a esvaziar
 * de tempos em tempos — sem isso, todo objeto agendado (exclusão de conta, de pet, de registro
 * médico, expiração de geração anônima) fica pendurado para sempre. Este script é o corpo que um
 * agendador externo (cron, Cloud Run Job, Cloud Scheduler) pode invocar sem precisar subir o
 * servidor HTTP inteiro: sobe só o contexto Nest, pega o `StorageSweepService` já cabeado com
 * Drizzle + storage adapter reais, roda uma passada e sai.
 *
 * Uso:
 *   pnpm api storage:sweep --dry-run   # ENSAIO: não apaga nada, só mostra o que sairia
 *   pnpm api storage:sweep
 *
 * Dentro do container (Cloud Run Job da #422) o comando é OUTRO, e é isto que a #459 conserta:
 *   node dist/ops/storage-sweep.js
 * `pnpm api storage:sweep` não funciona lá porque `api` é alias do workspace RAIZ (a imagem só
 * carrega o pacote `@nino/api`) e porque `ts-node`/`tsx` são devDependencies, removidas pelo
 * `pnpm deploy --prod`. Por isso este arquivo mora em `src/ops/` e não numa pasta fora do build:
 * o que o agendador executa precisa ser o JavaScript compilado.
 *
 * Código de saída:
 *   0  passada concluída; nenhuma ref desistiu NESTA passada.
 *   1  processo quebrou, ou alguma ref esgotou `maxAttempts` nesta passada. É assim que um
 *      agendador externo percebe que existe objeto que deveria ter morrido e não morreu, sem
 *      depender de humano lendo log.
 *
 * O código 1 olha o DELTA, não o total pendente. Duas razões, e as duas doem: (a) um total faria
 * toda execução seguinte falhar para sempre depois da primeira desistência, e o alarme viraria
 * paisagem; (b) Cloud Run Job re-tenta task em falha (`--max-retries`, default 3), então um exit 1
 * permanente transformaria cada execução agendada em quatro passadas — o alarme e o mecanismo de
 * retry se comendo. Configure o Job com `--max-retries=0`: a próxima execução agendada já é a
 * retentativa, e o backoff da fila é quem decide quando cada ref volta a ser tentada.
 */
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';

import { AppModule } from '../app.module';
import { StorageSweepService, type StorageSweepReport } from '../modules/storage-retention/storage-sweep.service';

function log(message: string): void {
  const stamp = new Date().toISOString().slice(11, 19);
  process.stdout.write(`[${stamp}] ${message}\n`);
}

function printReport(report: StorageSweepReport): void {
  log('relatório da varredura:');
  log(`  apagados do bucket:           ${report.deleted}`);
  log(`  falharam (voltam a tentar):   ${report.failed}`);
  log(`  fora do adapter atual:        ${report.unaddressable}`);
  log(`  desistiram nesta passada:     ${report.exhausted}`);
  log(`  desistidas acumuladas:        ${report.exhaustedTotal}`);
  log(`  fotos originais descartadas:  ${report.consumedInputsExpired}`);
  log(`  gerações anônimas expiradas:  ${report.anonymousJobsExpired}`);
}

async function main(): Promise<number> {
  const dryRun = process.argv.includes('--dry-run');
  log(`storage sweep${dryRun ? ' (ENSAIO — nada será apagado)' : ''} — subindo contexto Nest…`);
  const app = await NestFactory.createApplicationContext(AppModule);
  try {
    const sweep = app.get(StorageSweepService);

    if (dryRun) {
      const preview = await sweep.preview();
      log('ensaio: o que a próxima passada apagaria do bucket');
      log(`  refs na fila, endereçáveis: ${preview.pending.length}`);
      log(`  refs fora do adapter atual: ${preview.unaddressable}`);
      log(`  desistidas acumuladas:      ${preview.exhaustedTotal}`);
      for (const ref of preview.pending.slice(0, 20)) log(`    - ${ref}`);
      if (preview.pending.length > 20) log(`    … e mais ${preview.pending.length - 20}`);
      log('  (a expiração por prazo não é simulada — ver o comentário de `preview()`)');
      // Ensaio nunca falha: ele existe para ser olhado, não para bloquear nada.
      return 0;
    }

    const report = await sweep.sweep();
    printReport(report);

    if (report.exhausted > 0) {
      log(`  ⚠ ${report.exhausted} ref(s) desistiram nesta passada e seguem no bucket — exigem intervenção humana.`);
      return 1;
    }
    if (report.exhaustedTotal > 0) {
      log(`  ⚠ ${report.exhaustedTotal} ref(s) já desistidas continuam na tabela (nenhuma nova nesta passada).`);
    }
    log('  ✓ fila drenada, nada desistiu nesta passada.');
    return 0;
  } finally {
    await app.close();
  }
}

// Só executa quando ESTE arquivo é o entrypoint. Agora que os ops moram dentro de `src/` e vão
// compilados para `dist/ops/` (#459), um barrel ou um require exploratório sobre `dist/**` passaria
// a APAGAR objeto do bucket por acidente — e essa exclusão não tem desfazer.
if (require.main === module) {
  main()
    .then((code) => process.exit(code))
    .catch((error: unknown) => {
      const message = error instanceof Error ? (error.stack ?? error.message) : String(error);
      process.stderr.write(`\nSTORAGE SWEEP FALHOU\n  ${message}\n`);
      process.exit(1);
    });
}
