import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { join } from 'path';
import { AppModule } from './app.module';
import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SwaggerModule } from '@nestjs/swagger';
import { EncryptionTransformer } from './common/transformers/encryption.transformer';
import { buildSwaggerConfig } from './common/swagger/swagger.config';

// Handle unhandled Redis ECONNREFUSED without crashing the application
process.on('unhandledRejection', (reason: any) => {
  const isRedisConnError =
    reason?.code === 'ECONNREFUSED' ||
    reason?.message?.includes('ECONNREFUSED') ||
    (Array.isArray(reason?.errors) && reason.errors.some((e: any) => e?.code === 'ECONNREFUSED'));

  if (isRedisConnError) {
    // Redis server is offline - app continues running with in-memory direct processing
    return;
  }
  console.error('Unhandled Promise Rejection:', reason);
});

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);

  app.useBodyParser('json', { limit: '25mb' });
  app.useBodyParser('urlencoded', { limit: '25mb', extended: true });
  app.useStaticAssets(join(process.cwd(), 'assets'), { prefix: '/assets/' });

  const configService = app.get(ConfigService);
  const port = configService.get<number>('PORT') || 3001;

  const encryptionKey = configService.get<string>('PII_ENCRYPTION_KEY');
  EncryptionTransformer.initialize(encryptionKey);

  app.setGlobalPrefix('api/v1');

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
    }),
  );

  const swaggerConfig = buildSwaggerConfig();
  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup('api/docs', app, document, {
    customCssUrl:
      'https://cdnjs.cloudflare.com/ajax/libs/swagger-ui/5.17.14/swagger-ui.min.css',
    customJs: [
      'https://cdnjs.cloudflare.com/ajax/libs/swagger-ui/5.17.14/swagger-ui-bundle.min.js',
      'https://cdnjs.cloudflare.com/ajax/libs/swagger-ui/5.17.14/swagger-ui-standalone-preset.min.js',
    ],

    swaggerOptions: {
      persistAuthorization: true,
      tagsSorter: 'alpha',
      operationsSorter: 'alpha',
    },
  });

  app.enableCors({
    origin: '*',
    methods: 'GET,HEAD,PUT,PATCH,POST,DELETE,OPTIONS',
    credentials: true,
  });

  await app.listen(port);
  console.log(`\n🚀 Application is running on: http://localhost:${port}/api/v1`);
  console.log(`📚 Swagger documentation: http://localhost:${port}/api/docs\n`);
}
bootstrap();
