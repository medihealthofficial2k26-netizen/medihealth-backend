import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsNumber, IsOptional, IsString, Min } from 'class-validator';

export class InitiatePaymentDto {
  @ApiProperty({ example: 'RAZORPAY', enum: ['RAZORPAY', 'STRIPE', 'COD'] })
  @IsString()
  gatewayName: string;

  @ApiProperty({ example: 'UPI', enum: ['CARD', 'UPI', 'WALLET', 'COD'] })
  @IsString()
  paymentMethod: string;
}

export class ConfirmPaymentDto {
  @ApiPropertyOptional({ example: 'pay_Mj8xK2l9QmN4vR' })
  @IsOptional()
  @IsString()
  gatewayPaymentId?: string;

  @ApiPropertyOptional({ example: { status: 'captured', method: 'upi' } })
  @IsOptional()
  gatewayResponse?: Record<string, unknown>;
}

export class RefundToWalletDto {
  @ApiProperty({ example: 'f47ac10b-58cc-4372-a567-0e02b2c3d479' })
  @IsString()
  paymentId: string;

  @ApiProperty({ example: 150.0 })
  @IsNumber()
  @Min(0.01)
  amount: number;

  @ApiProperty({ example: 'Prescription verification failed' })
  @IsString()
  reason: string;
}

export class CreateStripeCheckoutDto {
  @ApiPropertyOptional({ example: 'f47ac10b-58cc-4372-a567-0e02b2c3d479' })
  @IsOptional()
  @IsString()
  orderId?: string;

  @ApiPropertyOptional({ example: 250 })
  @IsOptional()
  @IsNumber()
  amount?: number;

  @ApiPropertyOptional({ example: 'MediHealth Medicine Order' })
  @IsOptional()
  @IsString()
  title?: string;

  @ApiPropertyOptional({ example: 'customer@medihealth.co.in' })
  @IsOptional()
  @IsString()
  customerEmail?: string;

  @ApiPropertyOptional({ example: 'MEDICINE_ORDER' })
  @IsOptional()
  @IsString()
  referenceType?: string;

  @ApiPropertyOptional({ example: 'f47ac10b-58cc-4372-a567-0e02b2c3d479' })
  @IsOptional()
  @IsString()
  referenceId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  successUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  cancelUrl?: string;
}

export class VerifyStripeSessionDto {
  @ApiProperty({ example: 'cs_test_a1b2c3' })
  @IsString()
  @IsNotEmpty()
  sessionId: string;

  @ApiPropertyOptional({ example: 'f47ac10b-58cc-4372-a567-0e02b2c3d479' })
  @IsOptional()
  @IsString()
  orderId?: string;
}
