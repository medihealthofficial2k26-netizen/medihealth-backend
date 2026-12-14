import { Processor, Process } from '@nestjs/bull';
import { Job } from 'bull';
import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, LessThan } from 'typeorm';
import { InventoryReservation } from '../../inventory/entities/inventory-reservation.entity';
import { StockLedger } from '../../inventory/entities/stock-ledger.entity';

@Processor('inventory')
@Injectable()
export class InventoryProcessor {
  private readonly logger = new Logger(InventoryProcessor.name);

  constructor(
    @InjectRepository(InventoryReservation) private reservationRepository: Repository<InventoryReservation>,
    @InjectRepository(StockLedger) private ledgerRepository: Repository<StockLedger>,
  ) {}

  @Process('release-expired-reservations')
  async releaseExpiredReservations(_job: Job) {
    const expired = await this.reservationRepository.find({
      where: { isReleased: false, expiresAt: LessThan(new Date()) },
      relations: ['storeInventory'],
    });

    for (const reservation of expired) {
      reservation.isReleased = true;
      await this.reservationRepository.save(reservation);
      this.logger.log(`Released expired reservation ${reservation.id}`);
    }

    return { released: expired.length };
  }
}

@Processor('orders')
@Injectable()
export class OrdersProcessor {
  private readonly logger = new Logger(OrdersProcessor.name);

  @Process('order-placed')
  async handleOrderPlaced(job: Job<{ orderId: string }>) {
    this.logger.log(`Processing order.placed event for order ${job.data.orderId}`);
    return { processed: true };
  }
}
