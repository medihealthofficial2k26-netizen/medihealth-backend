import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn } from 'typeorm';

@Entity('payment_gateways')
export class PaymentGateway {
  @PrimaryGeneratedColumn('increment')
  id: number;

  @Column({ unique: true })
  name: string; // RAZORPAY, STRIPE, PAYU, COD

  @Column({ name: 'api_endpoint', nullable: true })
  apiEndpoint: string;

  @Column({ name: 'config_params', type: 'jsonb', nullable: true })
  configParams: any;

  @Column({ name: 'is_active', default: true })
  isActive: boolean;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
