import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  Req,
  Res,
  UseGuards,
  UseInterceptors,
  UploadedFile,
  BadRequestException,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiOperation, ApiTags, ApiQuery, ApiParam } from '@nestjs/swagger';
import { AdminService } from './admin.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { SWAGGER_TAGS } from '../../common/swagger/swagger.config';

@ApiTags(SWAGGER_TAGS.ADMIN)
@ApiBearerAuth('access-token')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
@Controller('admin')
export class AdminController {
  constructor(private adminService: AdminService) {}

  @Get('notifications')
  @ApiOperation({ summary: 'Get real-time Admin notifications across all 8 services' })
  getNotifications() {
    return this.adminService.getNotifications();
  }

  @Put('notifications/:id/read')
  @ApiOperation({ summary: 'Mark an Admin notification as read' })
  markNotificationRead(@Param('id') id: string) {
    return this.adminService.markNotificationRead(id);
  }

  @Put('notifications/read-all')
  @ApiOperation({ summary: 'Mark all Admin notifications as read' })
  markAllNotificationsRead() {
    return this.adminService.markAllNotificationsRead();
  }

  @Get('dashboard/stats')
  @ApiOperation({ summary: 'Get Super Admin overview metrics and sparklines' })
  getDashboardStats() {
    return this.adminService.getDashboardStats();
  }

