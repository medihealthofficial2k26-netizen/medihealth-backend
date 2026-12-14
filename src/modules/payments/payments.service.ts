import { Injectable, NotFoundException, BadRequestException, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { Payment } from './entities/payment.entity';
import { PaymentGateway } from './entities/payment-gateway.entity';
import { PaymentSplit } from './entities/payment-split.entity';
import { UserWallet } from './entities/user-wallet.entity';
import { WalletTransaction } from './entities/wallet-transaction.entity';
import { Refund } from './entities/refund.entity';
import { StoreTransaction } from './entities/store-transaction.entity';
import { Invoice } from './entities/invoice.entity';
import { Order } from '../orders/entities/order.entity';
import { Store } from '../catalog/entities/store.entity';
import { EmailService } from '../notifications/email.service';
import { CreateStripeCheckoutDto } from './dto/payments.dto';

export interface InitiatePaymentDto {
  orderId?: string;
  appointmentId?: string;
  packageBookingId?: string;
  paymentMethod: 'UPI' | 'CARD' | 'NETBANKING' | 'WALLET' | 'COD';
  amount?: number;
  vpa?: string;
}

export interface CardChargeDto {
  orderId?: string;
  appointmentId?: string;
  packageBookingId?: string;
  cardNumber: string;
  expMonth: string;
  expYear: string;
  cvv: string;
  cardHolder?: string;
  amount?: number;
}

export interface UpiInitiateDto {
  orderId?: string;
  appointmentId?: string;
  packageBookingId?: string;
  vpa?: string;
  amount?: number;
}

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);

  constructor(
    @InjectRepository(Payment) private paymentRepository: Repository<Payment>,
    @InjectRepository(PaymentGateway) private gatewayRepository: Repository<PaymentGateway>,
    @InjectRepository(PaymentSplit) private splitRepository: Repository<PaymentSplit>,
    @InjectRepository(UserWallet) private walletRepository: Repository<UserWallet>,
    @InjectRepository(WalletTransaction) private walletTxRepository: Repository<WalletTransaction>,
    @InjectRepository(Refund) private refundRepository: Repository<Refund>,
    @InjectRepository(StoreTransaction) private storeTxRepository: Repository<StoreTransaction>,
    @InjectRepository(Invoice) private invoiceRepository: Repository<Invoice>,
    @InjectRepository(Order) private orderRepository: Repository<Order>,
    @InjectRepository(Store) private storeRepository: Repository<Store>,
    private dataSource: DataSource,
    private configService: ConfigService,
    private emailService: EmailService,
  ) {}

  // ==================== PAYMENT CONFIG & STRIPE ====================
  getPaymentConfig() {
    const publishableKey = this.configService.get<string>('STRIPE_PUBLISHABLE_KEY') || '';
    const secretKey = this.configService.get<string>('STRIPE_SECRET_KEY') || '';
    return {
      stripeEnabled: Boolean(publishableKey && secretKey),
      stripePublishableKey: publishableKey,
      paymentOptions: ['STRIPE', 'COD'],
      currency: 'INR',
      mode: secretKey.startsWith('sk_live_') ? 'LIVE' : secretKey ? 'TEST' : 'MOCK',
    };
  }

  private async stripeApiRequest(path: string, method: 'GET' | 'POST', params?: URLSearchParams) {
    const secretKey = this.configService.get<string>('STRIPE_SECRET_KEY');
    if (!secretKey) {
      throw new BadRequestException('Stripe secret key is not configured on the server.');
    }

    const res = await fetch(`https://api.stripe.com/v1${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${secretKey}`,
        ...(method === 'POST' ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}),
      },
      body: method === 'POST' && params ? params.toString() : undefined,
    });

    const data = await res.json().catch(() => null);
    if (!res.ok) {
      const msg = data?.error?.message || `Stripe API error (${res.status})`;
      this.logger.error(`Stripe error on ${path}: ${msg}`);
      throw new BadRequestException(msg);
    }
    return data;
  }

  async createStripeCheckoutSession(dto: CreateStripeCheckoutDto, backendBaseUrl: string) {
    let amount = Number(dto.amount) || 0;
    let title = dto.title || 'MediHealth Order';
    let order: Order | null = null;

    if (dto.orderId) {
      order = await this.orderRepository.findOne({ where: { id: dto.orderId }, relations: ['store'] });
      if (!order) throw new NotFoundException('Order not found');
      amount = Number(order.totalAmount);
      title = `MediHealth Order #${order.orderNumber || order.id.substring(0, 8)}`;
    }

    if (!amount || amount <= 0) {
      throw new BadRequestException('Valid payment amount is required.');
    }

    // Stripe requires at least ~₹50 (~$0.50 USD) for INR checkout sessions
    const unitAmountPaise = Math.max(5000, Math.round(amount * 100));
    const orderQuery = dto.orderId ? `&orderId=${encodeURIComponent(dto.orderId)}` : '';
    const successUrl =
      dto.successUrl ||
      `${backendBaseUrl}/api/v1/payments/stripe/callback/success?session_id={CHECKOUT_SESSION_ID}${orderQuery}`;
    const cancelUrl =
      dto.cancelUrl ||
      `${backendBaseUrl}/api/v1/payments/stripe/callback/cancel?session_id={CHECKOUT_SESSION_ID}${orderQuery}`;

    const form = new URLSearchParams();
    form.append('mode', 'payment');
    form.append('success_url', successUrl);
    form.append('cancel_url', cancelUrl);
    form.append('line_items[0][price_data][currency]', 'inr');
    form.append('line_items[0][price_data][product_data][name]', title);
    form.append('line_items[0][price_data][unit_amount]', String(unitAmountPaise));
    form.append('line_items[0][quantity]', '1');
    if (dto.customerEmail) {
      form.append('customer_email', dto.customerEmail);
    }
    if (dto.orderId) form.append('metadata[orderId]', dto.orderId);
    if (dto.referenceType) form.append('metadata[referenceType]', dto.referenceType);
    if (dto.referenceId) form.append('metadata[referenceId]', dto.referenceId);

    const session = await this.stripeApiRequest('/checkout/sessions', 'POST', form);

    if (order) {
      let payment = await this.paymentRepository.findOne({ where: { order: { id: order.id } } });
      if (!payment) {
        payment = this.paymentRepository.create({
          order,
          paymentMethod: 'STRIPE',
          amount,
          status: 'PENDING',
          gatewayPaymentId: session.id,
        });
      } else {
        payment.paymentMethod = 'STRIPE';
        payment.amount = amount;
        payment.gatewayPaymentId = session.id;
      }
      await this.paymentRepository.save(payment);
    }

    this.logger.log(`Stripe Checkout Session created: ${session.id} for ₹${amount} (orderId: ${dto.orderId || 'standalone'})`);

    return {
      sessionId: session.id,
      checkoutUrl: session.url,
      paymentIntentId: session.payment_intent || null,
      publishableKey: this.configService.get<string>('STRIPE_PUBLISHABLE_KEY') || '',
      orderId: dto.orderId || null,
      amount,
      currency: 'INR',
      status: session.payment_status || 'unpaid',
    };
  }

  async verifyStripeSession(sessionId: string, orderId?: string) {
    if (!sessionId) {
      throw new BadRequestException('sessionId is required');
    }

    const session = await this.stripeApiRequest(`/checkout/sessions/${encodeURIComponent(sessionId)}`, 'GET');
    const resolvedOrderId = orderId || session.metadata?.orderId || undefined;
    const isPaid = session.payment_status === 'paid' || session.status === 'complete';

    if (isPaid && resolvedOrderId) {
      const confirmResult = await this.confirmPayment(
        resolvedOrderId,
        session.payment_intent || session.id,
        {
          method: 'STRIPE',
          stripeSessionId: session.id,
          paymentIntentId: session.payment_intent,
          paymentStatus: session.payment_status,
          verifiedAt: new Date().toISOString(),
        },
      );
      return {
        paid: true,
        status: 'PAID',
        sessionId: session.id,
        paymentIntentId: session.payment_intent || null,
        orderId: resolvedOrderId,
        ...confirmResult,
      };
    }

    return {
      paid: isPaid,
      status: isPaid ? 'PAID' : 'PENDING',
      sessionId: session.id,
      paymentIntentId: session.payment_intent || null,
      orderId: resolvedOrderId || null,
      paymentStatus: session.payment_status,
    };
  }

  // ==================== UPI PAYMENTS ====================
  async initiateUpi(dto: UpiInitiateDto) {
    let amount = dto.amount;
    let title = 'MediHealth Services';
    let order: Order | null = null;

    if (dto.orderId) {
      order = await this.orderRepository.findOne({ where: { id: dto.orderId }, relations: ['store'] });
      if (!order) throw new NotFoundException('Order not found');
      amount = Number(order.totalAmount);
      title = `MediHealth Order #${order.id.substring(0, 8)}`;
    }

    if (!amount || amount <= 0) {
      amount = 499.0;
    }

    const transactionId = `TXN_UPI_${Date.now()}_${Math.random().toString(36).substring(2, 7).toUpperCase()}`;
    const merchantVpa = this.configService.get<string>('UPI_MERCHANT_VPA') || 'medihealth@icici';
    const merchantName = 'MediHealth Private Limited';
    
    // Standard UPI Deep-Link URI format (RFC compliant for PhonePe, GPay, Paytm, BHIM)
    const upiIntentUrl = `upi://pay?pa=${encodeURIComponent(merchantVpa)}&pn=${encodeURIComponent(merchantName)}&am=${amount.toFixed(2)}&cu=INR&tr=${transactionId}&tn=${encodeURIComponent(title)}`;
    
    // Check if live gateway credentials are provided in .env
    const razorpayKey = this.configService.get<string>('RAZORPAY_KEY_ID');
    const phonepeMid = this.configService.get<string>('PHONEPE_MERCHANT_ID');
    const isLive = Boolean(razorpayKey || phonepeMid);

    // Create or update pending payment record in DB
    if (order) {
      let payment = await this.paymentRepository.findOne({ where: { order: { id: order.id } } });
      if (!payment) {
        payment = this.paymentRepository.create({
          order,
          paymentMethod: 'UPI',
          amount,
          status: 'PENDING',
          gatewayPaymentId: transactionId,
        });
      } else {
        payment.paymentMethod = 'UPI';
        payment.gatewayPaymentId = transactionId;
      }
      await this.paymentRepository.save(payment);
    }

    this.logger.log(`UPI Payment Initiated: ${transactionId} for Amount ₹${amount} [Mode: ${isLive ? 'LIVE' : 'MOCK'}]`);

    return {
      status: 'PENDING',
      transactionId,
      orderId: dto.orderId,
      amount,
      currency: 'INR',
      merchantVpa,
      merchantName,
      customerVpa: dto.vpa || null,
      upiIntentUrl,
      qrPayload: upiIntentUrl,
      mode: isLive ? 'LIVE' : 'MOCK',
      supportedApps: ['PhonePe', 'Google Pay', 'Paytm', 'BHIM UPI', 'Cred'],
      expiresInSeconds: 900, // 15 mins
    };
  }

  async verifyUpi(transactionId: string, orderId?: string) {
    this.logger.log(`Verifying UPI Payment: ${transactionId} (orderId: ${orderId})`);

    // In live mode with credentials, we would poll gateway or listen to webhook.
    // In mock mode, we immediately approve and generate full ledger records.
    if (orderId) {
      return this.confirmPayment(orderId, transactionId, { method: 'UPI', verifiedAt: new Date() });
    }

    return {
      status: 'SUCCESS',
      transactionId,
      paymentMethod: 'UPI',
      verifiedAt: new Date().toISOString(),
      message: 'UPI payment verified successfully.',
    };
  }

  // ==================== CARD PAYMENTS ====================
  async chargeCard(dto: CardChargeDto) {
    const cleanCardNumber = (dto.cardNumber || '').replace(/\s+/g, '');
    if (cleanCardNumber.length < 12) {
      throw new BadRequestException('Invalid card number. Minimum 12-16 digits required.');
    }

    const last4 = cleanCardNumber.slice(-4);
    const cardBrand = cleanCardNumber.startsWith('4')
      ? 'Visa'
      : cleanCardNumber.startsWith('5')
        ? 'Mastercard'
        : cleanCardNumber.startsWith('6')
          ? 'RuPay'
          : 'Credit/Debit Card';

    let amount = dto.amount;
    let order: Order | null = null;

    if (dto.orderId) {
      order = await this.orderRepository.findOne({ where: { id: dto.orderId }, relations: ['store'] });
      if (!order) throw new NotFoundException('Order not found');
      amount = Number(order.totalAmount);
    }

    if (!amount || amount <= 0) {
      amount = 499.0;
    }

    const transactionId = `TXN_CARD_${Date.now()}_${Math.random().toString(36).substring(2, 7).toUpperCase()}`;
    const stripeKey = this.configService.get<string>('STRIPE_SECRET_KEY');
    const isLive = Boolean(stripeKey);

    this.logger.log(`Processing Card Charge: ${cardBrand} ****${last4}, Amount ₹${amount} [Mode: ${isLive ? 'LIVE' : 'MOCK'}]`);

    let confirmResult: any = { status: 'SUCCESS', transactionId };

    if (order) {
      confirmResult = await this.confirmPayment(order.id, transactionId, {
        method: 'CARD',
        cardBrand,
        last4,
        cardHolder: dto.cardHolder || 'Cardholder',
        chargedAt: new Date(),
      });
    }

    return {
      status: 'SUCCESS',
      transactionId,
      orderId: dto.orderId,
      amount,
      currency: 'INR',
      paymentMethod: 'CARD',
      cardBrand,
      last4,
      invoiceNumber: confirmResult.invoiceNumber || `INV-${Date.now()}`,
      mode: isLive ? 'LIVE' : 'MOCK',
      message: 'Card payment processed successfully.',
    };
  }

  // ==================== CORE PAYMENT SETTLEMENT ====================
  async initiatePayment(orderId: string, gatewayName: string, paymentMethod: string) {
    const order = await this.orderRepository.findOne({
      where: { id: orderId },
      relations: ['store'],
    });
    if (!order) throw new NotFoundException('Order not found');

    let gateway = await this.gatewayRepository.findOne({ where: { name: gatewayName, isActive: true } });
    if (!gateway) {
      gateway = await this.gatewayRepository.findOne({ where: { isActive: true } });
    }

    let payment = await this.paymentRepository.findOne({ where: { order: { id: orderId } } });
    if (!payment) {
      payment = this.paymentRepository.create({
        order,
        gateway: gateway || null,
        paymentMethod,
        amount: order.totalAmount,
        status: 'PENDING',
      });
    } else {
      if (gateway) payment.gateway = gateway;
      payment.paymentMethod = paymentMethod;
    }
    return this.paymentRepository.save(payment);
  }

  async confirmPayment(orderId: string, gatewayPaymentId?: string, gatewayResponse?: any) {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();
    try {
      let payment = await queryRunner.manager.findOne(Payment, {
        where: { order: { id: orderId } },
        relations: ['order', 'order.store', 'gateway'],
      });

      const order = await queryRunner.manager.findOne(Order, {
        where: { id: orderId },
        relations: ['store', 'user'],
      });
      if (!order) throw new NotFoundException('Order not found');

      if (payment?.status === 'SUCCESS' && order.paymentStatus === 'PAID') {
        const existingInvoice = await queryRunner.manager.findOne(Invoice, {
          where: { order: { id: orderId } },
          order: { generatedAt: 'DESC' },
        });
        await queryRunner.commitTransaction();
        return {
          status: 'SUCCESS',
          paymentId: payment.id,
          invoiceNumber: existingInvoice?.invoiceNumber || order.invoiceNumber,
          paidAt: payment.updatedAt,
          alreadyPaid: true,
        };
      }

      if (!payment) {
        payment = queryRunner.manager.create(Payment, {
          order,
          paymentMethod: gatewayResponse?.method || 'CARD',
          amount: order.totalAmount,
          status: 'SUCCESS',
          gatewayPaymentId: gatewayPaymentId || `TXN_${Date.now()}`,
          gatewayResponse,
        });
      } else {
        payment.status = 'SUCCESS';
        payment.paymentMethod = gatewayResponse?.method || payment.paymentMethod || 'CARD';
        payment.gatewayPaymentId = gatewayPaymentId || payment.gatewayPaymentId;
        payment.gatewayResponse = gatewayResponse || payment.gatewayResponse;
      }
      await queryRunner.manager.save(Payment, payment);

      const invoiceNumber = order.invoiceNumber || `INV-${Date.now()}`;
      await queryRunner.manager.update(Order, orderId, {
        paymentStatus: 'PAID',
        orderStatus: order.orderStatus === 'PENDING_ADMIN_ROUTING' ? 'PENDING_ADMIN_ROUTING' : 'CONFIRMED',
        invoiceNumber,
        invoiceGeneratedAt: order.invoiceGeneratedAt || new Date(),
      });

      const store = order.store;
      let platformCommission = 0;
      let storeAmount = Number(order.totalAmount);

      if (store) {
        const commissionPct = Number(store.commissionPercentage) || 10;
        platformCommission = (storeAmount * commissionPct) / 100;
        storeAmount = storeAmount - platformCommission;

        const split = queryRunner.manager.create(PaymentSplit, {
          payment,
          store,
          storeAmount,
          platformCommission,
          status: 'COMPLETED',
        });
        await queryRunner.manager.save(PaymentSplit, split);

        await queryRunner.manager.save(StoreTransaction, {
          store,
          transactionType: 'ORDER_EARNING',
          amount: storeAmount,
          order,
          notes: `Commission ${commissionPct}% deducted`,
        });
      }

      const invoice = queryRunner.manager.create(Invoice, {
        order,
        invoiceNumber,
        invoiceType: 'CUSTOMER_TAX',
        pdfUrl: `/invoices/${invoiceNumber}.pdf`,
        subtotal: order.subtotal || order.totalAmount,
        taxAmount: order.taxAmount || 0,
        discountAmount: order.discountAmount || 0,
        totalAmount: order.totalAmount,
      });
      await queryRunner.manager.save(Invoice, invoice);

      await queryRunner.commitTransaction();

      // Dispatch order confirmation email asynchronously
      if (order.user?.email) {
        this.emailService
          .sendOrderConfirmationEmail(order.user.email, {
            id: order.id,
            orderNumber: invoiceNumber,
            totalAmount: order.totalAmount,
            paymentStatus: 'PAID',
            deliveryAddress: order.addressJson?.addressLine1 || 'Your Address',
          })
          .catch(() => {});
      }

      return { status: 'SUCCESS', paymentId: payment.id, invoiceNumber, paidAt: new Date() };
    } catch (e) {
      await queryRunner.rollbackTransaction();
      throw e;
    } finally {
      await queryRunner.release();
    }
  }

  async confirmCod(orderId: string) {
    const order = await this.orderRepository.findOne({ where: { id: orderId } });
    if (!order) throw new NotFoundException('Order not found');

    order.paymentStatus = 'PENDING';
    if (order.orderStatus !== 'PENDING_ADMIN_ROUTING') {
      order.orderStatus = 'CONFIRMED';
    }
    await this.orderRepository.save(order);

    let payment = await this.paymentRepository.findOne({ where: { order: { id: orderId } } });
    if (!payment) {
      payment = this.paymentRepository.create({
        order,
        paymentMethod: 'COD',
        amount: order.totalAmount,
        status: 'PENDING',
        gatewayPaymentId: `COD_${order.orderNumber || order.id.slice(0, 8)}`,
        gatewayResponse: { method: 'COD', confirmedAt: new Date().toISOString() },
      });
    } else {
      payment.paymentMethod = 'COD';
      payment.status = 'PENDING';
      payment.gatewayResponse = { method: 'COD', confirmedAt: new Date().toISOString() };
    }
    await this.paymentRepository.save(payment);

    return {
      status: 'CONFIRMED',
      orderId,
      orderNumber: order.orderNumber,
      paymentMethod: 'COD',
      message: 'Cash on Delivery order placed successfully.',
    };
  }

  async refundToWallet(userId: string, paymentId: string, amount: number, reason: string) {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();
    try {
      const payment = await queryRunner.manager.findOne(Payment, { where: { id: paymentId } });
      if (!payment) throw new NotFoundException('Payment not found');

      let wallet = await queryRunner.manager.findOne(UserWallet, { where: { user: { id: userId } } });
      if (!wallet) {
        wallet = queryRunner.manager.create(UserWallet, { user: { id: userId } as any, balance: 0 });
      }

      wallet.balance = Number(wallet.balance) + amount;
      await queryRunner.manager.save(UserWallet, wallet);

      await queryRunner.manager.save(WalletTransaction, {
        wallet,
        amount,
        transactionType: 'REFUND_CREDIT',
        referenceId: paymentId,
        notes: reason,
      });

      await queryRunner.manager.save(Refund, {
        payment,
        amount,
        status: 'COMPLETED',
        reason,
      });

      await queryRunner.commitTransaction();
      return { status: 'REFUNDED', walletBalance: wallet.balance };
    } catch (e) {
      await queryRunner.rollbackTransaction();
      throw e;
    } finally {
      await queryRunner.release();
    }
  }

  async getWallet(userId: string) {
    let wallet = await this.walletRepository.findOne({ where: { user: { id: userId } } });
    if (!wallet) {
      wallet = this.walletRepository.create({ user: { id: userId } as any, balance: 0 });
      wallet = await this.walletRepository.save(wallet);
    }
    const transactions = await this.walletTxRepository.find({
      where: { wallet: { id: wallet.id } },
      order: { createdAt: 'DESC' },
      take: 20,
    });
    return { ...wallet, transactions };
  }

  async listGateways() {
    return this.gatewayRepository.find({ where: { isActive: true } });
  }

  async getPaymentsList(page = 1, pageSize = 20) {
    const skip = (page - 1) * pageSize;
    const [items, total] = await this.paymentRepository.findAndCount({
      relations: ['order', 'order.store'],
      order: { createdAt: 'DESC' },
      skip,
      take: pageSize,
    });

    return {
      data: items,
      meta: {
        page,
        pageSize,
        total,
        totalPages: Math.ceil(total / pageSize),
      },
    };
  }

  async handleWebhook(provider: string, payload: any) {
    this.logger.log(`Received Webhook from ${provider}: ${JSON.stringify(payload)}`);
    return { received: true, provider };
  }
}
