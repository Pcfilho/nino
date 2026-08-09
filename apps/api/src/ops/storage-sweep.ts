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

if (require.main === module) {
  main()
    .then((code) => process.exit(code))
    .catch((error: unknown) => {
      const message = error instanceof Error ? (error.stack ?? error.message) : String(error);
      process.stderr.write(`\nSTORAGE SWEEP FALHOU\n  ${message}\n`);
      process.exit(1);
    });
}
