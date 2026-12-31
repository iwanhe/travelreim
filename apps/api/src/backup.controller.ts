import { Controller, Get, Logger, Res } from '@nestjs/common';
import { Response } from 'express';
import { pipeline } from 'stream/promises';
import { BackupService } from './backup.service';
import { UserId } from './user-id.decorator';

@Controller('backup')
export class BackupController {
  private readonly logger = new Logger(BackupController.name);
  constructor(private backup: BackupService) {}

  /** Streamed, because Vercel refuses other responses above 4.5 MB. */
  @Get()
  async download(@UserId() ownerId: string, @Res() res: Response) {
    const zip = await this.backup.create(ownerId);
    const day = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Jakarta' });
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="TRAVELREIM-cadangan-${day}.zip"`);
    res.setHeader('Cache-Control', 'no-store');
    // On failure the connection breaks, so the browser reports a failed download instead of keeping half a ZIP.
    await pipeline(zip, res).catch(error => { this.logger.error(`Backup not completed: ${error}`); res.destroy(); });
  }
}
