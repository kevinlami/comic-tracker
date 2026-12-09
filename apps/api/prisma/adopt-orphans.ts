/**
 * Atribui os registros sem dono (`userId = null`) ao usuário informado
 * pelo e-mail — os dados cadastrados antes do login multi-usuário.
 *
 * Uso: `ADOPT_EMAIL=usuario@email.com pnpm --filter api db:adopt`
 * (ou `pnpm --filter api db:adopt usuario@email.com`).
 *
 * Seguro de repetir: só transfere registros sem dono; nada é apagado.
 * Evita `upsert` com transação automática (falha no adapter PrismaPg sob
 * `tsx`), usando `findUnique` + `create` + `updateMany` na ordem.
 */
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/client.js';

const email = process.env.ADOPT_EMAIL ?? process.argv[2];

if (!email || email.trim().length === 0) {
  console.error(
    'E-mail do dono ausente. Uso: ADOPT_EMAIL=usuario@email.com pnpm --filter api db:adopt',
  );
  process.exit(1);
}

const adapter = new PrismaPg({
  connectionString: process.env.DATABASE_URL,
});
const prisma = new PrismaClient({ adapter });

async function main(): Promise<void> {
  const target = email.trim();

  let user = await prisma.user.findUnique({ where: { email: target } });
  if (!user) {
    user = await prisma.user.create({ data: { email: target } });
  }

  const comics = await prisma.comic.updateMany({
    where: { userId: null },
    data: { userId: user.id },
  });

  const sites = await prisma.site.updateMany({
    where: { userId: null },
    data: { userId: user.id },
  });

  console.log(`Usuário: ${user.email} (${user.id})`);
  console.log(`Quadrinhos adotados: ${comics.count}`);
  console.log(`Sites adotados: ${sites.count}`);
  console.log('Nada a fazer em uma tabela quando o valor for 0.');
}

main()
  .catch((error: unknown) => {
    console.error('Falha na adoção:', error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
