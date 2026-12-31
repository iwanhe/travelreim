import { Controller, Get, Logger, Res } from '@nestjs/common';
import { Response } from 'express';
import { PdfService } from './pdf.service';
import { PrismaService } from './prisma.service';
import { Public } from './public.decorator';
import { StorageService } from './storage.service';

@Controller('health')
export class HealthController {
  private readonly logger = new Logger(HealthController.name);
  constructor(private prisma: PrismaService, private storage: StorageService, private pdf: PdfService) {}

  /** Says which part is broken, without details; those go to the log. */
  @Public()
  @Get()
  async health(@Res({ passthrough: true }) res: Response) {
    const parts = { database: () => this.prisma.user.count(), storage: () => this.storage.check(), pdf: () => this.pdf.check() };
    const checks: Record<string, boolean> = {};
    await Promise.all(Object.entries(parts).map(async ([name, check]) => {
      try { await check(); checks[name] = true; }
      catch (error) { checks[name] = false; this.logger.error(`${name}: ${error}`); }
    }));
    const ok = Object.values(checks).every(Boolean);
    res.status(ok ? 200 : 503);
    return { status: ok ? 'ok' : 'error', checks };
  }
}
