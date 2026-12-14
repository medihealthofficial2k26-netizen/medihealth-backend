import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsArray, IsNotEmpty, IsNumber, IsOptional, IsString, Min, ValidateNested } from 'class-validator';

export class CheckoutItemDto {
  @ApiProperty({ example: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890' })
  @IsString()
  medicineId: string;

  @ApiProperty({ example: 2 })
  @IsNumber()
  @Min(1)
  quantity: number;
}

export class CheckoutAddressDto {
  @ApiProperty({ example: 'Home' })
  label: string;

  @ApiProperty({ example: '12 Park Street' })
  addressLine1: string;

  @ApiProperty({ example: 'Kolkata' })
  city: string;

  @ApiProperty({ example: 'West Bengal' })
  state: string;

  @ApiProperty({ example: '700016' })
  pinCode: string;

  @ApiProperty({ example: 22.5726 })
  latitude: number;

  @ApiProperty({ example: 88.3639 })
  longitude: number;
}

export class CheckoutDto {
  @ApiProperty({ type: [CheckoutItemDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CheckoutItemDto)
  items: CheckoutItemDto[];

  @ApiProperty({ type: CheckoutAddressDto })
  @ValidateNested()
  @Type(() => CheckoutAddressDto)
  addressJson: CheckoutAddressDto;

  @ApiPropertyOptional({ example: 30 })
  @IsOptional()
  @IsNumber()
  deliveryFee?: number;
}

export class UpdateOrderStatusDto {
  @ApiProperty({ example: 'PREPARING', enum: ['PLACED', 'CONFIRMED', 'PREPARING', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED'] })
  @IsString()
  @IsNotEmpty()
  status: string;

  @ApiPropertyOptional({ example: 'Order moved to packaging queue' })
  @IsOptional()
  @IsString()
  notes?: string;
}

export class CancelOrderDto {
  @ApiProperty({ example: 'Customer requested cancellation' })
  @IsString()
  @IsNotEmpty()
  reason: string;
}

export class VerifyDeliveryOtpDto {
  @ApiProperty({ example: '4829' })
  @IsString()
  @IsNotEmpty()
  otp: string;
}

export class AddCartItemDto {
  @ApiProperty({ example: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890' })
  @IsString()
  medicineId: string;

  @ApiProperty({ example: 1 })
  @IsNumber()
  @Min(1)
  quantity: number;
}

export class UpdateCartItemDto {
  @ApiProperty({ example: 3 })
  @IsNumber()
  @Min(1)
  quantity: number;
}
