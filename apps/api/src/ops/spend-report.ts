import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';

import { AppModule } from '../app.module';
import { SpendRepository } from '../modules/spend/spend.repository';

function usd(value: number): string {
  return `US$ ${value.toFixed(4)}`;
}

function pct(part: number, total: number): string {
  if (total <= 0) return '—';
  return `${((part / total) * 100).toFixed(1)}%`;
}

async function main(): Promise<number> {
  const days = Number(process.argv[2] ?? '0');
  const until = new Date();
  const since = new Date();
  if (days > 0) {
    since.setUTCDate(since.getUTCDate() - days);
  } else {
    since.setUTCHours(0, 0, 0, 0);
  }

  const app = await NestFactory.createApplicationContext(AppModule);
  try {
    const report = await app.get(SpendRepository).byPurpose(since, until);
    const janela = days > 0 ? `últimos ${days} dias` : 'hoje (UTC)';
    process.stdout.write(`\nGasto por finalidade — ${janela}\n`);
    process.stdout.write(`  de ${since.toISOString()} até ${until.toISOString()}\n\n`);
    process.stdout.write(
      `  imagem (aquisição/regeração): ${usd(report.imageUsd)}  ${pct(report.imageUsd, report.totalUsd)}` +
        `  em ${report.imageCalls} chamada(s) de estágio\n`,
    );
    process.stdout.write(
      `  chat (Dr. Pet):               ${usd(report.chatUsd)}  ${pct(report.chatUsd, report.totalUsd)}` +
        `  em ${report.chatMessages} resposta(s)\n`,
    );
    process.stdout.write(`  TOTAL:                        ${usd(report.totalUsd)}\n\n`);
    if (report.estimatedUsd > 0) {
      process.stdout.write(
        `  ⚠ ${usd(report.estimatedUsd)} (${pct(report.estimatedUsd, report.totalUsd)}) é ESTIMATIVA, ` +
          `não número do provider — o cutout da Recraft não devolve usage por request.\n` +
          `    Reconcilie com a fatura antes de decidir política de orçamento.\n\n`,
      );
    }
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
      process.stderr.write(`\nSPEND REPORT FALHOU\n  ${message}\n`);
      process.exit(1);
    });
}
