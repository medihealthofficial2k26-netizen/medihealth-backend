import { Entity, PrimaryGeneratedColumn, Column, ManyToOne, JoinColumn, CreateDateColumn, UpdateDateColumn } from 'typeorm';
import { Composition } from './composition.entity';
import { Brand } from './brand.entity';
import { DrugSchedule } from './drug-schedule.entity';
import { TherapeuticClass } from './therapeutic-class.entity';

@Entity('medicines')
export class Medicine {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  name: string;

  @ManyToOne(() => Composition, { nullable: true })
  @JoinColumn({ name: 'composition_id' })
  composition: Composition;

  @ManyToOne(() => Brand, { nullable: true })
  @JoinColumn({ name: 'brand_id' })
  brand: Brand;

  @ManyToOne(() => TherapeuticClass, { nullable: true })
  @JoinColumn({ name: 'therapeutic_class_id' })
  therapeuticClass: TherapeuticClass;

  @ManyToOne(() => DrugSchedule, { nullable: true })
  @JoinColumn({ name: 'drug_schedule_id' })
  drugSchedule: DrugSchedule;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ name: 'packing_size' })
  packingSize: string;

  @Column()
  form: string;

  @Column({ name: 'is_prescription_required', default: false })
  isPrescriptionRequired: boolean;

  @Column({ name: 'is_cold_chain_required', default: false })
  isColdChainRequired: boolean;

  @Column({ name: 'storage_condition', nullable: true })
  storageCondition: string;

  @Column({ default: 'ACTIVE' })
  status: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
