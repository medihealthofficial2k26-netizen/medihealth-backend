import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn } from 'typeorm';

@Entity('drug_schedules')
export class DrugSchedule {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ unique: true })
  name: string;

  @Column({ name: 'restriction_rules', type: 'text' })
  restrictionRules: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
