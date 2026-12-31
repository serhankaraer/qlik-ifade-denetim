import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import * as fs from 'fs';
import * as path from 'path';
import { AppModule } from './app.module';
import { loadConfig } from './config';

async function bootstrap() {
  const cfg = loadConfig();
  const app = await NestFactory.create<NestExpressApplication>(AppModule.forConfig(cfg));
  app.enableShutdownHooks();
  if (fs.existsSync(path.join(cfg.server.publicDir, 'index.html'))) app.useStaticAssets(cfg.server.publicDir);
  else Logger.warn(`Arayüz bulunamadı (${cfg.server.publicDir}). Kök klasörde "npm run build" çalıştırın.`, 'Bootstrap');
  if (cfg.auth.reddedilen) Logger.warn(`auth.mode=${cfg.auth.reddedilen} yalnız örnek veriyle çalışır; Qlik'e bağlı ortamda giriş zorunludur, ldap kullanılıyor. local.json'daki auth.ldap bölümünü doldurun.`, 'Bootstrap');
  await app.listen(cfg.server.port);
  Logger.log(`Qlik ifade denetimi: http://localhost:${cfg.server.port}  (giriş: ${cfg.auth.mode}; ortamlar: ${cfg.ortamlar.map((o) => `${o.id}=${o.qlik.mode}`).join(', ')})`, 'Bootstrap');
}

void bootstrap();
