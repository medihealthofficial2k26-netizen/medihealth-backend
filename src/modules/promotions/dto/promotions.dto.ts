import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsNumber, IsOptional, IsString, Max, Min } from 'class-validator';

export class ValidateCouponDto {
  @ApiProperty({ example: 'MEDI10' })
  @IsString()
  code: string;

  @ApiProperty({ example: 499.0 })
  @IsNumber()
  @Min(0)
  orderValue: number;
}

export class SubmitReviewDto {
  @ApiProperty({ example: 'f47ac10b-58cc-4372-a567-0e02b2c3d479' })
  @IsString()
  orderId: string;

  @ApiProperty({ example: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890' })
  @IsString()
  storeId: string;

  @ApiProperty({ example: 5, minimum: 1, maximum: 5 })
  @IsNumber()
  @Min(1)
  @Max(5)
  rating: number;

  @ApiPropertyOptional({ example: 'Fast delivery and genuine medicines.' })
  @IsOptional()
  @IsString()
  reviewText?: string;
}

export class CreateCouponDto {
  @ApiProperty({ example: 'MEDI10' })
  @IsString()
  @IsNotEmpty()
  code: string;

  @ApiProperty({ example: 'PERCENTAGE', enum: ['PERCENTAGE', 'FLAT'] })
  @IsString()
  discountType: string;

  @ApiProperty({ example: 10 })
  @IsNumber()
  discountValue: number;

  @ApiProperty({ example: '2026-01-01T00:00:00Z' })
  @IsString()
  startsAt: string;

  @ApiProperty({ example: '2026-12-31T23:59:59Z' })
  @IsString()
  expiresAt: string;

  @ApiPropertyOptional({ example: 299 })
  @IsOptional()
  @IsNumber()
  minOrderValue?: number;

  @ApiPropertyOptional({ example: 100 })
  @IsOptional()
  @IsNumber()
  maxDiscountAmount?: number;
}
