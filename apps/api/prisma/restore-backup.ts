// Restores a backup ZIP into an existing account that has no trips yet.
// Photos go to STORAGE_ROOT, or to the Blob store when BLOB_READ_WRITE_TOKEN is set.
import { readFileSync } from 'fs';
import { BackupService } from '../src/backup.service';
import { PrismaService } from '../src/prisma.service';
import { StorageService } from '../src/storage.service';

const prisma = new PrismaService();

async function main() {
  const [file, email] = process.argv.slice(2);
  if (!file || !email) throw new Error('Usage: npm run backup:restore -- FILE.zip EMAIL');
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) throw new Error(`No account for ${email}. Create it first.`);
  const result = await new BackupService(prisma, new StorageService()).restore(user.id, readFileSync(file));
  console.log(`Restored ${result.travels} trips and ${result.photos} photos.`);
  if (result.missing.length) console.log(`Photos that the backup did not contain:\n${result.missing.join('\n')}`);
}

main()
  .catch(error => { console.error(error.message); process.exitCode = 1; })
  .finally(() => prisma.$disconnect());
