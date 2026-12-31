import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';
import { configureApp } from './configure-app';

async function bootstrap() {
  if ((process.env.JWT_SECRET ?? '').length < 32) throw new Error('JWT_SECRET must have at least 32 characters');
  const app = configureApp(await NestFactory.create<NestExpressApplication>(AppModule));
  // On a server, only Nginx on the same host may reach the API. Vercel does its own routing.
  if (process.env.VERCEL) await app.listen(process.env.PORT ?? 4000);
  else await app.listen(process.env.PORT ?? 4000, '127.0.0.1');
}
bootstrap();
