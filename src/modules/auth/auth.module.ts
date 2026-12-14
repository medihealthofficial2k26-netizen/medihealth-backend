import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { User } from './entities/user.entity';
import { Role } from './entities/role.entity';
import { Permission } from './entities/permission.entity';
import { UserAddress } from './entities/user-address.entity';
import { UserOtp } from './entities/user-otp.entity';
import { UserSession } from './entities/user-session.entity';
import { ConsentLog } from './entities/consent-log.entity';
import { UserWallet } from '../payments/entities/user-wallet.entity';
import { Store } from '../catalog/entities/store.entity';
import { StoreDeliveryConfig } from '../stores/entities/store-delivery-config.entity';
import { StoreDocument } from '../stores/entities/store-document.entity';
import { NotificationsModule } from '../notifications/notifications.module';
import { AuthService } from './auth.service';
import { AuthController } from './auth.controller';
import { JwtStrategy } from './strategies/jwt.strategy';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      User,
      Role,
      Permission,
      UserAddress,
      UserOtp,
      UserSession,
      ConsentLog,
      UserWallet,
      Store,
      StoreDeliveryConfig,
      StoreDocument,
    ]),
    NotificationsModule,
    PassportModule.register({ defaultStrategy: 'jwt' }),
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.get<string>('JWT_SECRET') || 'medi-jwt-secret-change-in-production',
        signOptions: { expiresIn: '7d' },
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [AuthService, JwtStrategy],
  exports: [AuthService, TypeOrmModule, JwtModule],
})
export class AuthModule {}
