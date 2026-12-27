import { PrismaClient, Role } from '@prisma/client';
import * as bcrypt from 'bcrypt';

const prisma = new PrismaClient();

async function main() {
  const passwordHash = await bcrypt.hash('ChangeMe123!', 12);
  for (const user of [
    { name: 'Demo Employee', email: 'employee@example.com', role: Role.EMPLOYEE },
    { name: 'Demo Manager', email: 'manager@example.com', role: Role.MANAGER },
    { name: 'Demo Finance', email: 'finance@example.com', role: Role.FINANCE },
    { name: 'Demo Admin', email: 'admin@example.com', role: Role.ADMIN },
  ]) {
    await prisma.user.upsert({
      where: { email: user.email },
      update: {},
      create: { ...user, passwordHash },
    });
  }
}
main().finally(() => prisma.$disconnect());
