import { Controller, Get, Post, Body, Param, Query, UseGuards, Req, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { Request, Response } from 'express';
import { PaymentsService, UpiInitiateDto, CardChargeDto } from './payments.service';
import {
  InitiatePaymentDto,
  ConfirmPaymentDto,
  RefundToWalletDto,
  CreateStripeCheckoutDto,
  VerifyStripeSessionDto,
} from './dto/payments.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { Public } from '../../common/decorators/public.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { SWAGGER_TAGS } from '../../common/swagger/swagger.config';

@ApiTags(SWAGGER_TAGS.PAYMENTS)
@Controller('payments')
export class PaymentsController {
  constructor(private paymentsService: PaymentsService) {}

  @Public()
  @Get('gateways')
  @ApiOperation({ summary: 'List active payment gateways' })
  listGateways() {
    return this.paymentsService.listGateways();
  }

  @Public()
  @Get('config')
  @ApiOperation({ summary: 'Get client payment configuration (Stripe publishable key & COD/Stripe options)' })
  getPaymentConfig() {
    return this.paymentsService.getPaymentConfig();
  }

  // ==================== STRIPE PAYMENTS ====================
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('access-token')
  @Post('stripe/checkout-session')
  @ApiOperation({ summary: 'Create a Stripe Checkout Session for an order or booking' })
  createStripeCheckout(@Body() body: CreateStripeCheckoutDto, @Req() req: Request) {
    const protocol = (req.headers['x-forwarded-proto'] as string) || req.protocol || 'http';
    const host = req.get('host') || 'localhost:3001';
    const backendBaseUrl = `${protocol}://${host}`;
    return this.paymentsService.createStripeCheckoutSession(body, backendBaseUrl);
  }

  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('access-token')
  @Post('stripe/verify')
  @ApiOperation({ summary: 'Verify Stripe Checkout Session status and settle order' })
  verifyStripeSession(@Body() body: VerifyStripeSessionDto) {
    return this.paymentsService.verifyStripeSession(body.sessionId, body.orderId);
  }

  @Public()
  @Get('stripe/callback/success')
  @ApiOperation({ summary: 'Stripe Checkout success redirect handler' })
  async stripeSuccessCallback(
    @Query('session_id') sessionId: string,
    @Query('orderId') orderId: string,
    @Res() res: Response,
  ) {
    let message = 'Your Stripe payment has been verified.';
    let invoice = '';
    try {
      const result = await this.paymentsService.verifyStripeSession(sessionId, orderId);
      if (result.paid) {
        invoice = (result as any).invoiceNumber ? `Invoice: ${(result as any).invoiceNumber}` : '';
      } else {
        message = 'Payment is still pending confirmation.';
      }
    } catch (err: any) {
      message = err?.message || 'Payment verification received.';
    }

    res.setHeader('Content-Type', 'text/html');
    res.send(`<!DOCTYPE html>
<html>
<head><meta name="viewport" content="width=device-width,initial-scale=1"><title>Payment Successful - MediHealth</title>
<style>body{font-family:-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;background:#F0FDFA;color:#0F172A;}
.card{background:#fff;border-radius:18px;padding:28px;max-width:360px;text-align:center;box-shadow:0 10px 30px rgba(15,138,122,.12);border:1px solid #CCFBF1;}
.badge{width:56px;height:56px;border-radius:28px;background:#10B981;color:#fff;font-size:28px;display:inline-flex;align-items:center;justify-content:center;margin-bottom:14px;}
h1{font-size:20px;margin:0 0 8px;}p{color:#475569;font-size:14px;line-height:1.5;margin:0 0 12px;}.inv{font-weight:700;color:#0F8A7A;font-size:13px;}</style></head>
<body><div class="card"><div class="badge">&#10003;</div><h1>Payment Successful</h1><p>${message}</p>${invoice ? `<p class="inv">${invoice}</p>` : ''}<p>You can close this window and return to the MediHealth app.</p></div></body>
</html>`);
  }

  @Public()
  @Get('stripe/callback/cancel')
  @ApiOperation({ summary: 'Stripe Checkout cancel redirect handler' })
  stripeCancelCallback(@Res() res: Response) {
    res.setHeader('Content-Type', 'text/html');
    res.send(`<!DOCTYPE html>
<html>
<head><meta name="viewport" content="width=device-width,initial-scale=1"><title>Payment Cancelled - MediHealth</title>
<style>body{font-family:-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;background:#FEF2F2;color:#0F172A;}
.card{background:#fff;border-radius:18px;padding:28px;max-width:360px;text-align:center;box-shadow:0 10px 30px rgba(0,0,0,.08);border:1px solid #FECACA;}
.badge{width:56px;height:56px;border-radius:28px;background:#EF4444;color:#fff;font-size:26px;display:inline-flex;align-items:center;justify-content:center;margin-bottom:14px;}
h1{font-size:20px;margin:0 0 8px;}p{color:#475569;font-size:14px;line-height:1.5;margin:0;}</style></head>
<body><div class="card"><div class="badge">&#10005;</div><h1>Payment Cancelled</h1><p>No charge was made. Return to the MediHealth app to retry Stripe or choose Cash on Delivery.</p></div></body>
</html>`);
  }

  // ==================== UPI PAYMENTS ====================
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('access-token')
  @Post('upi/initiate')
  @ApiOperation({ summary: 'Initiate UPI payment intent & QR generation' })
  initiateUpi(@Body() body: UpiInitiateDto) {
    return this.paymentsService.initiateUpi(body);
  }

  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('access-token')
  @Post('upi/verify')
  @ApiOperation({ summary: 'Verify UPI payment transaction' })
  verifyUpi(@Body() body: { transactionId: string; orderId?: string }) {
    return this.paymentsService.verifyUpi(body.transactionId, body.orderId);
  }

  // ==================== CARD PAYMENTS ====================
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('access-token')
  @Post('card/charge')
  @ApiOperation({ summary: 'Process credit/debit card charge with 3DS/mock OTP flow' })
  chargeCard(@Body() body: CardChargeDto) {
    return this.paymentsService.chargeCard(body);
  }

  // ==================== COD ====================
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('access-token')
  @Post('cod/confirm')
  @ApiOperation({ summary: 'Confirm Cash on Delivery' })
  confirmCod(@Body() body: { orderId: string }) {
    return this.paymentsService.confirmCod(body.orderId);
  }

  // ==================== ORDER PAYMENT FLOW ====================
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('access-token')
  @Post('initiate/:orderId')
  @ApiOperation({ summary: 'Initiate payment for an order' })
  @ApiParam({ name: 'orderId', example: 'f47ac10b-58cc-4372-a567-0e02b2c3d479' })
  initiate(@Param('orderId') orderId: string, @Body() body: InitiatePaymentDto) {
    return this.paymentsService.initiatePayment(orderId, body.gatewayName, body.paymentMethod);
  }

  @Public()
  @Post('confirm/:orderId')
  @ApiOperation({ summary: 'Confirm payment, create split & invoice' })
  @ApiParam({ name: 'orderId', example: 'f47ac10b-58cc-4372-a567-0e02b2c3d479' })
  confirm(@Param('orderId') orderId: string, @Body() body: ConfirmPaymentDto) {
    return this.paymentsService.confirmPayment(orderId, body.gatewayPaymentId, body.gatewayResponse);
  }

  // ==================== WALLET & REFUNDS ====================
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('access-token')
  @Post('refund-wallet')
  @ApiOperation({ summary: 'Refund amount to customer wallet' })
  refundToWallet(@CurrentUser() user: { id: string }, @Body() body: RefundToWalletDto) {
    return this.paymentsService.refundToWallet(user.id, body.paymentId, body.amount, body.reason);
  }

  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('access-token')
  @Get('wallet')
  @ApiOperation({ summary: 'Get wallet balance and recent transactions' })
  getWallet(@CurrentUser() user: { id: string }) {
    return this.paymentsService.getWallet(user.id);
  }

  // ==================== WEBHOOKS ====================
  @Public()
  @Post('webhook/:provider')
  @ApiOperation({ summary: 'Payment Gateway Webhook Listener (Razorpay, Cashfree, PhonePe, Stripe)' })
  handleWebhook(@Param('provider') provider: string, @Body() payload: any) {
    return this.paymentsService.handleWebhook(provider, payload);
  }
}
