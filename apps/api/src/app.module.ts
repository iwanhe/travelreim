import { Module } from '@nestjs/common';
import type { StringValue } from 'ms';
import { ConfigModule } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerModule } from '@nestjs/throttler';
import { PrismaService } from './prisma.service';
import { HealthController } from './health.controller';
import { BackupController } from './backup.controller';
import { BackupService } from './backup.service';
import { AuthController } from './auth.controller';
import { TravelsController } from './travels.controller';
import { ExpensesController } from './expenses.controller';
import { ExcelService } from './excel.service';
import { PdfService } from './pdf.service';
import { ProfileController } from './profile.controller';
import { StorageService } from './storage.service';
import { ReceiptsController } from './receipts.controller';
import { JwtAuthGuard } from './auth.guard';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 10 }]),
    JwtModule.register({ secret: process.env.JWT_SECRET, signOptions: { expiresIn: (process.env.JWT_EXPIRES_IN ?? '30d') as StringValue } }),
  ],
  controllers: [HealthController, AuthController, TravelsController, ExpensesController, ReceiptsController, ProfileController, BackupController],
  providers: [PrismaService, PdfService, ExcelService, StorageService, BackupService, { provide: APP_GUARD, useClass: JwtAuthGuard }],
})
export class AppModule {}
