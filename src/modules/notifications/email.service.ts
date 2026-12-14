import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';
import { EmailLog } from './entities/email-log.entity';

export interface SendEmailOptions {
  to: string;
  subject: string;
  html?: string;
  text?: string;
}

@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);
  private transporter: nodemailer.Transporter | null = null;
  private isConfigured = false;

  constructor(
    @InjectRepository(EmailLog)
    private emailLogRepository: Repository<EmailLog>,
    private configService: ConfigService,
  ) {
    this.initTransporter();
  }

  private initTransporter() {
    const host = this.configService.get<string>('SMTP_HOST');
    const port = this.configService.get<number>('SMTP_PORT') || 587;
    const user = this.configService.get<string>('SMTP_USER');
    const pass = this.configService.get<string>('SMTP_PASS');
    const secure = this.configService.get<string>('SMTP_SECURE') === 'true';

    if (host && user && pass) {
      this.transporter = nodemailer.createTransport({
        host,
        port,
        secure,
        auth: { user, pass },
      });
      this.isConfigured = true;
      this.logger.log(`SMTP configured with host: ${host}:${port}. Real email delivery active.`);
    } else {
      this.logger.warn(
        `SMTP credentials not set in .env (SMTP_HOST, SMTP_USER, SMTP_PASS). Using Mock Email Engine with database logging.`,
      );
      this.isConfigured = false;
    }
  }

  async sendEmail(options: SendEmailOptions) {
    const from =
      this.configService.get<string>('SMTP_FROM') ||
      'MediHealth Support <noreply@medihealth.co.in>';

    let provider: 'SMTP' | 'MOCK' = 'MOCK';
    let status: 'SENT' | 'FAILED' | 'MOCK_SENT' = 'MOCK_SENT';
    let errorMessage: string | null = null;
    let messageId = `mock-mail-${Date.now()}-${Math.random().toString(36).substring(2, 8)}`;

    if (this.isConfigured && this.transporter) {
      try {
        const info = await this.transporter.sendMail({
          from,
          to: options.to,
          subject: options.subject,
          text: options.text || options.subject,
          html: options.html,
        });
        messageId = info.messageId;
        provider = 'SMTP';
        status = 'SENT';
        this.logger.log(`Email dispatched successfully via SMTP to ${options.to} (ID: ${messageId})`);
      } catch (err: any) {
        this.logger.error(`SMTP dispatch failed for ${options.to}: ${err.message}. Falling back to mock log.`);
        errorMessage = err.message;
        status = 'FAILED';
      }
    } else {
      // Mock delivery logger
      this.logger.log(
        `\n================= 📨 [MOCK EMAIL DISPATCHED] =================\n` +
          `  To:       ${options.to}\n` +
          `  Subject:  ${options.subject}\n` +
          `  Provider: MOCK_MODE (Set SMTP_* credentials in backend/.env for real SMTP)\n` +
          `  Time:     ${new Date().toISOString()}\n` +
          `==============================================================\n`,
      );
    }

    try {
      const emailLog = this.emailLogRepository.create({
        recipient: options.to,
        subject: options.subject,
        bodyHtml: options.html || options.text,
        bodyText: options.text,
        status,
        provider,
        errorMessage,
      });
      await this.emailLogRepository.save(emailLog);
    } catch (dbErr: any) {
      this.logger.error(`Failed to save email log to database: ${dbErr.message}`);
    }

    return {
      success: status !== 'FAILED',
      messageId,
      mode: provider,
      recipient: options.to,
      subject: options.subject,
    };
  }

  // Pre-configured templates
  async sendWelcomeEmail(email: string, name: string) {
    const html = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px; background-color: #ffffff;">
        <div style="text-align: center; margin-bottom: 20px;">
          <h1 style="color: #0d9488; margin: 0; font-size: 26px;">MediHealth</h1>
          <p style="color: #64748b; font-size: 14px; margin-top: 4px;">Smart Healthcare & Medicine Delivery</p>
        </div>
        <hr style="border: 0; border-top: 1px solid #f1f5f9; margin-bottom: 20px;" />
        <h2 style="color: #1e293b; font-size: 18px;">Welcome to MediHealth, ${name}!</h2>
        <p style="color: #475569; font-size: 14px; line-height: 1.6;">
          Your account is now active. You can now access 100% genuine medicine delivery within 90 minutes, book specialist doctor appointments across 16+ departments, and schedule doorstep health checkup packages.
        </p>
        <div style="background-color: #f0fdfa; padding: 16px; border-radius: 8px; border: 1px solid #ccfbf1; margin: 20px 0;">
          <p style="margin: 0; color: #0f766e; font-size: 14px; font-weight: bold;">🎉 Flat 15% OFF on your first medicine order!</p>
          <p style="margin: 4px 0 0 0; color: #115e59; font-size: 13px;">Use coupon code: <strong>FIRSTMED15</strong></p>
        </div>
        <p style="color: #94a3b8; font-size: 12px; margin-top: 24px;">Need help? Reply to this email or call our 24/7 hotline: +91 6295 509 536</p>
      </div>
    `;
    return this.sendEmail({ to: email, subject: 'Welcome to MediHealth! Your Health Companion', html });
  }

  async sendOtpEmail(email: string, otp: string, purpose = 'Verification') {
    const html = `
      <div style="font-family: Arial, sans-serif; max-width: 500px; margin: auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px; background-color: #ffffff;">
        <h2 style="color: #0d9488; margin: 0;">MediHealth Security OTP</h2>
        <p style="color: #475569; font-size: 14px; margin-top: 12px;">Your One-Time Password for ${purpose} is:</p>
        <div style="background-color: #f8fafc; padding: 16px; border-radius: 8px; text-align: center; margin: 16px 0; border: 1px dashed #cbd5e1;">
          <span style="font-size: 28px; font-weight: bold; letter-spacing: 6px; color: #0f172a;">${otp}</span>
        </div>
        <p style="color: #64748b; font-size: 12px;">This OTP is valid for 10 minutes. Please do not share this OTP with anyone.</p>
      </div>
    `;
    return this.sendEmail({ to: email, subject: `Your MediHealth OTP: ${otp}`, html });
  }

  async sendOutForDeliveryOtpEmail(
    email: string,
    data: {
      orderNumber: string;
      otp: string;
      patientName?: string;
      riderName?: string;
      riderPhone?: string;
      totalAmount?: number;
      paymentStatus?: string;
    },
  ) {
    const recipientName = data.patientName || 'Customer';
    const paymentNote =
      (data.paymentStatus || '').toUpperCase() === 'PAID'
        ? 'Paid Online'
        : `Cash on Delivery (₹${Number(data.totalAmount || 0).toFixed(2)})`;

    const html = `
      <div style="font-family: Arial, sans-serif; max-width: 560px; margin: auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px; background-color: #ffffff;">
        <h2 style="color: #0d9488; margin: 0;">Your Order is Out for Delivery 🚚</h2>
        <p style="color: #475569; font-size: 14px; margin-top: 10px;">
          Hi ${recipientName}, your medicine order <strong>#${data.orderNumber}</strong> is now on the way to your doorstep.
        </p>
        <div style="background-color: #f0fdfa; padding: 18px; border-radius: 10px; text-align: center; margin: 18px 0; border: 1px dashed #0d9488;">
          <p style="margin: 0 0 6px 0; color: #0f766e; font-size: 12px; font-weight: bold; text-transform: uppercase;">
            Doorstep Delivery OTP (Share with Delivery Boy)
          </p>
          <span style="font-size: 32px; font-weight: bold; letter-spacing: 8px; color: #0f172a;">${data.otp}</span>
        </div>
        <div style="background-color: #f8fafc; padding: 14px; border-radius: 8px; margin: 16px 0; font-size: 13px; color: #334155;">
          ${data.riderName ? `<p style="margin: 0 0 6px 0;"><strong>Delivery Partner:</strong> ${data.riderName}${data.riderPhone ? ` (${data.riderPhone})` : ''}</p>` : ''}
          <p style="margin: 0 0 6px 0;"><strong>Order Number:</strong> #${data.orderNumber}</p>
          <p style="margin: 0;"><strong>Payment:</strong> ${paymentNote}</p>
        </div>
        <p style="color: #64748b; font-size: 12px;">
          Please share this 4-digit OTP only with the delivery partner when receiving your medicines. You can also view this OTP anytime in Order Details on the MediHealth app.
        </p>
      </div>
    `;

    return this.sendEmail({
      to: email,
      subject: `Out for Delivery: Order #${data.orderNumber} • Delivery OTP: ${data.otp}`,
      text: `Your MediHealth order #${data.orderNumber} is out for delivery. Share OTP ${data.otp} with your delivery partner at doorstep.`,
      html,
    });
  }

  async sendOrderConfirmationEmail(email: string, orderData: any) {
    const html = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px; background-color: #ffffff;">
        <h2 style="color: #0d9488; margin: 0;">Order Confirmed! 📦</h2>
        <p style="color: #475569; font-size: 14px; margin-top: 8px;">Order ID: <strong>#${orderData.orderNumber || orderData.id}</strong></p>
        <div style="background-color: #f8fafc; padding: 16px; border-radius: 8px; margin: 16px 0;">
          <p style="margin: 0 0 8px 0; color: #334155; font-size: 14px;"><strong>Total Amount:</strong> ₹${orderData.totalAmount}</p>
          <p style="margin: 0 0 8px 0; color: #334155; font-size: 14px;"><strong>Payment Status:</strong> ${orderData.paymentStatus}</p>
          <p style="margin: 0; color: #334155; font-size: 14px;"><strong>Delivery Address:</strong> ${orderData.deliveryAddress || 'Selected Address'}</p>
        </div>
        <p style="color: #0f766e; font-size: 14px; font-weight: bold;">Estimated Delivery: 45 - 90 Minutes</p>
        <p style="color: #94a3b8; font-size: 12px; margin-top: 20px;">Track your live delivery on the MediHealth Mobile App.</p>
      </div>
    `;
    return this.sendEmail({ to: email, subject: `MediHealth Order Confirmation #${orderData.orderNumber || orderData.id}`, html });
  }

  async sendAppointmentConfirmationEmail(email: string, appointment: any) {
    const html = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px; background-color: #ffffff;">
        <h2 style="color: #2563eb; margin: 0;">Doctor Appointment Confirmed 🩺</h2>
        <p style="color: #475569; font-size: 14px; margin-top: 8px;">Your appointment has been scheduled successfully.</p>
        <div style="background-color: #eff6ff; padding: 16px; border-radius: 8px; margin: 16px 0; border: 1px solid #dbeafe;">
          <p style="margin: 0 0 6px 0; color: #1e3a8a; font-size: 15px;"><strong>Doctor:</strong> ${appointment.doctorName || 'Specialist Doctor'}</p>
          <p style="margin: 0 0 6px 0; color: #1e3a8a; font-size: 14px;"><strong>Specialty:</strong> ${appointment.specialty || 'Department'}</p>
          <p style="margin: 0 0 6px 0; color: #1e3a8a; font-size: 14px;"><strong>Date & Time:</strong> ${appointment.date} at ${appointment.time}</p>
          <p style="margin: 0 0 6px 0; color: #1e3a8a; font-size: 14px;"><strong>Type:</strong> ${appointment.type === 'VIDEO' ? 'Online HD Video Consultation' : 'In-Person Chamber Visit'}</p>
          ${appointment.meetingLink ? `<p style="margin: 8px 0 0 0;"><a href="${appointment.meetingLink}" style="display: inline-block; background-color: #2563eb; color: #ffffff; padding: 8px 16px; border-radius: 6px; text-decoration: none; font-size: 13px; font-weight: bold;">Join Video Consultation</a></p>` : ''}
        </div>
        <p style="color: #64748b; font-size: 12px;">Patient: ${appointment.patientName} | Fee: ₹${appointment.fee}</p>
      </div>
    `;
    return this.sendEmail({ to: email, subject: `Doctor Appointment Confirmed: ${appointment.doctorName || 'Specialist Doctor'}`, html });
  }

  async sendPackageBookingEmail(email: string, booking: any) {
    const html = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px; background-color: #ffffff;">
        <h2 style="color: #059669; margin: 0;">Health Checkup Package Booked 🧪</h2>
        <p style="color: #475569; font-size: 14px; margin-top: 8px;">Doorstep Sample Collection Scheduled</p>
        <div style="background-color: #ecfdf5; padding: 16px; border-radius: 8px; margin: 16px 0; border: 1px solid #a7f3d0;">
          <p style="margin: 0 0 6px 0; color: #064e3b; font-size: 15px;"><strong>Package:</strong> ${booking.packageTitle}</p>
          <p style="margin: 0 0 6px 0; color: #064e3b; font-size: 14px;"><strong>Date & Slot:</strong> ${booking.date} (${booking.slot})</p>
          <p style="margin: 0 0 6px 0; color: #064e3b; font-size: 14px;"><strong>Collection Address:</strong> ${booking.address}</p>
          <p style="margin: 0; color: #064e3b; font-size: 14px;"><strong>Total Amount:</strong> ₹${booking.amount}</p>
        </div>
        <p style="color: #047857; font-size: 13px;">Our certified phlebotomist will arrive with sterilized collection equipment. Verified digital report will be uploaded within 24 hours.</p>
      </div>
    `;
    return this.sendEmail({ to: email, subject: `Health Checkup Booking Confirmed: ${booking.packageTitle}`, html });
  }

  async sendContactNotification(contact: any) {
    const html = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px; background-color: #ffffff;">
        <h2 style="color: #0f766e; margin: 0;">New Contact Form Message</h2>
        <div style="background-color: #f8fafc; padding: 16px; border-radius: 8px; margin: 16px 0;">
          <p style="margin: 0 0 6px 0; font-size: 14px;"><strong>Name:</strong> ${contact.name}</p>
          <p style="margin: 0 0 6px 0; font-size: 14px;"><strong>Email:</strong> ${contact.email}</p>
          <p style="margin: 0 0 6px 0; font-size: 14px;"><strong>Phone:</strong> ${contact.phone || 'N/A'}</p>
          <p style="margin: 0 0 6px 0; font-size: 14px;"><strong>Subject:</strong> ${contact.subject || 'Website Inquiry'}</p>
          <p style="margin: 8px 0 0 0; font-size: 14px;"><strong>Message:</strong><br/>${contact.message}</p>
        </div>
      </div>
    `;
    const adminEmail = this.configService.get<string>('ADMIN_NOTIFICATION_EMAIL') || 'support@medihealth.co.in';
    return this.sendEmail({ to: adminEmail, subject: `New Contact Inquiry from ${contact.name}: ${contact.subject || 'Inquiry'}`, html });
  }
}