  @Get('stores/pending')
  @ApiOperation({ summary: 'List pending pharmacy store registrations' })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'pageSize', required: false })
  getPendingStores(@Query('page') page?: number, @Query('pageSize') pageSize?: number) {
    return this.adminService.getPendingStores(Number(page) || 1, Number(pageSize) || 10);
  }

  @Get('stores')
  @ApiOperation({ summary: 'List all pharmacy stores with search' })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'pageSize', required: false })
  @ApiQuery({ name: 'search', required: false })
  getStores(
    @Query('page') page?: number,
    @Query('pageSize') pageSize?: number,
    @Query('search') search?: string,
  ) {
    return this.adminService.getStores(Number(page) || 1, Number(pageSize) || 20, search);
  }

  @Get('stores/:id/documents')
  @ApiOperation({ summary: 'View uploaded verification documents for a pharmacy store' })
  @ApiParam({ name: 'id', description: 'Store UUID' })
  getStoreDocuments(@Param('id') id: string) {
    return this.adminService.getStoreDocuments(id);
  }

  @Put('stores/:id/approve')
  @ApiOperation({ summary: 'Approve and verify a pharmacy store' })
  @ApiParam({ name: 'id', description: 'Store UUID' })
  approveStore(@Param('id') id: string) {
    return this.adminService.approveStore(id);
  }

  @Put('stores/:id/reject')
  @ApiOperation({ summary: 'Reject a pharmacy store registration' })
  @ApiParam({ name: 'id', description: 'Store UUID' })
  rejectStore(@Param('id') id: string, @Body() body: { reason?: string }) {
    return this.adminService.rejectStore(id, body?.reason);
  }

  @Get('catalog')
  @ApiOperation({ summary: 'List drug catalog products' })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'pageSize', required: false })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'status', required: false })
  getCatalog(
    @Query('page') page?: number,
    @Query('pageSize') pageSize?: number,
    @Query('search') search?: string,
    @Query('status') status?: string,
  ) {
    return this.adminService.getCatalog(Number(page) || 1, Number(pageSize) || 20, search, status);
  }

  @Post('catalog')
  @ApiOperation({ summary: 'Add or update a medicine/product in the platform catalog' })
  createCatalogProduct(@Body() body: any) {
    return this.adminService.createCatalogProduct(body);
  }

  @Put('catalog/:id')
  @ApiOperation({ summary: 'Update a catalog medicine/product details, image, status, or pricing' })
  @ApiParam({ name: 'id', description: 'Medicine UUID' })
  updateCatalogProduct(@Param('id') id: string, @Body() body: any) {
    return this.adminService.updateCatalogProduct(id, body);
  }

  @Post('catalog/:id/add-stock')
  @ApiOperation({ summary: 'Add stock for a catalog product to a store or all approved stores' })
  @ApiParam({ name: 'id', description: 'Medicine UUID' })
  addCatalogStock(
    @Param('id') id: string,
    @Body() body: { addQuantity: number; storeId?: string; mrp?: number; salePrice?: number; sku?: string },
  ) {
    return this.adminService.addCatalogStock(id, body);
  }

  @Put('catalog/:id/status')
  @ApiOperation({ summary: 'Set or toggle active/inactive status for a catalog product' })
  @ApiParam({ name: 'id', description: 'Medicine UUID' })
  setCatalogProductStatus(@Param('id') id: string, @Body() body: { isActive?: boolean; status?: string }) {
    return this.adminService.setCatalogProductStatus(id, body);
  }

  @Delete('catalog/:id')
  @ApiOperation({ summary: 'Delete a catalog medicine/product (when not linked to orders)' })
  @ApiParam({ name: 'id', description: 'Medicine UUID' })
  deleteCatalogProduct(@Param('id') id: string) {
    return this.adminService.deleteCatalogProduct(id);
  }

  @Get('catalog/excel-template')
  @ApiOperation({ summary: 'Download Excel (.xlsx) template for catalog bulk import' })
  downloadCatalogExcelTemplate(@Res() res: any) {
    const buffer = this.adminService.getCatalogExcelTemplate();
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.setHeader('Content-Disposition', 'attachment; filename="catalog-import-template.xlsx"');
    return res.send(buffer);
  }

  @Post('catalog/import-excel')
  @UseInterceptors(FileInterceptor('file'))
  @ApiOperation({ summary: 'Bulk import products/medicines from an Excel (.xlsx/.xls/.csv) file' })
  importCatalogFromExcel(@UploadedFile() file: any) {
    if (!file?.buffer) {
      throw new BadRequestException('Please upload an Excel or CSV file in the "file" field.');
    }
    return this.adminService.importCatalogFromExcel(file.buffer);
  }

  @Get('orders')
  @ApiOperation({ summary: 'List platform orders (routed to Admin first)' })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'pageSize', required: false })
  @ApiQuery({ name: 'status', required: false })
  getOrders(
    @Query('page') page?: number,
    @Query('pageSize') pageSize?: number,
    @Query('status') status?: string,
  ) {
    return this.adminService.getOrders(Number(page) || 1, Number(pageSize) || 20, status);
  }

  @Get('orders/:id/nearby-pharmacies')
  @ApiOperation({ summary: 'List nearest partner pharmacies within 10km for Admin order forwarding' })
  getNearbyPharmaciesForOrder(@Param('id') id: string) {
    return this.adminService.getNearbyPharmaciesForOrder(id);
  }

  @Put('orders/:id/forward')
  @ApiOperation({ summary: 'Forward order to nearest pharmacy and notify delivery person' })
  forwardOrderToPharmacy(
    @Param('id') id: string,
    @Req() req: any,
    @Body()
    body: {
      storeId: string;
      deliveryAgentId?: string;
      deliveryAgentName?: string;
      deliveryAgentPhone?: string;
    },
  ) {
    return this.adminService.forwardOrderToPharmacy(id, req.user?.id || null, body);
  }

  @Put('orders/:id/status')
  @ApiOperation({ summary: 'Update an order status' })
  @ApiParam({ name: 'id', description: 'Order UUID' })
  updateOrderStatus(@Param('id') id: string, @Body() body: { status: string }) {
    return this.adminService.updateOrderStatus(id, body.status);
  }

  @Get('unavailable-requests')
  @ApiOperation({ summary: 'List unavailable medicine "Order Now" requests from customers' })
  getUnavailableRequests() {
    return this.adminService.getUnavailableMedicineRequests();
  }

  @Put('unavailable-requests/:id/status')
  @ApiOperation({ summary: 'Update unavailable medicine request status' })
  updateUnavailableRequestStatus(
    @Param('id') id: string,
    @Body() body: { status: string; assignedStoreId?: string },
  ) {
    return this.adminService.updateUnavailableRequestStatus(id, body.status, body.assignedStoreId);
  }

  // ==================== DOCTORS & APPOINTMENTS ====================
  @Get('doctors')
  @ApiOperation({ summary: 'List all doctors (including pending approvals with certificates & photos)' })
  getDoctors(@Query('approvalStatus') approvalStatus?: string) {
    return this.adminService.getDoctorsForAdmin(approvalStatus);
  }

  @Put('doctors/:id/approve')
  @ApiOperation({ summary: 'Approve a doctor profile submission' })
  approveDoctor(@Param('id') id: string) {
    return this.adminService.approveDoctor(id);
  }

  @Put('doctors/:id/reject')
  @ApiOperation({ summary: 'Reject a doctor profile submission' })
  rejectDoctor(@Param('id') id: string, @Body() body: { reason?: string }) {
    return this.adminService.rejectDoctor(id, body?.reason);
  }

  @Put('doctors/:id/status')
  @ApiOperation({ summary: 'Activate or deactivate a doctor profile' })
  setDoctorStatus(@Param('id') id: string, @Body() body: { isActive?: boolean }) {
    return this.adminService.setDoctorActiveStatus(id, body?.isActive);
  }

  @Delete('doctors/:id')
  @ApiOperation({ summary: 'Delete a doctor profile (when not linked to appointments)' })
  deleteDoctor(@Param('id') id: string) {
    return this.adminService.deleteDoctor(id);
  }

  @Get('appointments')
  @ApiOperation({ summary: 'List ₹100 doctor appointment bookings awaiting or after Admin confirmation' })
  getAppointments() {
    return this.adminService.getAppointmentsForAdmin();
  }

  @Put('appointments/:id/confirm')
  @ApiOperation({ summary: 'Confirm specific clinic/chamber, consultation hours, and serial number' })
  confirmAppointment(
    @Param('id') id: string,
    @Body() body: { confirmedChamber: string; confirmedHours: string; serialNumber: string; adminNotes?: string },
  ) {
    return this.adminService.confirmAppointmentByAdmin(id, body);
  }

  // ==================== AMBULANCES, BLOOD TESTS, DIAGNOSTICS, CARE STAFF ====================
  @Get('ambulances')
  @ApiOperation({ summary: 'Get all ambulance owner profiles and emergency requests' })
  getAmbulances() {
    return this.adminService.getAmbulanceDashboard();
  }

  @Put('ambulances/requests/:id/dispatch')
  @ApiOperation({ summary: 'Assign/dispatch an ambulance provider to a request' })
  dispatchAmbulance(@Param('id') id: string, @Body() body: { providerId: string }) {
    return this.adminService.dispatchAmbulanceRequest(id, body.providerId);
  }

  @Get('blood-tests')
  @ApiOperation({ summary: 'List pathological labs and patient blood test prescription bookings' })
  getBloodTests() {
    return this.adminService.getBloodTestRequestsForAdmin();
  }

  @Put('blood-tests/:id/dispatch')
  @ApiOperation({ summary: 'Dispatch phlebotomist for next-day home blood sample collection' })
  dispatchBloodCollector(
    @Param('id') id: string,
    @Body() body: { collectorName: string; collectorPhone: string; collectionDate?: string; collectionTimeSlot?: string },
  ) {
    return this.adminService.dispatchBloodSampleCollector(id, body);
  }

  @Get('diagnostics')
  @ApiOperation({ summary: 'List diagnostic centers, hospitals, nursing homes, 20%-off tests & bookings' })
  getDiagnostics() {
    return this.adminService.getDiagnosticsForAdmin();
  }

  @Put('diagnostics/bookings/:id/status')
  @ApiOperation({ summary: 'Update diagnostic test booking status' })
  updateDiagnosticBookingStatus(
    @Param('id') id: string,
    @Body() body: { status: 'BOOKED' | 'CONFIRMED' | 'COMPLETED' | 'CANCELLED' },
  ) {
    return this.adminService.updateDiagnosticBookingStatus(id, body.status);
  }

  @Get('providers')
  @ApiOperation({ summary: 'List registered Physiotherapists, Nurses, and Pharmacists and their bookings' })
  getCareProviders() {
    return this.adminService.getCareProvidersForAdmin();
  }

  @Put('provider-bookings/:id/status')
  @ApiOperation({ summary: 'Update Physiotherapist, Nurse, or Pharmacist booking status' })
  updateProviderBookingStatus(
    @Param('id') id: string,
    @Body() body: { status: 'REQUESTED' | 'NOTIFIED' | 'CONFIRMED' | 'COMPLETED' | 'CANCELLED' },
  ) {
    return this.adminService.updateCareProviderBookingStatus(id, body.status);
  }

  // ==================== EXISTING ENDPOINTS ====================
  @Get('prescriptions')
  @ApiOperation({ summary: 'List customer prescriptions' })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'pageSize', required: false })
  @ApiQuery({ name: 'status', required: false })
  getPrescriptions(
    @Query('page') page?: number,
    @Query('pageSize') pageSize?: number,
    @Query('status') status?: string,
  ) {
    return this.adminService.getPrescriptions(Number(page) || 1, Number(pageSize) || 20, status);
  }

  @Get('payments')
  @ApiOperation({ summary: 'List payments and financial transactions' })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'pageSize', required: false })
  getPayments(@Query('page') page?: number, @Query('pageSize') pageSize?: number) {
    return this.adminService.getPayments(Number(page) || 1, Number(pageSize) || 20);
  }

  @Get('users')
  @ApiOperation({ summary: 'List platform users' })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'pageSize', required: false })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'status', required: false })
  getUsers(
    @Query('page') page?: number,
    @Query('pageSize') pageSize?: number,
    @Query('search') search?: string,
    @Query('status') status?: string,
  ) {
    return this.adminService.getUsers(Number(page) || 1, Number(pageSize) || 20, search, status);
  }

  @Post('users')
  @ApiOperation({ summary: 'Create a new platform user (Admin, Merchant, Support, Logistics, Customer)' })
  createUser(@Body() body: any) {
    return this.adminService.createUser(body);
  }

  @Put('users/:id')
  @ApiOperation({ summary: 'Edit a platform user (name, email, phone, role, status, optional password)' })
  @ApiParam({ name: 'id', description: 'User UUID' })
  updateUser(@Param('id') id: string, @Body() body: any) {
    return this.adminService.updateUser(id, body);
  }

  @Get('settings')
  @ApiOperation({ summary: 'Get platform configurations' })
  getSettings() {
    return this.adminService.getSettings();
  }

  @Put('settings')
  @ApiOperation({ summary: 'Update platform configurations' })
  updateSettings(@Body() body: any) {
    return this.adminService.updateSettings(body);
  }

  @Get('logistics')
  @ApiOperation({ summary: 'List all platform delivery shipments and unassigned dispatch orders' })
  getLogisticsShipments(
    @Query('page') page?: number,
    @Query('pageSize') pageSize?: number,
    @Query('search') search?: string,
    @Query('status') status?: string,
  ) {
    return this.adminService.getLogisticsShipments(
      Number(page) || 1,
      Number(pageSize) || 20,
      search,
      status,
    );
  }

  @Get('logistics/agents')
  @ApiOperation({ summary: 'List all registered delivery boys / riders' })
  getDeliveryAgents(@Query('search') search?: string, @Query('status') status?: string) {
    return this.adminService.getDeliveryAgents(search, status);
  }

  @Post('logistics/agents')
  @ApiOperation({ summary: 'Create a new delivery boy account and rider profile' })
  createDeliveryAgent(@Body() body: any) {
    return this.adminService.createDeliveryAgent(body);
  }

  @Put('logistics/agents/:id')
  @ApiOperation({ summary: 'Update delivery boy profile or status' })
  updateDeliveryAgent(@Param('id') id: string, @Body() body: any) {
    return this.adminService.updateDeliveryAgent(id, body);
  }

  @Post('logistics/assign')
  @ApiOperation({ summary: 'Assign a delivery boy to an order' })
  assignDeliveryAgent(@Body() body: { orderId: string; agentId: string }) {
    return this.adminService.assignDeliveryAgent(body.orderId, body.agentId);
  }

  @Get('system/status')
  @ApiOperation({ summary: 'Get platform service health status' })
  getSystemStatus() {
    return this.adminService.getSystemStatus();
  }
}
