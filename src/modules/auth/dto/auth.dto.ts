import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString, MinLength } from 'class-validator';

export class SendOtpDto {
  @ApiProperty({ example: '+919876543210' })
  @IsString()
  @IsNotEmpty()
  phone: string;

  @ApiPropertyOptional({ example: 'LOGIN', enum: ['LOGIN', 'REGISTER'] })
  @IsString()
  @IsOptional()
  purpose?: string;
}

export class VerifyOtpDto {
  @ApiProperty({ example: '+919876543210' })
  @IsString()
  @IsNotEmpty()
  phone: string;

  @ApiProperty({ example: '123456' })
  @IsString()
  @IsNotEmpty()
  otpCode: string;

  @ApiPropertyOptional({ example: 'LOGIN' })
  @IsString()
  @IsOptional()
  purpose?: string;
}

export class RegisterDto {
  @ApiProperty({ example: 'Rahul' })
  @IsString()
  @IsNotEmpty()
  firstName: string;

  @ApiPropertyOptional({ example: 'Verma' })
  @IsString()
  @IsOptional()
  lastName?: string;

  @ApiProperty({ example: '+919876543210' })
  @IsString()
  @IsNotEmpty()
  phone: string;

  @ApiPropertyOptional({ example: 'rahul@example.com' })
  @IsString()
  @IsOptional()
  email?: string;

  @ApiPropertyOptional({ example: 'password123' })
  @IsString()
  @MinLength(6)
  @IsOptional()
  password?: string;
}

export class LoginDto {
  @ApiPropertyOptional({ example: '+919999999999' })
  @IsString()
  @IsOptional()
  phone?: string;

  @ApiPropertyOptional({ example: 'admin@medihealth.co.in' })
  @IsString()
  @IsOptional()
  email?: string;

  @ApiProperty({ example: 'admin123' })
  @IsString()
  @IsNotEmpty()
  password: string;
}

export class CreateAddressDto {
  @ApiPropertyOptional({ example: 'Home' })
  @IsString()
  @IsOptional()
  label?: string;

  @ApiProperty({ example: '12 Park Street' })
  @IsString()
  @IsNotEmpty()
  addressLine1: string;

  @ApiPropertyOptional({ example: 'Near Metro Station' })
  @IsString()
  @IsOptional()
  addressLine2?: string;

  @ApiPropertyOptional({ example: 'Opposite City Mall' })
  @IsString()
  @IsOptional()
  landmark?: string;

  @ApiProperty({ example: 'Kolkata' })
  @IsString()
  @IsNotEmpty()
  city: string;

  @ApiProperty({ example: 'West Bengal' })
  @IsString()
  @IsNotEmpty()
  state: string;

  @ApiProperty({ example: '700016' })
  @IsString()
  @IsNotEmpty()
  pinCode: string;

  @ApiProperty({ example: 22.5726 })
  @IsNotEmpty()
  latitude: number;

  @ApiProperty({ example: 88.3639 })
  @IsNotEmpty()
  longitude: number;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  isDefault?: boolean;
}

export class ConsentDto {
  @ApiProperty({ example: 'HEALTH_DATA_STORAGE', enum: ['HEALTH_DATA_STORAGE', 'PRESCRIPTION_SHARING', 'MARKETING'] })
  @IsString()
  @IsNotEmpty()
  consentType: string;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  consentGiven?: boolean;
}
