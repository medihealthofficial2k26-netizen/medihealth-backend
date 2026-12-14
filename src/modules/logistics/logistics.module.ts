import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DeliveryAgent } from './entities/delivery-agent.entity';
import { DeliveryAgentLocation } from './entities/delivery-agent-location.entity';
import { Delivery } from './entities/delivery.entity';
import { DeliveryStatusHistory } from './entities/delivery-status-history.entity';
import { DeliveryColdChainLog } from './entities/delivery-cold-chain.entity';
import { DeliveryPayout } from './entities/delivery-payout.entity';
import { Order } from '../orders/entities/order.entity';
import { OrderItem } from '../orders/entities/order-item.entity';
import { OrderOtp } from '../orders/entities/order-otp.entity';
import { OrderStatusHistory } from '../orders/entities/order-status-history.entity';
import { User } from '../auth/entities/user.entity';
import { NotificationsModule } from '../notifications/notifications.module';
import { LogisticsService } from './logistics.service';
import { LogisticsController } from './logistics.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      DeliveryAgent,
      DeliveryAgentLocation,
      Delivery,
      DeliveryStatusHistory,
      DeliveryColdChainLog,
      DeliveryPayout,
      Order,
      OrderItem,
      OrderOtp,
      OrderStatusHistory,
      User,
    ]),
    NotificationsModule,
  ],
  controllers: [LogisticsController],
  providers: [LogisticsService],
  exports: [LogisticsService, TypeOrmModule],
})
export class LogisticsModule {}
