import { ValidationPipe } from '@nestjs/common';
import { NestExpressApplication } from '@nestjs/platform-express';
import helmet from 'helmet';

export function configureApp(app: NestExpressApplication): NestExpressApplication {
  // Trust only the proxy in front (Vercel, or Nginx on this host), so the login limit sees the real client address.
  app.set('trust proxy', process.env.VERCEL ? 1 : 'loopback');
  app.setGlobalPrefix('api');
  app.use(helmet());
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }));
  return app;
}
