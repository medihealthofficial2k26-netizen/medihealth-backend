import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CatalogController } from './catalog.controller';
import { CatalogService } from './catalog.service';
import { Medicine } from './entities/medicine.entity';
import { MedicineImage } from './entities/medicine-image.entity';
import { Composition } from './entities/composition.entity';
import { Brand } from './entities/brand.entity';
import { DrugSchedule } from './entities/drug-schedule.entity';
import { Store } from './entities/store.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Medicine,
      MedicineImage,
      Composition,
      Brand,
      DrugSchedule,
      Store,
    ]),
  ],
  controllers: [CatalogController],
  providers: [CatalogService],
  exports: [CatalogService, TypeOrmModule],
})
export class CatalogModule {}
