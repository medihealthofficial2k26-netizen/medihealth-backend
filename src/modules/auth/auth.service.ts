import {
  Injectable,
  BadRequestException,
  UnauthorizedException,
  ConflictException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { User } from './entities/user.entity';
import { Role } from './entities/role.entity';
import { UserOtp } from './entities/user-otp.entity';
import { UserSession } from './entities/user-session.entity';
import { UserAddress } from './entities/user-address.entity';
import { ConsentLog } from './entities/consent-log.entity';
import { EncryptionService } from '../../common/services/encryption.service';
import {
  SendOtpDto,
  VerifyOtpDto,
  RegisterDto,
  LoginDto,
  CreateAddressDto,
  ConsentDto,
} from './dto/auth.dto';
import { UserWallet } from '../payments/entities/user-wallet.entity';
import { Store } from '../catalog/entities/store.entity';
import { StoreDeliveryConfig } from '../stores/entities/store-delivery-config.entity';
import { StoreDocument } from '../stores/entities/store-document.entity';
import { NotificationsService } from '../notifications/notifications.service';
import * as crypto from 'crypto';

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(User) private userRepository: Repository<User>,
    @InjectRepository(Role) private roleRepository: Repository<Role>,
    @InjectRepository(UserOtp) private otpRepository: Repository<UserOtp>,
    @InjectRepository(UserSession) private sessionRepository: Repository<UserSession>,
    @InjectRepository(UserAddress) private addressRepository: Repository<UserAddress>,
    @InjectRepository(ConsentLog) private consentRepository: Repository<ConsentLog>,
    @InjectRepository(UserWallet) private walletRepository: Repository<UserWallet>,
    @InjectRepository(Store) private storeRepository: Repository<Store>,
    @InjectRepository(StoreDeliveryConfig) private deliveryConfigRepository: Repository<StoreDeliveryConfig>,
    @InjectRepository(StoreDocument) private storeDocumentRepository: Repository<StoreDocument>,
    private jwtService: JwtService,
    private encryptionService: EncryptionService,
    private notificationsService: NotificationsService,
  ) {}

  async sendOtp(dto: SendOtpDto) {
    const phoneHash = this.encryptionService.hash(dto.phone);
    const otpCode = Math.floor(100000 + Math.random() * 900000).toString();
    const purpose = dto.purpose || 'LOGIN';

    const otp = this.otpRepository.create({
      phoneHash,
      otpCode,
      purpose,
      expiresAt: new Date(Date.now() + 10 * 60 * 1000),
      isVerified: false,
    });
    await this.otpRepository.save(otp);

    // In production, dispatch OTP via SMS gateway (Twilio, MSG91, etc.)
    return {
      message: 'OTP sent successfully',
      expiresInSeconds: 600,
      ...(process.env.NODE_ENV !== 'production' && { debugOtp: otpCode }),
    };
  }

  async verifyOtp(dto: VerifyOtpDto) {
    const phoneHash = this.encryptionService.hash(dto.phone);
    const purpose = dto.purpose || 'LOGIN';

    const otp = await this.otpRepository.findOne({
      where: { phoneHash, purpose, isVerified: false },
      order: { createdAt: 'DESC' },
    });

    if (!otp || otp.expiresAt < new Date()) {
      throw new BadRequestException('OTP expired or not found');
    }
    if (otp.otpCode !== dto.otpCode) {
      throw new BadRequestException('Invalid OTP code');
    }

    otp.isVerified = true;
    await this.otpRepository.save(otp);

    let user = await this.userRepository.findOne({
      where: { phoneHash },
      relations: ['roles'],
    });

    if (!user) {
      const customerRole = await this.roleRepository.findOne({ where: { name: 'CUSTOMER' } });
      user = this.userRepository.create({
        firstName: 'User',
        phone: dto.phone,
        phoneHash,
        isActive: true,
        roles: customerRole ? [customerRole] : [],
      });
      user = await this.userRepository.save(user);

      const wallet = this.walletRepository.create({ user, balance: 0 });
      await this.walletRepository.save(wallet);
    }

    return this.issueTokens(user);
  }

  async register(dto: RegisterDto) {
    const phoneHash = this.encryptionService.hash(dto.phone);
    const existing = await this.userRepository.findOne({ where: { phoneHash } });
    if (existing) {
      throw new ConflictException('Phone number already registered');
    }

    const customerRole = await this.roleRepository.findOne({ where: { name: 'CUSTOMER' } });
    let passwordHash: string | undefined;
    if (dto.password) {
      passwordHash = await bcrypt.hash(dto.password, 10);
    }

    const user = this.userRepository.create({
      firstName: dto.firstName,
      lastName: dto.lastName,
      phone: dto.phone,
      phoneHash,
      email: dto.email,
      emailHash: dto.email ? this.encryptionService.hash(dto.email) : null,
      passwordHash,
      isActive: true,
      roles: customerRole ? [customerRole] : [],
    });
    const savedUser = await this.userRepository.save(user);

    const wallet = this.walletRepository.create({ user: savedUser, balance: 0 });
    await this.walletRepository.save(wallet);

    return this.issueTokens(savedUser);
  }

  /**
   * Pharmacy Onboarding Registration API: creates a MERCHANT user + PENDING store.
   * After login, the pharmacy uploads documents and awaits Admin approval.
   */
  async registerPharmacy(dto: any) {
    if (!dto.ownerName || !dto.email || !dto.phone || !dto.password || !dto.storeName || !dto.licenseNumber || !dto.address) {
      throw new BadRequestException(
        'ownerName, email, phone, password, storeName, licenseNumber, and address are required.',
      );
    }

    const phoneHash = this.encryptionService.hash(dto.phone);
    const emailHash = this.encryptionService.hash(dto.email);

    const existingUser = await this.userRepository.findOne({ where: [{ phoneHash }, { emailHash }] });
    if (existingUser) {
      throw new ConflictException('A user with this phone or email is already registered.');
    }

    const existingStore = await this.storeRepository.findOne({
      where: [{ licenseNumber: dto.licenseNumber }, { email: dto.email }, { phone: dto.phone }],
    });
    if (existingStore) {
      throw new ConflictException('A pharmacy with this license number, email, or phone already exists.');
    }

    const merchantRole = await this.roleRepository.findOne({ where: { name: 'MERCHANT' } });
    const passwordHash = await bcrypt.hash(dto.password, 10);

    const nameParts = String(dto.ownerName).trim().split(/\s+/);
    const user = this.userRepository.create({
      firstName: nameParts[0] || dto.ownerName,
      lastName: nameParts.slice(1).join(' ') || '',
      phone: dto.phone,
      phoneHash,
      email: dto.email,
      emailHash,
      passwordHash,
      isActive: true,
      roles: merchantRole ? [merchantRole] : [],
    });
    const savedUser = await this.userRepository.save(user);

    const wallet = this.walletRepository.create({ user: savedUser, balance: 0 });
    await this.walletRepository.save(wallet);

    const apiKey = `mh_erp_${crypto.randomBytes(16).toString('hex')}`;
    const lat = Number(dto.latitude) || 22.5726;
    const lng = Number(dto.longitude) || 88.3639;

    const store = this.storeRepository.create({
      name: dto.storeName,
      licenseNumber: dto.licenseNumber,
      ownerName: dto.ownerName,
      ownerUserId: savedUser.id,
      email: dto.email,
      phone: dto.phone,
      address: dto.address,
      city: dto.city || 'Kolkata',
      district: dto.district || dto.city || 'Kolkata',
      state: dto.state || 'West Bengal',
      pinCode: dto.pinCode || '700001',
      latitude: lat,
      longitude: lng,
      geolocation: { type: 'Point', coordinates: [lng, lat] },
      gstNumber: dto.gstNumber || null,
      softwareType: dto.softwareType || 'MARG',
      apiKey,
      status: 'PENDING',
    });
    const savedStore = await this.storeRepository.save(store);

    const deliveryConfig = this.deliveryConfigRepository.create({
      store: savedStore,
      maxDeliveryRadiusKm: 10,
    });
    await this.deliveryConfigRepository.save(deliveryConfig);

    await this.notificationsService.createPlatformNotification({
      recipientType: 'ADMIN',
      category: 'STORE_REGISTRATION',
      title: `New Pharmacy Onboarded: ${savedStore.name}`,
      message: `${savedStore.name} (${savedStore.licenseNumber}) registered by ${dto.ownerName}. Awaiting document upload & Admin approval.`,
      referenceId: savedStore.id,
      metadataJson: { storeId: savedStore.id, licenseNumber: savedStore.licenseNumber },
    }).catch(() => {});

    const tokens = await this.issueTokens(savedUser);
    return {
      ...tokens,
      store: {
        id: savedStore.id,
        name: savedStore.name,
        licenseNumber: savedStore.licenseNumber,
        status: savedStore.status,
        city: savedStore.city,
        apiKey: savedStore.apiKey,
      },
      message: 'Pharmacy registered! Please login, upload your verification documents, and await Admin approval.',
    };
  }

  async logout(userId: string, token: string, allDevices = false) {
    if (allDevices) {
      await this.sessionRepository.delete({ user: { id: userId } });
    } else if (token) {
      await this.sessionRepository.delete({ token });
    }
    return { success: true, message: 'Logged out successfully.' };
  }

  async login(dto: LoginDto) {
    if (!dto.phone && !dto.email) {
      throw new BadRequestException('Phone or email is required for login');
    }

    let user: User | null = null;
    if (dto.phone) {
      const phoneHash = this.encryptionService.hash(dto.phone);
      user = await this.userRepository.findOne({
        where: { phoneHash },
        relations: ['roles'],
      });
    } else if (dto.email) {
      const emailHash = this.encryptionService.hash(dto.email);
      user = await this.userRepository.findOne({
        where: [{ emailHash }, { email: dto.email }],
        relations: ['roles'],
      });
    }

    if (!user || !user.passwordHash) {
      throw new UnauthorizedException('Invalid email/phone or password');
    }

    const valid = await bcrypt.compare(dto.password, user.passwordHash);
    if (!valid) {
      throw new UnauthorizedException('Invalid email/phone or password');
    }

    return this.issueTokens(user);
  }

  async getProfile(userId: string) {
    const user = await this.userRepository.findOne({
      where: { id: userId },
      relations: ['roles'],
    });
    if (!user) {
      throw new BadRequestException('User not found');
    }
    const roles = user.roles?.map((r) => r.name) ?? [];
    let store: any = null;
    if (roles.includes('MERCHANT')) {
      const found = await this.storeRepository.findOne({ where: { ownerUserId: user.id } });
      if (found) {
        const docsCount = await this.storeDocumentRepository.count({ where: { store: { id: found.id } } });
        store = {
          id: found.id,
          name: found.name,
          licenseNumber: found.licenseNumber,
          status: found.status,
          city: found.city,
          documentsCount: docsCount,
        };
      }
    }
    return {
      id: user.id,
      firstName: user.firstName,
      lastName: user.lastName,
      email: user.email,
      phone: user.phone,
      roles,
      store,
    };
  }

  async addAddress(userId: string, dto: CreateAddressDto) {
    const user = await this.userRepository.findOne({ where: { id: userId } });
    if (!user) {
      throw new BadRequestException('User not found');
    }

    if (dto.isDefault) {
      await this.addressRepository.update({ user: { id: userId } }, { isDefault: false });
    }

    const address = this.addressRepository.create({
      user,
      label: dto.label,
      addressLine1: dto.addressLine1,
      addressLine2: dto.addressLine2,
      landmark: dto.landmark,
      city: dto.city,
      state: dto.state,
      pinCode: dto.pinCode,
      latitude: dto.latitude,
      longitude: dto.longitude,
      isDefault: dto.isDefault,
    });

    const saved = await this.addressRepository.save(address);

    // Set PostGIS geolocation via raw query
    await this.addressRepository.query(
      `UPDATE user_addresses SET geolocation = ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography WHERE id = $3`,
      [dto.longitude, dto.latitude, saved.id],
    );

    return saved;
  }

  async listAddresses(userId: string) {
    return this.addressRepository.find({
      where: { user: { id: userId } },
      order: { isDefault: 'DESC', createdAt: 'DESC' },
    });
  }

  async recordConsent(userId: string, dto: ConsentDto, ipAddress: string) {
    const user = await this.userRepository.findOne({ where: { id: userId } });
    if (!user) {
      throw new BadRequestException('User not found');
    }

    const consent = this.consentRepository.create({
      user,
      consentType: dto.consentType,
      ipAddress,
      consentGiven: dto.consentGiven ?? true,
    });
    return this.consentRepository.save(consent);
  }

  private async issueTokens(user: User) {
    const payload = { sub: user.id, phoneHash: user.phoneHash };
    const accessToken = this.jwtService.sign(payload);
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    const session = this.sessionRepository.create({
      user,
      token: accessToken,
      expiresAt,
    });
    await this.sessionRepository.save(session);

    const roles = user.roles?.map((r) => r.name) ?? [];
    let store: any = null;
    if (roles.includes('MERCHANT')) {
      const found = await this.storeRepository.findOne({ where: { ownerUserId: user.id } });
      if (found) {
        const docsCount = await this.storeDocumentRepository.count({ where: { store: { id: found.id } } });
        store = {
          id: found.id,
          name: found.name,
          licenseNumber: found.licenseNumber,
          status: found.status,
          city: found.city,
          documentsCount: docsCount,
        };
      }
    }

    return {
      accessToken,
      expiresAt,
      user: {
        id: user.id,
        firstName: user.firstName,
        lastName: user.lastName,
        email: user.email,
        phone: user.phone,
        roles,
        store,
      },
    };
  }
}
