import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PaymentGateway } from './entities/payment-gateway.entity';
import { Payment } from './entities/payment.entity';
import { PaymentSplit } from './entities/payment-split.entity';
import { UserWallet } from './entities/user-wallet.entity';
import { WalletTransaction } from './entities/wallet-transaction.entity';
import { Invoice } from './entities/invoice.entity';
import { Refund } from './entities/refund.entity';
import { StoreTransaction } from './entities/store-transaction.entity';
import { StorePayout } from './entities/store-payout.entity';
import { Order } from '../orders/entities/order.entity';
import { Store } from '../catalog/entities/store.entity';
import { PaymentsService } from './payments.service';
import { PaymentsController } from './payments.controller';
import { NotificationsModule } from '../notifications/notifications.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      PaymentGateway,
      Payment,
      PaymentSplit,
      UserWallet,
      WalletTransaction,
      Invoice,
      Refund,
      StoreTransaction,
      StorePayout,
      Order,
      Store,
    ]),
    NotificationsModule,
  ],
  controllers: [PaymentsController],
  providers: [PaymentsService],
  exports: [PaymentsService, TypeOrmModule],
})
export class PaymentsModule {}
