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
import { MerchantService } from './merchant.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { SWAGGER_TAGS } from '../../common/swagger/swagger.config';

@ApiTags(SWAGGER_TAGS.MERCHANT)
@ApiBearerAuth('access-token')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('MERCHANT')
@Controller('merchant')
export class MerchantController {
  constructor(private merchantService: MerchantService) {}

  // ==================== ONBOARDING & DOCUMENT UPLOAD (AVAILABLE BEFORE ADMIN APPROVAL) ====================
  @Get('onboarding/status')
  @ApiOperation({ summary: 'Get logged-in pharmacy approval status & uploaded verification documents' })
  getOnboardingStatus(@Req() req: any) {
    return this.merchantService.getOnboardingStatus(req.user.id);
  }

  @Get('documents')
  @ApiOperation({ summary: 'List uploaded pharmacy verification documents' })
  getDocuments(@Req() req: any) {
    return this.merchantService.getDocuments(req.user.id);
  }

  @Post('documents')
  @ApiOperation({ summary: 'Upload pharmacy document (Drug License, GST, Owner ID, Shop Photo) after login' })
  uploadDocument(
    @Req() req: any,
    @Body() body: { documentType: string; documentUrl: string; expiryDate?: string; notes?: string },
  ) {
    return this.merchantService.uploadDocument(req.user.id, body);
  }

  @Post('documents/batch')
  @ApiOperation({ summary: 'Upload multiple pharmacy verification documents at once' })
  uploadDocumentsBatch(
    @Req() req: any,
    @Body()
    body: {
      documents: { documentType: string; documentUrl: string; expiryDate?: string; notes?: string }[];
    },
  ) {
    return this.merchantService.uploadDocumentsBatch(req.user.id, body?.documents);
  }

  // ==================== OPERATIONAL MERCHANT ENDPOINTS (REQUIRE ADMIN APPROVAL) ====================
  @Get('dashboard/stats')
  @ApiOperation({ summary: 'Get pharmacy merchant overview metrics (requires Admin approval)' })
  @ApiQuery({ name: 'storeId', required: false })
  getDashboardStats(@Req() req: any, @Query('storeId') storeId?: string) {
    return this.merchantService.getDashboardStats(req.user.id, storeId);
  }

  @Get('prescriptions/latest')
  @ApiOperation({ summary: 'Get latest pending prescription upload' })
  getLatestPrescription(@Req() req: any) {
    return this.merchantService.getLatestPrescription(req.user.id);
  }

