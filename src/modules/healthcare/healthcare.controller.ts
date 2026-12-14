import {
  Controller,
  Get,
  Post,
  Put,
  Param,
  Body,
  Query,
  Req,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiParam, ApiQuery, ApiBearerAuth } from '@nestjs/swagger';
import { HealthcareService } from './healthcare.service';
import { Public } from '../../common/decorators/public.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { SWAGGER_TAGS } from '../../common/swagger/swagger.config';
import { CareProviderType } from './entities/service-provider.entity';

@ApiTags(SWAGGER_TAGS.HEALTHCARE)
@Controller()
export class HealthcareController {
  constructor(private readonly healthcareService: HealthcareService) {}

  // ==================== SPECIALTIES & DOCTORS ====================
  @Public()
  @Get('doctors/specialties')
  @ApiOperation({ summary: 'Get all 16 doctor specialties with active specialist counts' })
  getSpecialties() {
    return this.healthcareService.getSpecialties();
  }

  @Public()
  @Post('doctors/register')
  @ApiOperation({ summary: 'Doctor Google-Form profile registration (pending Admin approval)' })
  registerDoctor(@Body() data: any) {
    return this.healthcareService.registerDoctor(data);
  }

  @Public()
  @Post('doctors/login')
  @ApiOperation({ summary: 'Doctor login to view/update profile form and appointments' })
  loginDoctor(@Body() data: { phone?: string; email?: string; password?: string }) {
    return this.healthcareService.loginDoctor(data);
  }

  @Public()
  @Put('doctors/profile/:id')
  @ApiOperation({ summary: 'Update doctor profile details' })
  updateDoctorProfile(@Param('id') id: string, @Body() data: any) {
    return this.healthcareService.updateDoctorProfile(id, data);
  }

