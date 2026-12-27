import { BadRequestException, Controller, Delete, Get, HttpCode, NotFoundException, Param, ParseUUIDPipe, Post, Query, Res, StreamableFile, UploadedFiles, UseInterceptors } from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { createHash } from 'crypto';
import { Response } from 'express';
import { readFile } from 'fs/promises';
import { memoryStorage } from 'multer';
import sharp from 'sharp';
import { PrismaService } from './prisma.service';
import { receiptPath, StorageService } from './storage.service';
import { UserId } from './user-id.decorator';

const allowed = new Set(['image/jpeg', 'image/png', 'image/webp']);

@Controller()
export class ReceiptsController {
  constructor(private prisma: PrismaService, private storage: StorageService) {}

  @Post('expenses/:id/receipts')
  @UseInterceptors(FilesInterceptor('files', 10, {
    // Held in memory, so a rejected upload never reaches the disk.
    storage: memoryStorage(),
    limits: { fileSize: 8 * 1024 * 1024 },
    fileFilter: (_req, file, cb) => allowed.has(file.mimetype) ? cb(null, true) : cb(new BadRequestException('Only JPEG, PNG, WebP images are accepted'), false),
  }))
  async upload(@UserId() ownerId: string, @Param('id', ParseUUIDPipe) expenseId: string, @UploadedFiles() files: Express.Multer.File[]) {
    if (!files?.length) throw new BadRequestException('No files uploaded');
    if (!(await this.prisma.expenseItem.count({ where: { id: expenseId, travel: { ownerId } } }))) throw new NotFoundException();

    // Decode everything before saving anything. Re-encoding also strips metadata such as GPS.
    const images: { originalName: string; data: Buffer }[] = [];
    for (const file of files) {
      const data = await sharp(file.buffer).rotate().flatten({ background: '#ffffff' }).jpeg({ quality: 88 }).toBuffer()
        .catch(() => { throw new BadRequestException(`Not a readable image: ${file.originalname}`); });
      images.push({ originalName: file.originalname, data });
    }

    const stored: string[] = [];
    try {
      const rows = [];
      for (const { originalName, data } of images) {
        const storageName = await this.storage.save(data);
        stored.push(storageName);
        rows.push({ expenseId, originalName, storageName, mimeType: 'image/jpeg', sizeBytes: data.length, sha256: createHash('sha256').update(data).digest('hex') });
      }
      return await this.prisma.receipt.createManyAndReturn({ data: rows });
    } catch (error) {
      await this.storage.remove(stored);
      throw error;
    }
  }

  @Get('receipts/:id/file')
  async file(@UserId() ownerId: string, @Param('id', ParseUUIDPipe) id: string, @Query('thumb') thumb: string | undefined, @Res({ passthrough: true }) res: Response) {
    const receipt = await this.find(ownerId, id);
    const image = await readFile(receiptPath(receipt.storageName)).catch(() => { throw new NotFoundException('Receipt file is missing'); });
    const data = thumb ? await sharp(image).resize(240, 240, { fit: 'cover' }).jpeg({ quality: 70 }).toBuffer() : image;
    // A receipt never changes after upload, so the phone does not need to download it twice.
    res.setHeader('Cache-Control', 'private, max-age=31536000, immutable');
    return new StreamableFile(data, { type: receipt.mimeType, disposition: 'inline' });
  }

  @Delete('receipts/:id')
  @HttpCode(204)
  async remove(@UserId() ownerId: string, @Param('id', ParseUUIDPipe) id: string) {
    const receipt = await this.find(ownerId, id);
    await this.prisma.receipt.delete({ where: { id } });
    await this.storage.remove([receipt.storageName]);
  }

  private async find(ownerId: string, id: string) {
    const receipt = await this.prisma.receipt.findFirst({ where: { id, expense: { travel: { ownerId } } } });
    if (!receipt) throw new NotFoundException();
    return receipt;
  }
}
