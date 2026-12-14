import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsNumber, IsOptional, IsString, IsArray, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';

export class CreateStoreDto {
  @ApiProperty({ example: 'MediCare Pharmacy' })
  @IsString()
  @IsNotEmpty()
  name: string;

  @ApiProperty({ example: 'DL-WB-2024-00123' })
  @IsString()
  @IsNotEmpty()
  licenseNumber: string;

  @ApiProperty({ example: 'Sanjay Gupta' })
  @IsString()
  @IsNotEmpty()
  ownerName: string;

  @ApiProperty({ example: 'store@medicare.in' })
  @IsString()
  @IsNotEmpty()
  email: string;

  @ApiProperty({ example: '+919811122233' })
  @IsString()
  @IsNotEmpty()
  phone: string;

  @ApiProperty({ example: '45 MG Road, Sector 5' })
  @IsString()
  @IsNotEmpty()
  address: string;

  @ApiProperty({ example: 'Kolkata' })
  @IsString()
  @IsNotEmpty()
  city: string;

  @ApiProperty({ example: 'West Bengal' })
  @IsString()
  @IsNotEmpty()
  state: string;

  @ApiProperty({ example: '700091' })
  @IsString()
  @IsNotEmpty()
  pinCode: string;

  @ApiProperty({ example: 22.5726 })
  @IsNumber()
  latitude: number;

  @ApiProperty({ example: 88.3639 })
  @IsNumber()
  longitude: number;

  @ApiPropertyOptional({ example: 10 })
  @IsOptional()
  @IsNumber()
  commissionPercentage?: number;
}

export class OperatingHourDto {
  @ApiProperty({ example: 1, description: '0=Sunday, 1=Monday, ... 6=Saturday' })
  @IsNumber()
  dayOfWeek: number;

  @ApiProperty({ example: '09:00:00' })
  @IsString()
  openTime: string;

  @ApiProperty({ example: '21:00:00' })
  @IsString()
  closeTime: string;

  @ApiPropertyOptional({ example: false })
  @IsOptional()
  isClosed?: boolean;
}

export class DeliveryConfigDto {
  @ApiPropertyOptional({ example: 5 })
  @IsOptional()
  @IsNumber()
  maxDeliveryRadiusKm?: number;

  @ApiPropertyOptional({ example: 199 })
  @IsOptional()
  @IsNumber()
  minOrderAmount?: number;

  @ApiPropertyOptional({ example: 499 })
  @IsOptional()
  @IsNumber()
  freeDeliveryThreshold?: number;

  @ApiPropertyOptional({ example: 30 })
  @IsOptional()
  @IsNumber()
  defaultDeliveryFee?: number;

  @ApiPropertyOptional({ example: 45 })
  @IsOptional()
  @IsNumber()
  defaultEstDeliveryTimeMins?: number;
}

export class SetOperatingHoursDto {
  @ApiProperty({ type: [OperatingHourDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => OperatingHourDto)
  hours: OperatingHourDto[];
}

export class StoreSettlementDto {
  @ApiProperty({ example: 'State Bank of India' })
  @IsString()
  bankName: string;

  @ApiProperty({ example: '123456789012' })
  @IsString()
  accountNumber: string;

  @ApiProperty({ example: 'SBIN0001234' })
  @IsString()
  ifscCode: string;

  @ApiProperty({ example: 'MediCare Pharmacy' })
  @IsString()
  accountHolderName: string;
}

export class MargSyncConfigDto {
  @ApiProperty({ example: 'MARG-STORE-001' })
  @IsString()
  margClientId: string;

  @ApiProperty({ example: 'your-hmac-secret-key-here' })
  @IsString()
  secret: string;
}
