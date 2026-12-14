import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsNumber, IsOptional, IsString } from 'class-validator';

export class RegisterAgentDto {
  @ApiProperty({ example: 'BIKE', enum: ['BIKE', 'SCOOTER', 'CAR'] })
  @IsString()
  vehicleType: string;

  @ApiPropertyOptional({ example: 'WB-01-AB-1234' })
  @IsOptional()
  @IsString()
  vehicleNumber?: string;

  @ApiPropertyOptional({ example: 'DL-WB-2019-0012345' })
  @IsOptional()
  @IsString()
  licenseNumber?: string;
}

export class UpdateAgentLocationDto {
  @ApiProperty({ example: 22.5726 })
  @IsNumber()
  latitude: number;

  @ApiProperty({ example: 88.3639 })
  @IsNumber()
  longitude: number;

  @ApiPropertyOptional({ example: 180 })
  @IsOptional()
  @IsNumber()
  heading?: number;
}

export class AssignDeliveryDto {
  @ApiProperty({ example: 'f47ac10b-58cc-4372-a567-0e02b2c3d479' })
  @IsString()
  orderId: string;

  @ApiProperty({ example: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890' })
  @IsString()
  agentId: string;
}

export class UpdateDeliveryStatusDto {
  @ApiProperty({
    example: 'PICKED_UP',
    enum: [
      'ASSIGNED',
      'EN_ROUTE_TO_STORE',
      'ARRIVED_AT_STORE',
      'PICKED_UP',
      'OUT_FOR_DELIVERY',
      'EN_ROUTE_TO_CUSTOMER',
      'DELIVERED',
      'FAILED',
    ],
  })
  @IsString()
  @IsNotEmpty()
  status: string;

  @ApiPropertyOptional({ example: 22.573 })
  @IsOptional()
  @IsNumber()
  latitude?: number;

  @ApiPropertyOptional({ example: 88.364 })
  @IsOptional()
  @IsNumber()
  longitude?: number;

  @ApiPropertyOptional({ example: 'Customer did not answer phone' })
  @IsOptional()
  @IsString()
  failedReason?: string;

  @ApiPropertyOptional({ example: '4821' })
  @IsOptional()
  @IsString()
  otp?: string;
}

export class UpdateMyAgentStatusDto {
  @ApiPropertyOptional({ example: 'ONLINE', enum: ['ONLINE', 'OFFLINE', 'ON_DELIVERY'] })
  @IsOptional()
  @IsString()
  status?: string;

  @ApiPropertyOptional({ example: 22.5726 })
  @IsOptional()
  @IsNumber()
  latitude?: number;

  @ApiPropertyOptional({ example: 88.3639 })
  @IsOptional()
  @IsNumber()
  longitude?: number;

  @ApiPropertyOptional({ example: 180 })
  @IsOptional()
  @IsNumber()
  heading?: number;
}

export class ColdChainLogDto {
  @ApiProperty({ example: 'STORE_DISPATCH', enum: ['STORE_DISPATCH', 'CUSTOMER_HANDOFF'] })
  @IsString()
  checkType: string;

  @ApiProperty({ example: 4.5, description: 'Temperature in Celsius' })
  @IsNumber()
  temperatureCelsius: number;
}
