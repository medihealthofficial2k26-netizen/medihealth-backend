import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { OrdersController } from './orders.controller';
import { CartController } from './cart.controller';
import { OrdersService } from './orders.service';
import { CartService } from './cart.service';
import { Order } from './entities/order.entity';
import { OrderItem } from './entities/order-item.entity';
import { OrderOtp } from './entities/order-otp.entity';
import { OrderStatusHistory } from './entities/order-status-history.entity';
import { Cart } from './entities/cart.entity';
import { CartItem } from './entities/cart-item.entity';
import { UnavailableMedicineRequest } from './entities/unavailable-medicine-request.entity';
import { InventoryModule } from '../inventory/inventory.module';
import { CatalogModule } from '../catalog/catalog.module';
import { Medicine } from '../catalog/entities/medicine.entity';
import { WorkersModule } from '../workers/workers.module';
import { NotificationsModule } from '../notifications/notifications.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Order,
      OrderItem,
      OrderOtp,
      OrderStatusHistory,
      Cart,
      CartItem,
      UnavailableMedicineRequest,
      Medicine,
    ]),
    WorkersModule,
    InventoryModule,
    CatalogModule,
    NotificationsModule,
  ],
  controllers: [OrdersController, CartController],
  providers: [OrdersService, CartService],
  exports: [OrdersService, CartService, TypeOrmModule],
})
export class OrdersModule {}
