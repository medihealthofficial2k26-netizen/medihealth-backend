import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Store } from '../catalog/entities/store.entity';
import { StoreOperatingHour } from './entities/store-operating-hour.entity';
import { StoreDeliveryConfig } from './entities/store-delivery-config.entity';
import { StoreSettlement } from './entities/store-settlement.entity';
import { MargSyncConfig } from './entities/marg-sync-config.entity';
import { CreateStoreDto, DeliveryConfigDto, SetOperatingHoursDto } from './dto/stores.dto';
import { NotificationsService } from '../notifications/notifications.service';
import * as crypto from 'crypto';

@Injectable()
export class StoresService {
  constructor(
    @InjectRepository(Store) private storeRepository: Repository<Store>,
    @InjectRepository(StoreOperatingHour) private hoursRepository: Repository<StoreOperatingHour>,
    @InjectRepository(StoreDeliveryConfig) private deliveryConfigRepository: Repository<StoreDeliveryConfig>,
    @InjectRepository(StoreSettlement) private settlementRepository: Repository<StoreSettlement>,
    @InjectRepository(MargSyncConfig) private margConfigRepository: Repository<MargSyncConfig>,
    private notificationsService: NotificationsService,
  ) {}

  async createStore(dto: any) {
    const apiKey = `mh_erp_${crypto.randomBytes(16).toString('hex')}`;
    const lat = Number(dto.latitude) || 22.5726;
    const lng = Number(dto.longitude) || 88.3639;
    const store = this.storeRepository.create({
      name: dto.name,
      licenseNumber: dto.licenseNumber,
      ownerName: dto.ownerName || dto.name,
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
      softwareType: dto.softwareType || 'MARG',
      gstNumber: dto.gstNumber || null,
      apiKey,
      status: 'PENDING',
    });
    const saved = await this.storeRepository.save(store);

    const deliveryConfig = this.deliveryConfigRepository.create({
      store: saved,
      maxDeliveryRadiusKm: 10,
    });
    await this.deliveryConfigRepository.save(deliveryConfig);

    await this.notificationsService.createPlatformNotification({
      recipientType: 'ADMIN',
      category: 'STORE_REGISTRATION',
      title: 'New Partner Pharmacy Registration',
      message: `${saved.name} (${saved.city}, West Bengal) applied with license ${saved.licenseNumber} (${saved.softwareType} API).`,
      referenceId: saved.id,
      metadataJson: { licenseNumber: saved.licenseNumber, softwareType: saved.softwareType, city: saved.city },
    }).catch(() => {});

    return {
      ...saved,
      erpSyncEndpoint: `/api/v1/inventory/erp-sync/${saved.id}`,
    };
  }

  async findNearby(latitude: number, longitude: number, radiusKm = 10) {
    const radiusMeters = radiusKm * 1000;
    const rows = await this.storeRepository.query(
      `
      SELECT s.id, s.city, s.state, s.rating, s.software_type AS "softwareType",
             ST_Distance(s.geolocation, ST_MakePoint($1, $2)::geography) AS distance_meters
      FROM stores s
      WHERE s.status IN ('APPROVED', 'VERIFIED')
        AND ST_DWithin(s.geolocation, ST_MakePoint($1, $2)::geography, $3)
      ORDER BY distance_meters ASC
      LIMIT 50
      `,
      [longitude, latitude, radiusMeters],
    );
    return rows.map((r: any, idx: number) => ({
      id: r.id,
      maskedName: `Partner Pharmacy #${idx + 1}`,
      city: r.city,
      state: r.state,
      rating: Number(r.rating || 4.8),
      softwareType: r.softwareType,
      distanceMeters: Number(r.distance_meters || 0),
      distanceKm: Number((Number(r.distance_meters || 0) / 1000).toFixed(2)),
    }));
  }

  async findById(id: string) {
    const store = await this.storeRepository.findOne({ where: { id } });
    if (!store) {
      throw new NotFoundException('Store not found');
    }
    return store;
  }

  async approveStore(id: string) {
    await this.findById(id);
    await this.storeRepository.update(id, { status: 'APPROVED' });
    return { status: 'APPROVED' };
  }

  async setOperatingHours(storeId: string, dto: SetOperatingHoursDto) {
    const store = await this.findById(storeId);
    await this.hoursRepository.delete({ store: { id: storeId } });

    const hours = dto.hours.map((h) =>
      this.hoursRepository.create({ store, ...h }),
    );
    return this.hoursRepository.save(hours);
  }

  async setDeliveryConfig(storeId: string, dto: DeliveryConfigDto) {
    await this.findById(storeId);
    let config = await this.deliveryConfigRepository.findOne({
      where: { store: { id: storeId } },
    });
    if (!config) {
      config = this.deliveryConfigRepository.create({ store: { id: storeId } as Store });
    }
    Object.assign(config, dto);
    return this.deliveryConfigRepository.save(config);
  }

  async setSettlement(storeId: string, dto: {
    bankName: string;
    accountNumber: string;
    ifscCode: string;
    accountHolderName: string;
  }) {
    await this.findById(storeId);
    let settlement = await this.settlementRepository.findOne({
      where: { store: { id: storeId } },
    });
    if (!settlement) {
      settlement = this.settlementRepository.create({ store: { id: storeId } as Store, ...dto });
    } else {
      Object.assign(settlement, dto);
    }
    return this.settlementRepository.save(settlement);
  }

  async createMargSyncConfig(storeId: string, margClientId: string, secret: string) {
    await this.findById(storeId);
    const authTokenHash = crypto.createHash('sha256').update(secret).digest('hex');
    const config = this.margConfigRepository.create({
      store: { id: storeId } as Store,
      margClientId,
      authTokenHash,
    });
    return this.margConfigRepository.save(config);
  }
}
