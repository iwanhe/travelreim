import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { configureApp } from './configure-app';

async function bootstrap() {
  const app = configureApp(await NestFactory.create(AppModule));
  // Only Nginx on the same host may reach the API directly.
  await app.listen(process.env.PORT ?? 4000, '127.0.0.1');
}
bootstrap();