  @Get('orders')
  @ApiOperation({ summary: 'List store customer orders' })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'pageSize', required: false })
  @ApiQuery({ name: 'status', required: false })
  getOrders(
    @Req() req: any,
    @Query('page') page?: number,
    @Query('pageSize') pageSize?: number,
    @Query('status') status?: string,
  ) {
    return this.merchantService.getOrders(req.user.id, Number(page) || 1, Number(pageSize) || 20, status);
  }

  @Put('orders/:id/status')
  @ApiOperation({ summary: 'Update order fulfillment stage' })
  @ApiParam({ name: 'id', description: 'Order UUID' })
  updateOrderStatus(@Req() req: any, @Param('id') id: string, @Body() body: { status: string }) {
    return this.merchantService.updateOrderStatus(req.user.id, id, body.status);
  }

  @Post('orders/:id/prepare-bill')
  @ApiOperation({ summary: 'Pharmacy prepares medicines and generates bill in its own name with patient details' })
  @ApiParam({ name: 'id', description: 'Order UUID' })
  prepareAndGenerateBill(@Req() req: any, @Param('id') id: string, @Body() body: { notes?: string }) {
    return this.merchantService.prepareAndGenerateBill(req.user.id, id, body?.notes);
  }

  @Put('orders/:id/handover')
  @ApiOperation({ summary: 'Pharmacy hands over prepared order to arriving delivery person' })
  @ApiParam({ name: 'id', description: 'Order UUID' })
  handoverOrder(@Req() req: any, @Param('id') id: string) {
    return this.merchantService.handoverToDelivery(req.user.id, id);
  }

  @Get('notifications')
  @ApiOperation({ summary: 'Get pharmacy notifications for forwarded orders' })
  getNotifications(@Req() req: any) {
    return this.merchantService.getNotifications(req.user.id);
  }

  @Get('inventory')
  @ApiOperation({ summary: 'List store inventory and rack locations' })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'pageSize', required: false })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'status', required: false })
  getInventory(
    @Req() req: any,
    @Query('page') page?: number,
    @Query('pageSize') pageSize?: number,
    @Query('search') search?: string,
    @Query('status') status?: string,
  ) {
    return this.merchantService.getInventory(
      req.user.id,
      Number(page) || 1,
      Number(pageSize) || 20,
      search,
      status,
    );
  }

  @Post('inventory')
  @ApiOperation({ summary: 'Add or update an item/medicine in store inventory' })
  addInventoryItem(@Req() req: any, @Body() body: any) {
    return this.merchantService.addInventoryItem(req.user.id, body);
  }

  @Get('inventory/excel-template')
  @ApiOperation({ summary: 'Download Excel (.xlsx) template for pharmacy inventory bulk import' })
  downloadInventoryExcelTemplate(@Res() res: any) {
    const buffer = this.merchantService.getInventoryExcelTemplate();
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.setHeader('Content-Disposition', 'attachment; filename="inventory-import-template.xlsx"');
    return res.send(buffer);
  }

  @Post('inventory/import-excel')
  @UseInterceptors(FileInterceptor('file'))
  @ApiOperation({ summary: 'Bulk import store inventory items from an Excel (.xlsx/.xls/.csv) file' })
  importInventoryFromExcel(@Req() req: any, @UploadedFile() file: any) {
    if (!file?.buffer) {
      throw new BadRequestException('Please upload an Excel or CSV file in the "file" field.');
    }
    return this.merchantService.importInventoryFromExcel(req.user.id, file.buffer);
  }

  @Put('inventory/:id')
  @ApiOperation({ summary: 'Update inventory item details, stock, price, image, or active status' })
  @ApiParam({ name: 'id', description: 'Store inventory UUID' })
  updateInventoryItem(@Req() req: any, @Param('id') id: string, @Body() body: any) {
    return this.merchantService.updateInventoryItem(req.user.id, id, body);
  }

  @Post('inventory/:id/add-stock')
  @ApiOperation({ summary: 'Add stock quantity (and optional batch/expiry) to inventory item' })
  @ApiParam({ name: 'id', description: 'Store inventory UUID' })
  addInventoryStock(
    @Req() req: any,
    @Param('id') id: string,
    @Body() body: { addQuantity: number; batchNumber?: string; expiryDate?: string },
  ) {
    return this.merchantService.addInventoryStock(req.user.id, id, body);
  }

  @Put('inventory/:id/status')
  @ApiOperation({ summary: 'Toggle or set active/inactive availability for an inventory item' })
  @ApiParam({ name: 'id', description: 'Store inventory UUID' })
  setInventoryItemStatus(
    @Req() req: any,
    @Param('id') id: string,
    @Body() body: { isActive?: boolean },
  ) {
    return this.merchantService.setInventoryItemStatus(req.user.id, id, body?.isActive);
  }

  @Delete('inventory/:id')
  @ApiOperation({ summary: 'Delete an inventory item from the merchant store' })
  @ApiParam({ name: 'id', description: 'Store inventory UUID' })
  deleteInventoryItem(@Req() req: any, @Param('id') id: string) {
    return this.merchantService.deleteInventoryItem(req.user.id, id);
  }

  @Get('prescriptions')
  @ApiOperation({ summary: 'List store prescriptions' })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'pageSize', required: false })
  @ApiQuery({ name: 'status', required: false })
  getPrescriptions(
    @Req() req: any,
    @Query('page') page?: number,
    @Query('pageSize') pageSize?: number,
    @Query('status') status?: string,
  ) {
    return this.merchantService.getPrescriptions(req.user.id, Number(page) || 1, Number(pageSize) || 20, status);
  }

  @Put('prescriptions/:id/approve')
  @ApiOperation({ summary: 'Approve and digitize prescription items' })
  @ApiParam({ name: 'id', description: 'Prescription UUID' })
  approvePrescription(@Req() req: any, @Param('id') id: string, @Body() body: any) {
    return this.merchantService.approvePrescription(req.user.id, id, body);
  }

  @Put('prescriptions/:id/reject')
  @ApiOperation({ summary: 'Reject invalid prescription scan' })
  @ApiParam({ name: 'id', description: 'Prescription UUID' })
  rejectPrescription(@Req() req: any, @Param('id') id: string, @Body() body: { reason?: string }) {
    return this.merchantService.rejectPrescription(req.user.id, id, body?.reason);
  }

  @Get('erp/logs')
  @ApiOperation({ summary: 'View ERP software inventory synchronization audit trail' })
  getErpLogs(@Req() req: any) {
    return this.merchantService.getErpLogs(req.user.id);
  }

  @Post('erp/sync')
  @ApiOperation({ summary: 'Trigger on-demand ERP software inventory synchronization' })
  triggerErpSync(@Req() req: any, @Body() body: { storeId?: string; syncType?: string }) {
    return this.merchantService.triggerErpSync(req.user.id, body?.storeId, body?.syncType);
  }

  @Get('erp/status')
  @ApiOperation({ summary: 'Check live status and configuration of ERP software bridge' })
  getErpStatus(@Req() req: any) {
    return this.merchantService.getErpStatus(req.user.id);
  }

  @Put('erp/config')
  @ApiOperation({ summary: 'Update pharmacy software type, client user, API token, and sync preferences' })
  saveErpConfig(
    @Req() req: any,
    @Body()
    body: {
      softwareType?: string;
      clientUser?: string;
      apiToken?: string;
      syncIntervalMinutes?: number;
      autoSyncEnabled?: boolean;
    },
  ) {
    return this.merchantService.saveErpConfig(req.user.id, body || {});
  }

  @Get('marg/logs')
  @ApiOperation({ summary: 'View ERP inventory synchronization audit trail (legacy alias)' })
  getMargLogs(@Req() req: any) {
    return this.merchantService.getErpLogs(req.user.id);
  }

  @Post('marg/sync')
  @ApiOperation({ summary: 'Trigger on-demand ERP inventory synchronization (legacy alias)' })
  triggerMargSync(@Req() req: any, @Body() body: { storeId?: string; syncType?: string }) {
    return this.merchantService.triggerErpSync(req.user.id, body?.storeId, body?.syncType);
  }

  @Get('marg/status')
  @ApiOperation({ summary: 'Check live status of ERP bridge connection (legacy alias)' })
  getMargStatus(@Req() req: any) {
    return this.merchantService.getErpStatus(req.user.id);
  }

  @Get('delivery')
  @ApiOperation({ summary: 'List store orders ready for delivery or assigned to riders' })
  getDeliveries(
    @Req() req: any,
    @Query('page') page?: number,
    @Query('pageSize') pageSize?: number,
    @Query('search') search?: string,
    @Query('status') status?: string,
  ) {
    return this.merchantService.getDeliveries(
      req.user.id,
      Number(page) || 1,
      Number(pageSize) || 20,
      search,
      status,
    );
  }

  @Get('delivery/agents')
  @ApiOperation({ summary: 'List registered delivery boys available for dispatch' })
  getDeliveryAgents(@Req() req: any) {
    return this.merchantService.getDeliveryAgents(req.user.id);
  }

  @Post('delivery/agents')
  @ApiOperation({ summary: 'Add a new delivery boy from the Merchant Portal' })
  createDeliveryAgent(@Req() req: any, @Body() body: any) {
    return this.merchantService.createDeliveryAgent(req.user.id, body);
  }

  @Post('delivery/dispatch')
  @ApiOperation({ summary: 'Assign delivery boy and/or dispatch order package' })
  dispatchDelivery(
    @Req() req: any,
    @Body() body: { orderId: string; agentId?: string; markOutForDelivery?: boolean },
  ) {
    return this.merchantService.dispatchDelivery(req.user.id, body);
  }

  @Get('analytics')
  @ApiOperation({ summary: 'Store sales metrics and revenue breakdown' })
  getAnalytics(@Req() req: any) {
    return this.merchantService.getAnalytics(req.user.id);
  }

  @Get('settings')
  @ApiOperation({ summary: 'Get merchant store configurations' })
  getSettings(@Req() req: any) {
    return this.merchantService.getSettings(req.user.id);
  }

  @Put('settings')
  @ApiOperation({ summary: 'Update merchant store configurations' })
  updateSettings(@Req() req: any, @Body() body: any) {
    return this.merchantService.updateSettings(req.user.id, body);
  }
}
