import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { APP_GUARD } from '@nestjs/core';
import { PrismaService } from './prisma.service';
import { HealthController } from './health.controller';
import { AuthController } from './auth.controller';
import { TravelsController } from './travels.controller';
import { PdfService } from './pdf.service';
import { ReceiptsController } from './receipts.controller';
import { JwtAuthGuard } from './auth.guard';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    JwtModule.register({ secret: process.env.JWT_SECRET, signOptions: { expiresIn: process.env.JWT_EXPIRES_IN ?? '30m' } }),
  ],
  controllers: [HealthController, AuthController, TravelsController, ReceiptsController],
  providers: [PrismaService, PdfService, { provide: APP_GUARD, useClass: JwtAuthGuard }],
})
export class AppModule {}
