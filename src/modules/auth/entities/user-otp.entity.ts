import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn } from 'typeorm';

@Entity('user_otps')
export class UserOtp {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'phone_hash' })
  phoneHash: string;

  @Column({ name: 'otp_code' })
  otpCode: string;

  @Column()
  purpose: string;

  @Column({ name: 'expires_at', type: 'timestamp with time zone' })
  expiresAt: Date;

  @Column({ name: 'is_verified', default: false })
  isVerified: boolean;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
