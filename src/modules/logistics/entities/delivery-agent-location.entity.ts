import { Entity, Column, UpdateDateColumn, OneToOne, JoinColumn, PrimaryColumn } from 'typeorm';
import { DeliveryAgent } from './delivery-agent.entity';

@Entity('delivery_agent_locations')
export class DeliveryAgentLocation {
  @PrimaryColumn({ name: 'delivery_agent_id' })
  deliveryAgentId: string;

  @OneToOne(() => DeliveryAgent, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'delivery_agent_id' })
  deliveryAgent: DeliveryAgent;

  @Column({ type: 'decimal', precision: 9, scale: 6 })
  latitude: number;

  @Column({ type: 'decimal', precision: 9, scale: 6 })
  longitude: number;

  @Column({ type: 'geography', spatialFeatureType: 'Point', srid: 4326 })
  geolocation: any;

  @Column({ type: 'decimal', precision: 5, scale: 2, nullable: true })
  heading: number;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
