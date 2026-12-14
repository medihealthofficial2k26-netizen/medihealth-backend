import { Controller, Post, Get, Body, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { AuthService } from './auth.service';
import {
  SendOtpDto,
  VerifyOtpDto,
  RegisterDto,
  LoginDto,
  CreateAddressDto,
  ConsentDto,
} from './dto/auth.dto';
import { Public } from '../../common/decorators/public.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { SWAGGER_TAGS } from '../../common/swagger/swagger.config';

@ApiTags(SWAGGER_TAGS.AUTH)
@Controller('auth')
export class AuthController {
  constructor(private authService: AuthService) {}

  @Public()
  @Post('otp/send')
  @ApiOperation({ summary: 'Send OTP to phone number' })
  sendOtp(@Body() dto: SendOtpDto) {
    return this.authService.sendOtp(dto);
  }

  @Public()
  @Post('otp/verify')
  @ApiOperation({ summary: 'Verify OTP and get JWT token' })
  verifyOtp(@Body() dto: VerifyOtpDto) {
    return this.authService.verifyOtp(dto);
  }

  @Public()
  @Post('register')
  @ApiOperation({ summary: 'Register new customer account' })
  register(@Body() dto: RegisterDto) {
    return this.authService.register(dto);
  }

  @Public()
  @Post('pharmacy/register')
  @ApiOperation({ summary: 'Pharmacy onboarding registration (creates MERCHANT user + PENDING store)' })
  registerPharmacy(@Body() body: any) {
    return this.authService.registerPharmacy(body);
  }

  @Public()
  @Post('login')
  @ApiOperation({ summary: 'Login with email or phone and password' })
  login(@Body() dto: LoginDto) {
    return this.authService.login(dto);
  }

  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('access-token')
  @Post('logout')
  @ApiOperation({ summary: 'Logout and revoke active JWT session' })
  logout(@Req() req: Request, @CurrentUser() user: { id: string }, @Body() body?: { allDevices?: boolean }) {
    const authHeader = req.headers['authorization'] || req.headers['Authorization'];
    const token = typeof authHeader === 'string' ? authHeader.replace(/^Bearer\s+/i, '').trim() : '';
    return this.authService.logout(user.id, token, body?.allDevices);
  }

  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('access-token')
  @Get('profile')
  @ApiOperation({ summary: 'Get current user profile' })
  getProfile(@CurrentUser() user: { id: string }) {
    return this.authService.getProfile(user.id);
  }

  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('access-token')
  @Post('addresses')
  @ApiOperation({ summary: 'Add delivery address' })
  addAddress(@CurrentUser() user: { id: string }, @Body() dto: CreateAddressDto) {
    return this.authService.addAddress(user.id, dto);
  }

  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('access-token')
  @Get('addresses')
  @ApiOperation({ summary: 'List user addresses' })
  listAddresses(@CurrentUser() user: { id: string }) {
    return this.authService.listAddresses(user.id);
  }

  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('access-token')
  @Post('consent')
  @ApiOperation({ summary: 'Record health data consent (DPDP/HIPAA)' })
  recordConsent(
    @CurrentUser() user: { id: string },
    @Body() dto: ConsentDto,
    @Req() req: Request,
  ) {
    const ip = req.ip || req.headers['x-forwarded-for']?.toString() || '0.0.0.0';
    return this.authService.recordConsent(user.id, dto, ip);
  }
}