  @Public()
  @Get('doctors')
  @ApiOperation({ summary: 'Search approved doctors sorted by nearest West Bengal practice location first' })
  @ApiQuery({ name: 'specialty', required: false })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'city', required: false })
  @ApiQuery({ name: 'lat', required: false })
  @ApiQuery({ name: 'lng', required: false })
  @ApiQuery({ name: 'type', required: false, enum: ['ALL', 'CHAMBER', 'VIDEO'] })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'limit', required: false })
  getDoctors(
    @Query('specialty') specialty?: string,
    @Query('search') search?: string,
    @Query('city') city?: string,
    @Query('lat') lat?: number,
    @Query('lng') lng?: number,
    @Query('type') type?: 'ALL' | 'CHAMBER' | 'VIDEO',
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.healthcareService.getDoctors({ specialty, search, city, lat, lng, type, page, limit });
  }

  @ApiBearerAuth('access-token')
  @Post('doctors/appointments')
  @ApiOperation({ summary: 'Book doctor appointment (₹100 booking fee; Admin confirms chamber, hours & serial)' })
  bookAppointment(@Body() data: any, @Req() req: any) {
    const userId = req.user?.id || data.userId || null;
    return this.healthcareService.bookAppointment(userId, data);
  }

  @ApiBearerAuth('access-token')
  @Get('doctors/appointments/my')
  @ApiOperation({ summary: 'Get patient appointment history with confirmed chamber, hours & serial number' })
  getUserAppointments(@Req() req: any, @Query('phone') phone?: string) {
    return this.healthcareService.getUserAppointments(req.user?.id || null, phone);
  }

  @ApiBearerAuth('access-token')
  @Put('doctors/appointments/:id/cancel')
  @ApiOperation({ summary: 'Cancel a doctor appointment' })
  @ApiParam({ name: 'id', description: 'Appointment UUID' })
  cancelAppointment(@Param('id') id: string) {
    return this.healthcareService.cancelAppointment(id);
  }

  @Public()
  @Get('doctors/:id')
  @ApiOperation({ summary: 'Get doctor profile and available appointment slots' })
  @ApiParam({ name: 'id', description: 'Doctor UUID' })
  getDoctorById(@Param('id') id: string) {
    return this.healthcareService.getDoctorById(id);
  }

  // ==================== AMBULANCE BOOKING & PROVIDERS ====================
  @Public()
  @Post('ambulance-providers/register')
  @ApiOperation({ summary: 'Ambulance owner profile registration (license, phone, owner name)' })
  registerAmbulanceProvider(@Body() data: any) {
    return this.healthcareService.registerAmbulanceProvider(data);
  }

  @Public()
  @Get('ambulance-providers')
  @ApiOperation({ summary: 'List active ambulance providers sorted by proximity' })
  getAmbulanceProviders(@Query('lat') lat?: number, @Query('lng') lng?: number) {
    return this.healthcareService.getAmbulanceProviders(lat ? Number(lat) : undefined, lng ? Number(lng) : undefined);
  }

  @ApiBearerAuth('access-token')
  @Post('emergency/ambulance')
  @ApiOperation({ summary: 'Request nearest ambulance (notifies nearest providers & Admin)' })
  requestAmbulance(@Body() data: any, @Req() req: any) {
    const userId = req.user?.id || null;
    return this.healthcareService.createEmergencyRequest(userId, { ...data, requestType: 'AMBULANCE' });
  }

  @ApiBearerAuth('access-token')
  @Post('emergency/medicine')
  @ApiOperation({ summary: 'Request urgent emergency critical medicine delivery' })
  requestEmergencyMedicine(@Body() data: any, @Req() req: any) {
    const userId = req.user?.id || null;
    return this.healthcareService.createEmergencyRequest(userId, { ...data, requestType: 'EMERGENCY_MEDICINE' });
  }

  @Public()
  @Get('emergency/status/:id')
  @ApiOperation({ summary: 'Track status of SOS emergency ambulance/medicine request' })
  @ApiParam({ name: 'id', description: 'Emergency request UUID' })
  getEmergencyStatus(@Param('id') id: string) {
    return this.healthcareService.getEmergencyStatus(id);
  }

  // ==================== BLOOD TEST BOOKING (LABS WITH 30-40% DISCOUNT) ====================
  @Public()
  @Post('labs/register')
  @ApiOperation({ summary: 'Register pathological laboratory profile' })
  registerLab(@Body() data: any) {
    return this.healthcareService.registerLab(data);
  }

  @Public()
  @Post('labs/:id/rates/sync')
  @ApiOperation({ summary: 'Sync lab software rates (applies 30%-40% discount automatically)' })
  syncLabRates(@Param('id') id: string, @Body() body: { rates: any[] }) {
    return this.healthcareService.syncLabRates(id, body.rates || []);
  }

  @Public()
  @Get('labs')
  @ApiOperation({ summary: 'List pathological labs with discounted test rates' })
  getLabs() {
    return this.healthcareService.getLabs();
  }

  @ApiBearerAuth('access-token')
  @Post('blood-tests/prescription-request')
  @ApiOperation({ summary: 'Upload prescription and receive quotes from 4-5 labs with 30%-40% discount' })
  createBloodTestRequest(@Body() data: any, @Req() req: any) {
    return this.healthcareService.createBloodTestPrescriptionRequest(req.user?.id || null, data);
  }

  @ApiBearerAuth('access-token')
  @Post('blood-tests/book/:requestId')
  @ApiOperation({ summary: 'Select lab quote, pay, notify Admin for next-day home blood sample collection' })
  bookBloodTestQuote(@Param('requestId') requestId: string, @Body() data: any) {
    return this.healthcareService.bookBloodTestQuote(requestId, data);
  }

  @ApiBearerAuth('access-token')
  @Get('blood-tests/my')
  @ApiOperation({ summary: 'Get patient blood test requests & bookings' })
  getBloodTestRequests(@Req() req: any, @Query('phone') phone?: string) {
    return this.healthcareService.getBloodTestRequests(req.user?.id || null, phone);
  }

  @Public()
  @Get('blood-tests/:id')
  @ApiOperation({ summary: 'Get blood test request & 4-5 lab quotes by ID' })
  getBloodTestRequestById(@Param('id') id: string) {
    return this.healthcareService.getBloodTestRequestById(id);
  }

  // ==================== ALL DIAGNOSTIC TESTS (20% DISCOUNT) ====================
  @Public()
  @Post('diagnostics/providers/register')
  @ApiOperation({ summary: 'Register diagnostic center, hospital, or nursing home with software integration' })
  registerDiagnosticCenter(@Body() data: any) {
    return this.healthcareService.registerDiagnosticCenter(data);
  }

  @Public()
  @Post('diagnostics/providers/:id/tests/sync')
  @ApiOperation({ summary: 'Sync diagnostic test rates from facility software (displays with 20% discount)' })
  syncDiagnosticTests(@Param('id') id: string, @Body() body: { tests: any[] }) {
    return this.healthcareService.syncDiagnosticTests(id, body.tests || []);
  }

  @Public()
  @Get('diagnostics/providers')
  @ApiOperation({ summary: 'List diagnostic centers, hospitals, and nursing homes' })
  getDiagnosticCenters() {
    return this.healthcareService.getDiagnosticCenters();
  }

  @Public()
  @Get('diagnostics/tests')
  @ApiOperation({ summary: 'Browse all diagnostic tests displayed with flat 20% discount' })
  getDiagnosticTests(
    @Query('search') search?: string,
    @Query('category') category?: string,
    @Query('facilityType') facilityType?: string,
    @Query('city') city?: string,
  ) {
    return this.healthcareService.getDiagnosticTests({ search, category, facilityType, city });
  }

  @ApiBearerAuth('access-token')
  @Post('diagnostics/book')
  @ApiOperation({ summary: 'Book a diagnostic test (20% discount applied)' })
  bookDiagnosticTest(@Body() data: any, @Req() req: any) {
    return this.healthcareService.bookDiagnosticTest(req.user?.id || null, data);
  }

  @ApiBearerAuth('access-token')
  @Get('diagnostics/bookings/my')
  @ApiOperation({ summary: 'Get patient diagnostic test bookings' })
  getDiagnosticBookings(@Req() req: any, @Query('phone') phone?: string) {
    return this.healthcareService.getDiagnosticBookings(req.user?.id || null, phone);
  }

  // ==================== PHYSIOTHERAPISTS, HOME CARETAKERS/NURSES, PHARMACISTS ====================
  private resolveProviderType(type: string): CareProviderType {
    const normalized = type.toLowerCase();
    if (normalized === 'physiotherapists' || normalized === 'physiotherapist') return 'PHYSIOTHERAPIST';
    if (normalized === 'nurses' || normalized === 'nurse') return 'NURSE';
    if (normalized === 'pharmacists' || normalized === 'pharmacist') return 'PHARMACIST';
    return 'PHYSIOTHERAPIST';
  }

  @Public()
  @Post('providers/:type/register')
  @ApiOperation({ summary: 'Google-Form registration for Physiotherapist, Nurse, or Pharmacist (auto-creates profile)' })
  registerServiceProvider(@Param('type') type: string, @Body() data: any) {
    return this.healthcareService.registerServiceProvider(this.resolveProviderType(type), data);
  }

  @Public()
  @Get('providers/:type')
  @ApiOperation({ summary: 'List active Physiotherapists, Nurses, or Pharmacists (sorted by vicinity)' })
  listServiceProviders(
    @Param('type') type: string,
    @Query('search') search?: string,
    @Query('city') city?: string,
    @Query('lat') lat?: number,
    @Query('lng') lng?: number,
  ) {
    return this.healthcareService.listServiceProviders(this.resolveProviderType(type), { search, city, lat, lng });
  }

  @ApiBearerAuth('access-token')
  @Post('providers/:type/book')
  @ApiOperation({ summary: 'Book Physiotherapist, Nurse, or Pharmacist (₹2,000-₹3,000 advance for Pharmacist)' })
  bookServiceProvider(@Param('type') type: string, @Body() data: any, @Req() req: any) {
    return this.healthcareService.bookServiceProvider(this.resolveProviderType(type), req.user?.id || null, data);
  }

  @ApiBearerAuth('access-token')
  @Get('providers-bookings/my')
  @ApiOperation({ summary: 'Get patient bookings for Physiotherapist, Nurse, or Pharmacist' })
  getServiceProviderBookings(@Req() req: any, @Query('phone') phone?: string, @Query('type') type?: string) {
    return this.healthcareService.getServiceProviderBookings(
      req.user?.id || null,
      phone,
      type ? this.resolveProviderType(type) : undefined,
    );
  }

  // ==================== HEALTH PACKAGES ====================
  @Public()
  @Get('health-packages')
  @ApiOperation({ summary: 'List curated lab health checkup packages' })
  @ApiQuery({ name: 'category', required: false })
  getHealthPackages(@Query('category') category?: string) {
    return this.healthcareService.getHealthPackages(category);
  }

  @Public()
  @Get('health-packages/:idOrSlug')
  @ApiOperation({ summary: 'Get health package details and included diagnostic tests' })
  @ApiParam({ name: 'idOrSlug', description: 'Package slug or UUID' })
  getHealthPackageById(@Param('idOrSlug') idOrSlug: string) {
    return this.healthcareService.getHealthPackageById(idOrSlug);
  }

  @ApiBearerAuth('access-token')
  @Post('health-packages/book')
  @ApiOperation({ summary: 'Book lab sample collection for health package' })
  bookHealthPackage(@Body() data: any, @Req() req: any) {
    const userId = req.user?.id || data.userId || null;
    return this.healthcareService.bookHealthPackage(userId, data);
  }

  @Get('health-packages/bookings/my')
  @ApiOperation({ summary: 'Get user health package bookings' })
  getUserHealthBookings(@Req() req: any) {
    return this.healthcareService.getUserHealthBookings(req.user?.id);
  }

  // ==================== CONTACT FORM ====================
  @Public()
  @Post('contact')
  @ApiOperation({ summary: 'Submit contact/support inquiry from landing page' })
  submitContactForm(@Body() data: any) {
    return this.healthcareService.createContactMessage(data);
  }

  @ApiBearerAuth('access-token')
  @Roles('ADMIN')
  @Get('contact/messages')
  @ApiOperation({ summary: 'List customer inquiries (Admin only)' })
  getContactMessages(@Query('status') status?: string) {
    return this.healthcareService.getContactMessages(status);
  }
}
