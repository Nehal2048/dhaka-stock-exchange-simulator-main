import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { FRONTEND_URL } from './config';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.setGlobalPrefix('api'); // all routes start with /api
  app.enableCors({ origin: FRONTEND_URL }); // let the frontend call us
  app.useGlobalPipes(new ValidationPipe({ whitelist: true })); // check request bodies
  await app.listen(process.env.PORT ?? 4000);
}
bootstrap();
