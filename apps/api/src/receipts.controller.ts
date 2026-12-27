import { BadRequestException, Controller, ForbiddenException, Param, Post, Req, UploadedFiles, UseInterceptors } from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { PrismaService } from './prisma.service';
import { diskStorage } from 'multer';
import { extname, join } from 'path';
import { mkdirSync, createReadStream } from 'fs';
import { createHash } from 'crypto';
import { promisify } from 'util';
import { pipeline } from 'stream';
import sharp from 'sharp';

const pipe = promisify(pipeline);
const allowed = new Set(['image/jpeg','image/png','image/webp']);

@Controller()
export class ReceiptsController {
  constructor(private prisma: PrismaService) {}

  @Post('expenses/:id/receipts')
  @UseInterceptors(FilesInterceptor('files', 10, {
    storage: diskStorage({
      destination: (_req, _file, cb) => {
        const dir = join(process.env.STORAGE_ROOT ?? '/var/lib/travelreim', 'receipts');
        mkdirSync(dir, { recursive: true }); cb(null, dir);
      },
      filename: (_req, file, cb) => cb(null, `${crypto.randomUUID()}${extname(file.originalname).toLowerCase()}`),
    }),
    limits: { fileSize: 8 * 1024 * 1024 },
    fileFilter: (_req, file, cb) => allowed.has(file.mimetype) ? cb(null, true) : cb(new BadRequestException('Only JPEG, PNG, WebP images are accepted'), false),
  }))
  async upload(@Req() req: any, @Param('id') expenseId: string, @UploadedFiles() files: Express.Multer.File[]) {
    if (!req.user?.sub) throw new ForbiddenException('Authentication required');
    if (!files?.length) throw new BadRequestException('No files uploaded');
    const expense = await this.prisma.expenseItem.findUnique({ where: { id: expenseId }, include: { travel: true } });
    if (!expense || expense.travel.employeeId !== req.user.sub || !['DRAFT','REVISION_REQUIRED'].includes(expense.travel.status)) {
      throw new ForbiddenException();
    }
    const result = [];
    for (const file of files) {
      // Re-encode to strip metadata and normalize image; original upload is replaced.
      const normalized = await sharp(file.path).rotate().jpeg({ quality: 88 }).toBuffer();
      const normalizedPath = file.path.replace(/\.[^.]+$/, '.jpg');
      require('fs').writeFileSync(normalizedPath, normalized);
      if (normalizedPath !== file.path) require('fs').unlinkSync(file.path);
      const hash = createHash('sha256').update(normalized).digest('hex');
      result.push(await this.prisma.receipt.create({
        data: { expenseId, originalName: file.originalname, storageName: normalizedPath.split('/').pop()!, mimeType: 'image/jpeg', sizeBytes: normalized.length, sha256: hash },
      }));
    }
    return result;
  }
}
