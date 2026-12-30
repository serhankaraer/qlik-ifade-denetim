import { DynamicModule, Module } from '@nestjs/common';
import { DenetimController } from './api/denetim.controller';
import type { AppConfig } from './config';
import { APP_CONFIG, KAYNAK_FABRIKASI, TaramaService, type KaynakFabrikasi } from './tarama/tarama.service';

@Module({})
export class AppModule {
  static forConfig(cfg: AppConfig, fabrika?: KaynakFabrikasi): DynamicModule {
    return {
      module: AppModule,
      controllers: [DenetimController],
      providers: [{ provide: APP_CONFIG, useValue: cfg }, { provide: KAYNAK_FABRIKASI, useValue: fabrika ?? null }, TaramaService],
    };
  }
}
