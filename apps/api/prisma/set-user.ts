// Creates the account, or resets its password if the email already exists.
// The password is read from stdin so that it never lands in the shell history or process list.
import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { readFileSync } from 'fs';

const prisma = new PrismaClient();

async function main() {
  const [email, name] = process.argv.slice(2);
  if (!email?.includes('@')) throw new Error('Usage: npm run user:set -- EMAIL [NAME]');
  const password = readFileSync(0, 'utf8').replace(/\r?\n$/, '');
  if (password.length < 12) throw new Error('The password must have at least 12 characters');
  const passwordHash = await bcrypt.hash(password, 12);
  await prisma.user.upsert({
    where: { email },
    update: { passwordHash, ...(name ? { name } : {}) },
    create: { email, name: name ?? email.split('@')[0], passwordHash },
  });
  console.log(`Account ready: ${email}`);
}

main()
  .catch(error => { console.error(error.message); process.exitCode = 1; })
  .finally(() => prisma.$disconnect());
