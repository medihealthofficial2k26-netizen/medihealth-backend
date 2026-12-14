import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn, ManyToMany, JoinTable } from 'typeorm';
import { EncryptionTransformer } from '../../../common/transformers/encryption.transformer';
import { Role } from './role.entity';

@Entity('users')
export class User {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({
    type: 'bytea',
    transformer: new EncryptionTransformer(),
  })
  firstName: string;

  @Column({
    type: 'bytea',
    nullable: true,
    transformer: new EncryptionTransformer(),
  })
  lastName: string;

  @Column({
    type: 'bytea',
    nullable: true,
    transformer: new EncryptionTransformer(),
  })
  email: string;

  @Column({
    type: 'bytea',
    transformer: new EncryptionTransformer(),
  })
  phone: string;

  @Column({ name: 'phone_hash', unique: true })
  phoneHash: string;

  @Column({ name: 'email_hash', unique: true, nullable: true })
  emailHash: string;

  @Column({ name: 'password_hash', nullable: true })
  passwordHash: string;

  @Column({ name: 'is_active', default: true })
  isActive: boolean;

  @ManyToMany(() => Role)
  @JoinTable({
    name: 'user_roles',
    joinColumn: { name: 'user_id', referencedColumnName: 'id' },
    inverseJoinColumn: { name: 'role_id', referencedColumnName: 'id' },
  })
  roles: Role[];

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

