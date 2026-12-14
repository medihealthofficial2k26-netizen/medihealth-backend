import { Injectable, NotFoundException, BadRequestException, UnauthorizedException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as bcrypt from 'bcrypt';
import { Doctor } from './entities/doctor.entity';
import { DoctorAppointment } from './entities/doctor-appointment.entity';
import { HealthPackage } from './entities/health-package.entity';
import { HealthPackageBooking } from './entities/health-package-booking.entity';
import { EmergencyRequest } from './entities/emergency-request.entity';
import { ContactMessage } from './entities/contact-message.entity';
import { AmbulanceProvider } from './entities/ambulance-provider.entity';
import { PathologyLab } from './entities/pathology-lab.entity';
import { LabTestRate } from './entities/lab-test-rate.entity';
import { BloodTestRequest, LabQuoteItem } from './entities/blood-test-request.entity';
import { DiagnosticCenter } from './entities/diagnostic-center.entity';
import { DiagnosticTest } from './entities/diagnostic-test.entity';
import { DiagnosticBooking } from './entities/diagnostic-booking.entity';
import { ServiceProvider, CareProviderType } from './entities/service-provider.entity';
import { ServiceProviderBooking } from './entities/service-provider-booking.entity';
import { EmailService } from '../notifications/email.service';
import { NotificationsService } from '../notifications/notifications.service';

export interface DoctorFilterParams {
  specialty?: string;
  search?: string;
  city?: string;
  type?: 'ALL' | 'CHAMBER' | 'VIDEO';
  lat?: number;
  lng?: number;
  page?: number;
  limit?: number;
}

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Number((R * c).toFixed(2));
}

@Injectable()
export class HealthcareService {
  constructor(
    @InjectRepository(Doctor)
    private doctorRepository: Repository<Doctor>,
    @InjectRepository(DoctorAppointment)
    private appointmentRepository: Repository<DoctorAppointment>,
    @InjectRepository(HealthPackage)
    private packageRepository: Repository<HealthPackage>,
    @InjectRepository(HealthPackageBooking)
    private packageBookingRepository: Repository<HealthPackageBooking>,
    @InjectRepository(EmergencyRequest)
    private emergencyRepository: Repository<EmergencyRequest>,
    @InjectRepository(ContactMessage)
    private contactRepository: Repository<ContactMessage>,
    @InjectRepository(AmbulanceProvider)
    private ambulanceProviderRepo: Repository<AmbulanceProvider>,
    @InjectRepository(PathologyLab)
    private pathologyLabRepo: Repository<PathologyLab>,
    @InjectRepository(LabTestRate)
    private labRateRepo: Repository<LabTestRate>,
    @InjectRepository(BloodTestRequest)
    private bloodTestRequestRepo: Repository<BloodTestRequest>,
    @InjectRepository(DiagnosticCenter)
    private diagnosticCenterRepo: Repository<DiagnosticCenter>,
    @InjectRepository(DiagnosticTest)
    private diagnosticTestRepo: Repository<DiagnosticTest>,
    @InjectRepository(DiagnosticBooking)
    private diagnosticBookingRepo: Repository<DiagnosticBooking>,
    @InjectRepository(ServiceProvider)
    private serviceProviderRepo: Repository<ServiceProvider>,
    @InjectRepository(ServiceProviderBooking)
    private serviceProviderBookingRepo: Repository<ServiceProviderBooking>,
    private emailService: EmailService,
    private notificationsService: NotificationsService,
  ) {}

  // ==================== DOCTORS (REGISTER, LOGIN, VICINITY SEARCH, ₹100 BOOKING) ====================
  async getSpecialties() {
    const counts = await this.doctorRepository
      .createQueryBuilder('doctor')
      .select('doctor.specialty', 'specialty')
      .addSelect('COUNT(doctor.id)', 'count')
      .where('doctor.isActive = :isActive', { isActive: true })
      .andWhere('doctor.approvalStatus = :status', { status: 'APPROVED' })
      .groupBy('doctor.specialty')
      .getRawMany();

    const countMap: { [key: string]: number } = {};
    counts.forEach((c) => {
      countMap[c.specialty] = parseInt(c.count, 10);
    });

    return [
      { key: 'cardio', title: 'Cardiology', doctors: `${countMap['cardio'] || 35}+ Specialists`, icon: 'Heart' },
      { key: 'pediatrics', title: 'Pediatrics', doctors: `${countMap['pediatrics'] || 40}+ Specialists`, icon: 'Users' },
      { key: 'ortho', title: 'Orthopedics', doctors: `${countMap['ortho'] || 28}+ Specialists`, icon: 'HeartPulse' },
      { key: 'gyne', title: 'Gynecology', doctors: `${countMap['gyne'] || 32}+ Specialists`, icon: 'HeartHandshake' },
      { key: 'neuro', title: 'Neurology', doctors: `${countMap['neuro'] || 20}+ Specialists`, icon: 'Activity' },
      { key: 'derma', title: 'Dermatology', doctors: `${countMap['derma'] || 25}+ Specialists`, icon: 'Sparkles' },
      { key: 'diabete', title: 'Diabetology', doctors: `${countMap['diabete'] || 30}+ Specialists`, icon: 'FlaskConical' },
      { key: 'general', title: 'General Medicine', doctors: `${countMap['general'] || 50}+ Specialists`, icon: 'Stethoscope' },
      { key: 'pulmo', title: 'Pulmonology', doctors: `${countMap['pulmo'] || 22}+ Specialists`, icon: 'Wind' },
      { key: 'nephro', title: 'Nephrology', doctors: `${countMap['nephro'] || 18}+ Specialists`, icon: 'Droplets' },
      { key: 'uro', title: 'Urology', doctors: `${countMap['uro'] || 20}+ Specialists`, icon: 'ShieldPlus' },
      { key: 'ophthal', title: 'Ophthalmology', doctors: `${countMap['ophthal'] || 24}+ Specialists`, icon: 'Eye' },
      { key: 'dental', title: 'Dentistry', doctors: `${countMap['dental'] || 30}+ Specialists`, icon: 'Smile' },
      { key: 'onco', title: 'Oncology', doctors: `${countMap['onco'] || 16}+ Specialists`, icon: 'Dna' },
      { key: 'psycho', title: 'Psychiatry & Psychology', doctors: `${countMap['psycho'] || 22}+ Specialists`, icon: 'Brain' },
      { key: 'gastro', title: 'Gastroenterology', doctors: `${countMap['gastro'] || 26}+ Specialists`, icon: 'Flame' },
    ];
  }

  async registerDoctor(data: any) {
    if (!data.name || !data.qualification || !data.consultationFee) {
      throw new BadRequestException('Doctor name, academic degrees, and consultation fee are required.');
    }

    const passwordHash = data.password ? await bcrypt.hash(data.password, 10) : null;
    const practiceLocations = Array.isArray(data.practiceLocations)
      ? data.practiceLocations
      : data.city || data.chamberAddress
        ? [
            {
              name: data.hospitalAffiliation || 'Primary Chamber',
              city: data.city || 'Kolkata',
              district: data.district || data.city || 'Kolkata',
              address: data.chamberAddress || data.city || 'West Bengal',
              latitude: data.latitude ? Number(data.latitude) : 22.5726,
              longitude: data.longitude ? Number(data.longitude) : 88.3639,
            },
          ]
        : [];

    const affiliatedHospitals = Array.isArray(data.affiliatedHospitals)
      ? data.affiliatedHospitals
      : data.hospitalAffiliation
        ? String(data.hospitalAffiliation)
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
        : [];

    const doctor = this.doctorRepository.create({
      name: data.name,
      specialty: data.specialty || 'general',
      qualification: data.qualification,
      experienceYears: Number(data.experienceYears) || 5,
      consultationFee: Number(data.consultationFee),
      videoFee: Number(data.videoFee || data.consultationFee),
      chamberAddress: data.chamberAddress || practiceLocations[0]?.address || 'West Bengal',
      hospitalAffiliation: affiliatedHospitals[0] || data.hospitalAffiliation || '',
      affiliatedHospitals,
      practiceLocations,
      city: data.city || practiceLocations[0]?.city || 'Kolkata',
      district: data.district || data.city || 'Kolkata',
      state: 'West Bengal',
      latitude: data.latitude ? Number(data.latitude) : practiceLocations[0]?.latitude || 22.5726,
      longitude: data.longitude ? Number(data.longitude) : practiceLocations[0]?.longitude || 88.3639,
      phone: data.phone || null,
      email: data.email || null,
      passwordHash,
      certificateUrl: data.certificateUrl || null,
      avatarUrl: data.avatarUrl || null,
      about: data.about || `${data.qualification} practicing in West Bengal`,
      approvalStatus: 'PENDING',
      isVerified: false,
      isActive: false,
    });

    const saved = await this.doctorRepository.save(doctor);

    await this.notificationsService.createPlatformNotification({
      recipientType: 'ADMIN',
      category: 'DOCTOR_REGISTRATION',
      title: `New Doctor Profile Pending Approval: ${saved.name}`,
      message: `${saved.name} (${saved.qualification}) submitted degrees, certificate, and West Bengal practice details for Admin review.`,
      referenceId: saved.id,
      metadataJson: {
        specialty: saved.specialty,
        city: saved.city,
        consultationFee: saved.consultationFee,
      },
    }).catch(() => {});

    const { passwordHash: _, ...safeDoctor } = saved;
    return {
      success: true,
      doctor: safeDoctor,
      message: 'Profile submitted! Your account is under Admin review and will appear to patients once approved.',
    };
  }

  async loginDoctor(data: { phone?: string; email?: string; password?: string }) {
    if (!data.phone && !data.email) {
      throw new BadRequestException('Phone or email is required.');
    }
    const qb = this.doctorRepository.createQueryBuilder('d');
    if (data.phone) {
      qb.where('d.phone = :phone', { phone: data.phone });
    } else {
      qb.where('LOWER(d.email) = LOWER(:email)', { email: data.email });
    }
    const doctor = await qb.getOne();
    if (!doctor) {
      throw new UnauthorizedException('Doctor profile not found. Please register using the Doctor Form.');
    }

    if (doctor.passwordHash && data.password) {
      const valid = await bcrypt.compare(data.password, doctor.passwordHash);
      if (!valid) {
        throw new UnauthorizedException('Invalid credentials.');
      }
    }

    const appointments = await this.appointmentRepository.find({
      where: { doctor: { id: doctor.id } },
      order: { createdAt: 'DESC' },
      take: 20,
    });

    const { passwordHash: _, ...safeDoctor } = doctor;
    return {
      doctor: safeDoctor,
      appointments,
    };
  }

  async updateDoctorProfile(id: string, data: any) {
    const doctor = await this.doctorRepository.findOne({ where: { id } });
    if (!doctor) throw new NotFoundException('Doctor not found');

    const updatable = [
      'name',
      'specialty',
      'qualification',
      'consultationFee',
      'videoFee',
      'chamberAddress',
      'hospitalAffiliation',
      'affiliatedHospitals',
      'practiceLocations',
      'city',
      'district',
      'latitude',
      'longitude',
      'certificateUrl',
      'avatarUrl',
      'about',
      'availableDays',
      'availableSlots',
    ];
    for (const key of updatable) {
      if (data[key] !== undefined) {
        (doctor as any)[key] = data[key];
      }
    }
    const saved = await this.doctorRepository.save(doctor);
    const { passwordHash: _, ...safeDoctor } = saved;
    return safeDoctor;
  }

  async getDoctors(params: DoctorFilterParams) {
    const page = Math.max(1, Number(params.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(params.limit) || 20));
    const skip = (page - 1) * limit;

    const qb = this.doctorRepository
      .createQueryBuilder('doctor')
      .where('doctor.isActive = :isActive', { isActive: true })
      .andWhere('doctor.approvalStatus = :approvalStatus', { approvalStatus: 'APPROVED' });

    if (params.specialty && params.specialty !== 'all') {
      qb.andWhere('LOWER(doctor.specialty) = LOWER(:specialty)', { specialty: params.specialty });
    }

    if (params.city) {
      qb.andWhere(
        '(LOWER(doctor.city) LIKE LOWER(:city) OR LOWER(doctor.chamberAddress) LIKE LOWER(:city) OR LOWER(doctor.district) LIKE LOWER(:city))',
        { city: `%${params.city}%` },
      );
    }

    if (params.search) {
      qb.andWhere(
        '(LOWER(doctor.name) LIKE LOWER(:search) OR LOWER(doctor.qualification) LIKE LOWER(:search) OR LOWER(doctor.hospitalAffiliation) LIKE LOWER(:search) OR LOWER(doctor.specialty) LIKE LOWER(:search) OR LOWER(doctor.city) LIKE LOWER(:search) OR LOWER(doctor.chamberAddress) LIKE LOWER(:search))',
        { search: `%${params.search}%` },
      );
    }

    const allItems = await qb.orderBy('doctor.rating', 'DESC').getMany();

    const userLat = params.lat !== undefined ? Number(params.lat) : null;
    const userLng = params.lng !== undefined ? Number(params.lng) : null;

    const enriched = allItems.map((doc) => {
      const { passwordHash: _, ...safeDoc } = doc as any;
      let distanceKm: number | null = null;
      if (userLat !== null && userLng !== null && !isNaN(userLat) && !isNaN(userLng)) {
        const distances: number[] = [];
        if (doc.latitude && doc.longitude) {
          distances.push(haversineKm(userLat, userLng, Number(doc.latitude), Number(doc.longitude)));
        }
        if (Array.isArray(doc.practiceLocations)) {
          for (const loc of doc.practiceLocations) {
            if (loc?.latitude && loc?.longitude) {
              distances.push(haversineKm(userLat, userLng, Number(loc.latitude), Number(loc.longitude)));
            }
          }
        }
        if (distances.length > 0) {
          distanceKm = Math.min(...distances);
        }
      }
      return {
        ...safeDoc,
        distanceKm,
      };
    });

    if (userLat !== null && userLng !== null) {
      enriched.sort((a, b) => {
        if (a.distanceKm === null && b.distanceKm === null) return 0;
        if (a.distanceKm === null) return 1;
        if (b.distanceKm === null) return -1;
        return a.distanceKm - b.distanceKm;
      });
    }

    const paged = enriched.slice(skip, skip + limit);
    return {
      data: paged,
      meta: {
        page,
        limit,
        total: enriched.length,
        totalPages: Math.ceil(enriched.length / limit),
      },
    };
  }

  async getDoctorById(id: string) {
    const doctor = await this.doctorRepository.findOne({ where: { id, isActive: true } });
    if (!doctor) throw new NotFoundException('Doctor not found');
    const { passwordHash: _, ...safeDoc } = doctor as any;
    return safeDoc;
  }

  async bookAppointment(userId: string | null, data: any) {
    const doctor = await this.doctorRepository.findOne({
      where: { id: data.doctorId, isActive: true, approvalStatus: 'APPROVED' },
    });
    if (!doctor) throw new NotFoundException('Approved doctor not found');

    const appointmentType = data.appointmentType || 'CHAMBER';
    // Mandatory ₹100 booking fee per requirement
    const bookingFee = 100;
    const videoMeetingLink =
      appointmentType === 'VIDEO'
        ? `https://meet.medihealth.co.in/consultation/${Math.random().toString(36).substring(2, 10)}`
        : null;

    const appointment = this.appointmentRepository.create({
      user: userId ? ({ id: userId } as any) : null,
      doctor,
      patientName: data.patientName,
      patientPhone: data.patientPhone,
      patientAge: data.patientAge ? Number(data.patientAge) : null,
      patientGender: data.patientGender || 'Other',
      appointmentType,
      appointmentDate: data.appointmentDate || new Date().toISOString().split('T')[0],
      appointmentTime: data.appointmentTime || 'Pending Admin Confirmation',
      fee: bookingFee,
      bookingFee,
      paymentStatus: data.paymentStatus || 'PAID',
      status: 'PENDING_ADMIN_CONFIRMATION',
      videoMeetingLink,
      prescriptionNotes: data.notes || data.symptoms || '',
    });

    const saved = await this.appointmentRepository.save(appointment);

    await this.notificationsService.createPlatformNotification({
      recipientType: 'ADMIN',
      category: 'DOCTOR_BOOKING',
      title: `New ₹100 Doctor Booking: ${doctor.name}`,
      message: `${saved.patientName} (${saved.patientPhone}) paid ₹100 booking fee for ${doctor.name}. Confirm clinic/chamber, consultation hours & serial number.`,
      referenceId: saved.id,
      metadataJson: {
        doctorId: doctor.id,
        doctorName: doctor.name,
        consultationFee: doctor.consultationFee,
        bookingFee,
        patientName: saved.patientName,
        patientPhone: saved.patientPhone,
      },
    }).catch(() => {});

    if (data.patientEmail) {
      this.emailService
        .sendAppointmentConfirmationEmail(data.patientEmail, {
          doctorName: doctor.name,
          specialty: doctor.specialty,
          date: saved.appointmentDate,
          time: saved.appointmentTime,
          type: saved.appointmentType,
          patientName: saved.patientName,
          fee: bookingFee,
          meetingLink: saved.videoMeetingLink,
        })
        .catch(() => {});
    }

    return {
      ...saved,
      message: '₹100 booking fee paid. Admin will confirm your clinic/chamber, consultation hours, and serial number shortly.',
    };
  }

  async getUserAppointments(userId?: string | null, phone?: string) {
    const qb = this.appointmentRepository
      .createQueryBuilder('a')
      .leftJoinAndSelect('a.doctor', 'doctor');

    if (userId && phone) {
      qb.where('(a.user_id = :userId OR a.patient_phone = :phone)', { userId, phone });
    } else if (userId) {
      qb.where('a.user_id = :userId', { userId });
    } else if (phone) {
      qb.where('a.patient_phone = :phone', { phone });
    } else {
      qb.take(20);
    }

    return qb.orderBy('a.createdAt', 'DESC').getMany();
  }

  async cancelAppointment(appointmentId: string) {
    const appt = await this.appointmentRepository.findOne({ where: { id: appointmentId } });
    if (!appt) throw new NotFoundException('Appointment not found');
    appt.status = 'CANCELLED';
    return this.appointmentRepository.save(appt);
  }

  // ==================== AMBULANCE PROVIDERS & BOOKING ====================
  async registerAmbulanceProvider(data: any) {
    if (!data.ownerName || !data.phone || !data.licenseNumber) {
      throw new BadRequestException('Owner name, phone number, and ambulance license are required.');
    }
    const existing = await this.ambulanceProviderRepo.findOne({
      where: { licenseNumber: data.licenseNumber },
    });
    if (existing) {
      throw new BadRequestException('An ambulance with this license number is already registered.');
    }

    const provider = this.ambulanceProviderRepo.create({
      ownerName: data.ownerName,
      phone: data.phone,
      licenseNumber: data.licenseNumber,
      vehicleNumber: data.vehicleNumber || 'WB-AMB-PENDING',
      vehicleType: data.vehicleType || 'OXYGEN',
      address: data.address || 'West Bengal',
      city: data.city || 'Kolkata',
      district: data.district || data.city || 'Kolkata',
      state: 'West Bengal',
      latitude: data.latitude ? Number(data.latitude) : 22.5726,
      longitude: data.longitude ? Number(data.longitude) : 88.3639,
      isAvailable: true,
      isActive: true,
    });
    const saved = await this.ambulanceProviderRepo.save(provider);

    await this.notificationsService.createPlatformNotification({
      recipientType: 'ADMIN',
      category: 'AMBULANCE_PROVIDER_REGISTERED',
      title: `New Ambulance Owner Registered: ${saved.ownerName}`,
      message: `License ${saved.licenseNumber}, Phone: ${saved.phone}, City: ${saved.city}.`,
      referenceId: saved.id,
    }).catch(() => {});

    return saved;
  }

  async getAmbulanceProviders(lat?: number, lng?: number) {
    const providers = await this.ambulanceProviderRepo.find({
      where: { isActive: true },
      order: { createdAt: 'DESC' },
    });
    if (lat !== undefined && lng !== undefined && !isNaN(lat) && !isNaN(lng)) {
      return providers
        .map((p) => ({
          ...p,
          distanceKm: p.latitude && p.longitude ? haversineKm(lat, lng, Number(p.latitude), Number(p.longitude)) : 999,
        }))
        .sort((a, b) => a.distanceKm - b.distanceKm);
    }
    return providers;
  }

  async createEmergencyRequest(userId: string | null, data: any) {
    const reqLat = data.latitude ? Number(data.latitude) : 22.5726;
    const reqLng = data.longitude ? Number(data.longitude) : 88.3639;
    const requestType = data.requestType || 'AMBULANCE';

    let nearestProviders: (AmbulanceProvider & { distanceKm?: number })[] = [];
    if (requestType === 'AMBULANCE') {
      const allProviders = await this.ambulanceProviderRepo.find({
        where: { isActive: true, isAvailable: true },
      });
      nearestProviders = allProviders
        .map((p) => ({
          ...p,
          distanceKm: p.latitude && p.longitude ? haversineKm(reqLat, reqLng, Number(p.latitude), Number(p.longitude)) : 99,
        }))
        .sort((a, b) => (a.distanceKm ?? 99) - (b.distanceKm ?? 99))
        .slice(0, 5);
    }

    const topProvider = nearestProviders[0];
    const emergency = this.emergencyRepository.create({
      user: userId ? ({ id: userId } as any) : null,
      requestType,
      contactPhone: data.contactPhone || data.patientPhone,
      patientName: data.patientName || 'Emergency Patient',
      locationAddress: data.locationAddress || 'Current GPS Location',
      latitude: reqLat,
      longitude: reqLng,
      conditionNotes: data.conditionNotes || 'Urgent medical assistance requested',
      status: topProvider ? 'DISPATCHED' : 'RECEIVED',
      ambulanceNumber: topProvider?.vehicleNumber || 'WB-01-MED-9911',
      driverName: topProvider?.ownerName || 'Assigned via Admin Control',
      driverPhone: topProvider?.phone || '+91 98309 99911',
      assignedProviderId: topProvider?.id || null,
      notifiedProviderIds: nearestProviders.map((p) => p.id),
    });

    const saved = await this.emergencyRepository.save(emergency);

    // Notify all nearest ambulance providers
    for (const provider of nearestProviders) {
      await this.notificationsService.createPlatformNotification({
        recipientType: 'AMBULANCE_PROVIDER',
        recipientId: provider.id,
        category: 'AMBULANCE_REQUEST',
        title: 'Urgent Nearest Ambulance Request',
        message: `Patient ${saved.patientName} (${saved.contactPhone}) needs an ambulance at ${saved.locationAddress} (~${provider.distanceKm} km away).`,
        referenceId: saved.id,
        metadataJson: {
          patientName: saved.patientName,
          contactPhone: saved.contactPhone,
          locationAddress: saved.locationAddress,
          distanceKm: provider.distanceKm,
        },
      }).catch(() => {});
    }

    // Notify Admin Panel with full data access
    await this.notificationsService.createPlatformNotification({
      recipientType: 'ADMIN',
      category: 'AMBULANCE_REQUEST',
      title: `New ${requestType} Request (${saved.patientName})`,
      message: `${saved.patientName} (${saved.contactPhone}) at ${saved.locationAddress}. Notified ${nearestProviders.length} nearest ambulance provider(s).`,
      referenceId: saved.id,
      metadataJson: {
        notifiedProviders: nearestProviders.map((p) => ({
          id: p.id,
          ownerName: p.ownerName,
          phone: p.phone,
          licenseNumber: p.licenseNumber,
          distanceKm: p.distanceKm,
        })),
      },
    }).catch(() => {});

    return {
      ...saved,
      notifiedProvidersCount: nearestProviders.length,
    };
  }

  async getEmergencyStatus(id: string) {
    const item = await this.emergencyRepository.findOne({ where: { id } });
    if (!item) throw new NotFoundException('Emergency request not found');
    return item;
  }

  // ==================== PATHOLOGICAL LABS & BLOOD TEST BOOKING (30-40% DISCOUNT) ====================
  async registerLab(data: any) {
    if (!data.name || !data.licenseNumber || !data.phone) {
      throw new BadRequestException('Lab name, license number, and phone are required.');
    }
    const lab = this.pathologyLabRepo.create({
      name: data.name,
      licenseNumber: data.licenseNumber,
      phone: data.phone,
      email: data.email || null,
      address: data.address || 'West Bengal',
      city: data.city || 'Kolkata',
      state: 'West Bengal',
      latitude: data.latitude ? Number(data.latitude) : 22.5726,
      longitude: data.longitude ? Number(data.longitude) : 88.3639,
      softwareName: data.softwareName || 'LAB_SOFTWARE_API',
      discountMinPercent: 30,
      discountMaxPercent: 40,
      isActive: true,
    });
    const saved = await this.pathologyLabRepo.save(lab);

    if (Array.isArray(data.rates) && data.rates.length > 0) {
      await this.syncLabRates(saved.id, data.rates);
    }

    await this.notificationsService.createPlatformNotification({
      recipientType: 'ADMIN',
      category: 'LAB_REGISTERED',
      title: `New Pathological Lab Registered: ${saved.name}`,
      message: `${saved.name} (${saved.city}) connected via ${saved.softwareName}.`,
      referenceId: saved.id,
    }).catch(() => {});

    return saved;
  }

  async syncLabRates(labId: string, rates: any[]) {
    const lab = await this.pathologyLabRepo.findOne({ where: { id: labId } });
    if (!lab) throw new NotFoundException('Pathology lab not found');

    const savedRates: LabTestRate[] = [];
    for (const r of rates) {
      const originalRate = Number(r.originalRate);
      if (!r.testName || isNaN(originalRate)) continue;
      // Enforce 30% to 40% discount
      const discountPercent = Math.min(40, Math.max(30, Number(r.discountPercent) || 35));
      const discountedRate = Number((originalRate * (1 - discountPercent / 100)).toFixed(2));

      let existing = await this.labRateRepo.findOne({
        where: { lab: { id: labId }, testName: r.testName },
      });
      if (!existing) {
        existing = this.labRateRepo.create({
          lab,
          testCode: r.testCode || null,
          testName: r.testName,
          originalRate,
          discountPercent,
          discountedRate,
          sampleType: r.sampleType || 'Blood',
          tatHours: Number(r.tatHours) || 24,
        });
      } else {
        existing.originalRate = originalRate;
        existing.discountPercent = discountPercent;
        existing.discountedRate = discountedRate;
      }
      savedRates.push(await this.labRateRepo.save(existing));
    }
    return { success: true, labId, syncedCount: savedRates.length, rates: savedRates };
  }

  async getLabs() {
    return this.pathologyLabRepo.find({
      where: { isActive: true },
      relations: ['testRates'],
      order: { name: 'ASC' },
    });
  }

  async createBloodTestPrescriptionRequest(userId: string | null, data: any) {
    if (!data.patientName || !data.patientPhone || !data.collectionAddress) {
      throw new BadRequestException('Patient name, phone, and collection address are required.');
    }

    const requestedTests: string[] = Array.isArray(data.requestedTests) && data.requestedTests.length > 0
      ? data.requestedTests
      : ['Complete Blood Count (CBC)', 'Fasting Blood Sugar', 'Lipid Profile', 'Thyroid Profile (TSH)'];

    const labs = await this.pathologyLabRepo.find({
      where: { isActive: true },
      relations: ['testRates'],
      take: 5,
    });

    const quotes: LabQuoteItem[] = labs.slice(0, 5).map((lab, idx) => {
      const discountPercent = Math.min(40, Math.max(30, 30 + (idx % 3) * 5)); // 30%, 35%, 40%
      const testsMatched = requestedTests.map((tName, tIdx) => {
        const matched = lab.testRates?.find((r) =>
          r.testName.toLowerCase().includes(tName.toLowerCase()) ||
          tName.toLowerCase().includes(r.testName.toLowerCase()),
        );
        const orig = matched ? Number(matched.originalRate) : 450 + idx * 60 + tIdx * 120;
        const disc = matched ? Math.min(40, Math.max(30, matched.discountPercent)) : discountPercent;
        const finalRate = Number((orig * (1 - disc / 100)).toFixed(2));
        return {
          testName: matched ? matched.testName : tName,
          originalRate: orig,
          discountPercent: disc,
          discountedRate: finalRate,
        };
      });

      const originalTotal = Number(testsMatched.reduce((s, t) => s + t.originalRate, 0).toFixed(2));
      const discountedTotal = Number(testsMatched.reduce((s, t) => s + t.discountedRate, 0).toFixed(2));
      const effectiveDiscount = originalTotal > 0 ? Math.round(((originalTotal - discountedTotal) / originalTotal) * 100) : discountPercent;

      return {
        labId: lab.id,
        labName: lab.name,
        city: lab.city,
        softwareName: lab.softwareName,
        originalTotal,
        discountPercent: effectiveDiscount,
        discountedTotal,
        testsMatched,
        estimatedReportHours: 12 + idx * 3,
      };
    });

    const reqEntity = this.bloodTestRequestRepo.create({
      user: userId ? ({ id: userId } as any) : null,
      patientName: data.patientName,
      patientPhone: data.patientPhone,
      patientAge: data.patientAge ? Number(data.patientAge) : null,
      collectionAddress: data.collectionAddress,
      latitude: data.latitude ? Number(data.latitude) : null,
      longitude: data.longitude ? Number(data.longitude) : null,
      prescriptionImageUrl: data.prescriptionImageUrl || null,
      requestedTests,
      quotesJson: quotes,
      status: 'QUOTES_READY',
    });

    const saved = await this.bloodTestRequestRepo.save(reqEntity);

    await this.notificationsService.createPlatformNotification({
      recipientType: 'ADMIN',
      category: 'BLOOD_TEST_RX',
      title: `Blood Test Prescription Processed (${saved.patientName})`,
      message: `Generated ${quotes.length} lab quotes (30%-40% discount) for ${requestedTests.join(', ')}.`,
      referenceId: saved.id,
    }).catch(() => {});

    return saved;
  }

  async bookBloodTestQuote(requestId: string, data: { labId: string; collectionTimeSlot?: string; paymentStatus?: 'PAID' | 'PENDING' }) {
    const reqEntity = await this.bloodTestRequestRepo.findOne({ where: { id: requestId } });
    if (!reqEntity) throw new NotFoundException('Blood test request not found');

    const quote = (reqEntity.quotesJson || []).find((q) => q.labId === data.labId);
    if (!quote) throw new BadRequestException('Selected lab quote not found for this request');

    // Home collection is scheduled for the following day per requirement
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    const collectionDate = tomorrow.toISOString().split('T')[0];

    reqEntity.selectedLabId = quote.labId;
    reqEntity.selectedLabName = quote.labName;
    reqEntity.totalOriginalAmount = quote.originalTotal;
    reqEntity.totalDiscountedAmount = quote.discountedTotal;
    reqEntity.paymentStatus = data.paymentStatus || 'PAID';
    reqEntity.status = 'BOOKED';
    reqEntity.collectionDate = collectionDate;
    reqEntity.collectionTimeSlot = data.collectionTimeSlot || '07:00 AM - 09:00 AM';

    const saved = await this.bloodTestRequestRepo.save(reqEntity);

    await this.notificationsService.createPlatformNotification({
      recipientType: 'ADMIN',
      category: 'BLOOD_TEST_BOOKING',
      title: `Blood Test Paid & Booked: ${saved.selectedLabName}`,
      message: `${saved.patientName} (${saved.patientPhone}) paid ₹${saved.totalDiscountedAmount} for ${saved.selectedLabName}. Dispatch collector to ${saved.collectionAddress} on ${collectionDate}.`,
      referenceId: saved.id,
      metadataJson: {
        labName: saved.selectedLabName,
        amount: saved.totalDiscountedAmount,
        collectionDate,
      },
    }).catch(() => {});

    return saved;
  }

  async getBloodTestRequests(userId?: string | null, phone?: string) {
    const qb = this.bloodTestRequestRepo.createQueryBuilder('btr');
    if (userId && phone) {
      qb.where('(btr.user_id = :userId OR btr.patient_phone = :phone)', { userId, phone });
    } else if (userId) {
      qb.where('btr.user_id = :userId', { userId });
    } else if (phone) {
      qb.where('btr.patient_phone = :phone', { phone });
    } else {
      qb.take(20);
    }
    return qb.orderBy('btr.createdAt', 'DESC').getMany();
  }

  async getBloodTestRequestById(id: string) {
    const item = await this.bloodTestRequestRepo.findOne({ where: { id } });
    if (!item) throw new NotFoundException('Blood test request not found');
    return item;
  }

  // ==================== ALL DIAGNOSTIC TESTS (20% DISCOUNT) ====================
  async registerDiagnosticCenter(data: any) {
    if (!data.name || !data.licenseNumber || !data.phone) {
      throw new BadRequestException('Facility name, license number, and phone are required.');
    }
    const center = this.diagnosticCenterRepo.create({
      name: data.name,
      facilityType: data.facilityType || 'DIAGNOSTIC_CENTER',
      licenseNumber: data.licenseNumber,
      phone: data.phone,
      email: data.email || null,
      address: data.address || 'West Bengal',
      city: data.city || 'Kolkata',
      state: 'West Bengal',
      latitude: data.latitude ? Number(data.latitude) : 22.5726,
      longitude: data.longitude ? Number(data.longitude) : 88.3639,
      softwareType: data.softwareType || 'HIS_LAB_API',
      isActive: true,
    });
    const saved = await this.diagnosticCenterRepo.save(center);

    if (Array.isArray(data.tests) && data.tests.length > 0) {
      await this.syncDiagnosticTests(saved.id, data.tests);
    }

    await this.notificationsService.createPlatformNotification({
      recipientType: 'ADMIN',
      category: 'DIAGNOSTIC_CENTER_REGISTERED',
      title: `New Diagnostic Facility: ${saved.name}`,
      message: `${saved.facilityType} (${saved.licenseNumber}) connected via ${saved.softwareType}.`,
      referenceId: saved.id,
    }).catch(() => {});

    return saved;
  }

  async syncDiagnosticTests(centerId: string, tests: any[]) {
    const center = await this.diagnosticCenterRepo.findOne({ where: { id: centerId } });
    if (!center) throw new NotFoundException('Diagnostic center / hospital not found');

    const savedTests: DiagnosticTest[] = [];
    for (const t of tests) {
      const originalRate = Number(t.originalRate);
      if (!t.testName || isNaN(originalRate)) continue;
      // Flat 20% discount across Diagnostic Tests
      const discountPercent = 20;
      const discountedRate = Number((originalRate * 0.8).toFixed(2));

      let existing = await this.diagnosticTestRepo.findOne({
        where: { center: { id: centerId }, testName: t.testName },
      });
      if (!existing) {
        existing = this.diagnosticTestRepo.create({
          center,
          testName: t.testName,
          category: t.category || 'RADIOLOGY',
          description: t.description || '',
          originalRate,
          discountPercent,
          discountedRate,
          isActive: true,
        });
      } else {
        existing.originalRate = originalRate;
        existing.discountPercent = discountPercent;
        existing.discountedRate = discountedRate;
      }
      savedTests.push(await this.diagnosticTestRepo.save(existing));
    }
    return { success: true, centerId, syncedCount: savedTests.length, tests: savedTests };
  }

  async getDiagnosticCenters() {
    return this.diagnosticCenterRepo.find({
      where: { isActive: true },
      relations: ['tests'],
      order: { name: 'ASC' },
    });
  }

  async getDiagnosticTests(params: { search?: string; category?: string; facilityType?: string; city?: string }) {
    const qb = this.diagnosticTestRepo
      .createQueryBuilder('t')
      .leftJoinAndSelect('t.center', 'center')
      .where('t.isActive = :isActive', { isActive: true })
      .andWhere('center.isActive = :centerActive', { centerActive: true });

    if (params.category && params.category !== 'all') {
      qb.andWhere('LOWER(t.category) = LOWER(:category)', { category: params.category });
    }
    if (params.facilityType && params.facilityType !== 'all') {
      qb.andWhere('UPPER(center.facilityType) = UPPER(:facilityType)', { facilityType: params.facilityType });
    }
    if (params.city) {
      qb.andWhere('LOWER(center.city) LIKE LOWER(:city)', { city: `%${params.city}%` });
    }
    if (params.search) {
      qb.andWhere('(LOWER(t.testName) LIKE LOWER(:search) OR LOWER(center.name) LIKE LOWER(:search))', {
        search: `%${params.search}%`,
      });
    }

    return qb.orderBy('t.discountedRate', 'ASC').getMany();
  }

  async bookDiagnosticTest(userId: string | null, data: any) {
    const test = await this.diagnosticTestRepo.findOne({
      where: { id: data.testId, isActive: true },
      relations: ['center'],
    });
    if (!test) throw new NotFoundException('Diagnostic test not found');

    const booking = this.diagnosticBookingRepo.create({
      user: userId ? ({ id: userId } as any) : null,
      center: test.center,
      test,
      patientName: data.patientName,
      patientPhone: data.patientPhone,
      bookingDate: data.bookingDate || new Date().toISOString().split('T')[0],
      timeSlot: data.timeSlot || '10:00 AM - 12:00 PM',
      originalAmount: Number(test.originalRate),
      discountPercent: 20,
      finalAmount: Number(test.discountedRate),
      paymentStatus: data.paymentStatus || 'PAID',
      bookingStatus: 'BOOKED',
    });

    const saved = await this.diagnosticBookingRepo.save(booking);

    await this.notificationsService.createPlatformNotification({
      recipientType: 'ADMIN',
      category: 'DIAGNOSTIC_BOOKING',
      title: `New Diagnostic Test Booking: ${test.testName}`,
      message: `${saved.patientName} (${saved.patientPhone}) booked ${test.testName} at ${test.center.name} for ₹${saved.finalAmount} (20% off).`,
      referenceId: saved.id,
    }).catch(() => {});

    return saved;
  }

  async getDiagnosticBookings(userId?: string | null, phone?: string) {
    const qb = this.diagnosticBookingRepo
      .createQueryBuilder('b')
      .leftJoinAndSelect('b.center', 'center')
      .leftJoinAndSelect('b.test', 'test');
    if (userId && phone) {
      qb.where('(b.user_id = :userId OR b.patient_phone = :phone)', { userId, phone });
    } else if (userId) {
      qb.where('b.user_id = :userId', { userId });
    } else if (phone) {
      qb.where('b.patient_phone = :phone', { phone });
    } else {
      qb.take(20);
    }
    return qb.orderBy('b.createdAt', 'DESC').getMany();
  }

  // ==================== PHYSIOTHERAPISTS, HOME CARETAKERS/NURSES, PHARMACISTS ====================
  async registerServiceProvider(providerType: CareProviderType, data: any) {
    if (!data.name || !data.phone || !data.qualifications || !data.feeAmount || !data.address) {
      throw new BadRequestException('Name, phone, qualifications, fee amount, and address are required.');
    }

    const feePeriod =
      providerType === 'PHARMACIST'
        ? 'PER_YEAR'
        : providerType === 'NURSE'
          ? data.feePeriod || 'PER_DAY'
          : data.feePeriod || 'PER_VISIT';

    const provider = this.serviceProviderRepo.create({
      providerType,
      name: data.name,
      phone: data.phone,
      email: data.email || null,
      qualifications: data.qualifications,
      licenseNumber: data.licenseNumber || null,
      feeAmount: Number(data.feeAmount),
      feePeriod,
      advanceMin: providerType === 'PHARMACIST' ? 2000 : 0,
      advanceMax: providerType === 'PHARMACIST' ? 3000 : 0,
      photoUrl: data.photoUrl || null,
      address: data.address,
      city: data.city || 'Kolkata',
      district: data.district || data.city || 'Kolkata',
      state: 'West Bengal',
      latitude: data.latitude ? Number(data.latitude) : 22.5726,
      longitude: data.longitude ? Number(data.longitude) : 88.3639,
      isAvailable: true,
      isActive: true,
    });

    const saved = await this.serviceProviderRepo.save(provider);

    await this.notificationsService.createPlatformNotification({
      recipientType: 'ADMIN',
      category: `${providerType}_REGISTERED`,
      title: `New ${providerType} Profile Auto-Created: ${saved.name}`,
      message: `${saved.name} (${saved.qualifications}) registered via Google Form — ₹${saved.feeAmount} (${saved.feePeriod}).`,
      referenceId: saved.id,
    }).catch(() => {});

    return {
      success: true,
      provider: saved,
      message: `${providerType} profile created automatically and is now live!`,
    };
  }

  async listServiceProviders(
    providerType: CareProviderType,
    params: { search?: string; city?: string; lat?: number; lng?: number },
  ) {
    const qb = this.serviceProviderRepo
      .createQueryBuilder('sp')
      .where('sp.providerType = :providerType', { providerType })
      .andWhere('sp.isActive = :isActive', { isActive: true });

    if (params.city) {
      qb.andWhere('(LOWER(sp.city) LIKE LOWER(:city) OR LOWER(sp.address) LIKE LOWER(:city))', {
        city: `%${params.city}%`,
      });
    }
    if (params.search) {
      qb.andWhere('(LOWER(sp.name) LIKE LOWER(:search) OR LOWER(sp.qualifications) LIKE LOWER(:search) OR LOWER(sp.address) LIKE LOWER(:search))', {
        search: `%${params.search}%`,
      });
    }

    const list = await qb.orderBy('sp.createdAt', 'DESC').getMany();

    const userLat = params.lat !== undefined ? Number(params.lat) : null;
    const userLng = params.lng !== undefined ? Number(params.lng) : null;

    if (userLat !== null && userLng !== null && !isNaN(userLat) && !isNaN(userLng)) {
      return list
        .map((p) => ({
          ...p,
          distanceKm: p.latitude && p.longitude ? haversineKm(userLat, userLng, Number(p.latitude), Number(p.longitude)) : 999,
        }))
        .sort((a, b) => a.distanceKm - b.distanceKm);
    }

    return list;
  }

  async bookServiceProvider(providerType: CareProviderType, userId: string | null, data: any) {
    if (!data.patientName || !data.patientPhone || !data.patientAddress) {
      throw new BadRequestException('Patient name, phone, and address are required.');
    }

    let provider: ServiceProvider | null = null;
    if (data.providerId) {
      provider = await this.serviceProviderRepo.findOne({
        where: { id: data.providerId, providerType, isActive: true },
      });
    }

    // If not explicitly chosen or for physiotherapist nearest auto-match, find nearest available
    if (!provider) {
      const candidates = await this.listServiceProviders(providerType, {
        lat: data.latitude ? Number(data.latitude) : 22.5726,
        lng: data.longitude ? Number(data.longitude) : 88.3639,
      });
      provider = candidates.find((c) => c.isAvailable) || candidates[0] || null;
    }

    if (!provider) {
      throw new NotFoundException(`No active ${providerType.toLowerCase()} available at the moment.`);
    }

    let advancePaid = 0;
    let paymentStatus: 'PENDING' | 'PAID' = 'PENDING';
    if (providerType === 'PHARMACIST') {
      advancePaid = data.advancePaid !== undefined ? Number(data.advancePaid) : 2500;
      if (isNaN(advancePaid) || advancePaid < 2000 || advancePaid > 3000) {
        throw new BadRequestException('Pharmacist booking requires an advance payment between ₹2,000 and ₹3,000.');
      }
      paymentStatus = 'PAID';
    }

    const booking = this.serviceProviderBookingRepo.create({
      provider,
      providerType,
      user: userId ? ({ id: userId } as any) : null,
      patientName: data.patientName,
      patientPhone: data.patientPhone,
      patientAddress: data.patientAddress,
      latitude: data.latitude ? Number(data.latitude) : null,
      longitude: data.longitude ? Number(data.longitude) : null,
      serviceDate: data.serviceDate || new Date().toISOString().split('T')[0],
      notes: data.notes || '',
      quotedFee: Number(provider.feeAmount),
      advancePaid,
      paymentStatus,
      bookingStatus: 'NOTIFIED',
    });

    const saved = await this.serviceProviderBookingRepo.save(booking);

    if (providerType === 'PHYSIOTHERAPIST' || providerType === 'NURSE') {
      await this.notificationsService.createPlatformNotification({
        recipientType: providerType,
        recipientId: provider.id,
        category: `${providerType}_BOOKING`,
        title: `New ${providerType === 'PHYSIOTHERAPIST' ? 'Physiotherapy' : 'Home Nursing'} Booking`,
        message: `Patient ${saved.patientName} (${saved.patientPhone}) requested service at ${saved.patientAddress} on ${saved.serviceDate}.`,
        referenceId: saved.id,
      }).catch(() => {});
    }

    await this.notificationsService.createPlatformNotification({
      recipientType: 'ADMIN',
      category: `${providerType}_BOOKING`,
      title:
        providerType === 'PHARMACIST'
          ? `Pharmacist Booking Request (Advance ₹${advancePaid} Paid)`
          : `New ${providerType} Booking Alert: ${provider.name}`,
      message:
        providerType === 'PHARMACIST'
          ? `${saved.patientName} (${saved.patientPhone}) paid ₹${advancePaid} advance to book Pharmacist ${provider.name} (Annual Fee: ₹${provider.feeAmount}/yr). Coordinate visit to pharmacist.`
          : `${saved.patientName} (${saved.patientPhone}) booked ${provider.name} at ${saved.patientAddress}. Provider has been notified.`,
      referenceId: saved.id,
      metadataJson: {
        providerName: provider.name,
        providerPhone: provider.phone,
        advancePaid,
        quotedFee: provider.feeAmount,
      },
    }).catch(() => {});

    return {
      ...saved,
      providerName: provider.name,
      providerPhone: provider.phone,
    };
  }

  async getServiceProviderBookings(userId?: string | null, phone?: string, providerType?: CareProviderType) {
    const qb = this.serviceProviderBookingRepo
      .createQueryBuilder('b')
      .leftJoinAndSelect('b.provider', 'provider');

    if (providerType) {
      qb.andWhere('b.providerType = :providerType', { providerType });
    }
    if (userId && phone) {
      qb.andWhere('(b.user_id = :userId OR b.patient_phone = :phone)', { userId, phone });
    } else if (userId) {
      qb.andWhere('b.user_id = :userId', { userId });
    } else if (phone) {
      qb.andWhere('b.patient_phone = :phone', { phone });
    } else {
      qb.take(20);
    }
    return qb.orderBy('b.createdAt', 'DESC').getMany();
  }

  // ==================== HEALTH PACKAGES ====================
  async getHealthPackages(category?: string) {
    const qb = this.packageRepository.createQueryBuilder('pkg').where('pkg.isActive = :isActive', { isActive: true });
    if (category && category !== 'all') {
      qb.andWhere('LOWER(pkg.category) = LOWER(:category)', { category });
    }
    return qb.orderBy('pkg.price', 'ASC').getMany();
  }

  async getHealthPackageById(idOrSlug: string) {
    const pkg = await this.packageRepository.findOne({
      where: [{ id: idOrSlug }, { slug: idOrSlug }],
    });
    if (!pkg) throw new NotFoundException('Health Package not found');
    return pkg;
  }

  async bookHealthPackage(userId: string | null, data: any) {
    const pkg = await this.getHealthPackageById(data.packageId);

    const booking = this.packageBookingRepository.create({
      user: userId ? ({ id: userId } as any) : null,
      healthPackage: pkg,
      patientName: data.patientName,
      patientPhone: data.patientPhone,
      patientAge: data.patientAge ? Number(data.patientAge) : null,
      patientGender: data.patientGender || 'Other',
      collectionAddress: data.collectionAddress,
      collectionDate: data.collectionDate || new Date().toISOString().split('T')[0],
      collectionTimeSlot: data.collectionTimeSlot || '07:00 AM - 09:00 AM',
      totalAmount: pkg.price,
      paymentStatus: data.paymentStatus || 'PAID',
      bookingStatus: 'BOOKED',
      phlebotomistName: 'Rabin Chatterjee (Certified Phlebotomist)',
      phlebotomistPhone: '+91 98301 23456',
    });

    const saved = await this.packageBookingRepository.save(booking);

    await this.notificationsService.createPlatformNotification({
      recipientType: 'ADMIN',
      category: 'HEALTH_PACKAGE_BOOKING',
      title: `Health Package Booked: ${pkg.title}`,
      message: `${saved.patientName} booked ${pkg.title} (₹${saved.totalAmount}) for ${saved.collectionDate}.`,
      referenceId: saved.id,
    }).catch(() => {});

    if (data.patientEmail) {
      this.emailService
        .sendPackageBookingEmail(data.patientEmail, {
          packageTitle: pkg.title,
          date: saved.collectionDate,
          slot: saved.collectionTimeSlot,
          address: saved.collectionAddress,
          amount: saved.totalAmount,
        })
        .catch(() => {});
    }

    return saved;
  }

  async getUserHealthBookings(userId: string) {
    return this.packageBookingRepository.find({
      where: { user: { id: userId } },
      relations: ['healthPackage'],
      order: { createdAt: 'DESC' },
    });
  }

  // ==================== CONTACT FORM ====================
  async createContactMessage(data: any) {
    if (!data.name || !data.email || !data.message) {
      throw new BadRequestException('Name, email, and message are required.');
    }

    const message = this.contactRepository.create({
      name: data.name,
      email: data.email,
      phone: data.phone || null,
      subject: data.subject || 'Website Inquiry',
      message: data.message,
      status: 'UNREAD',
    });

    const saved = await this.contactRepository.save(message);
    this.emailService.sendContactNotification(saved).catch(() => {});

    return {
      success: true,
      id: saved.id,
      message: 'Thank you! Your message has been received. Our support team will get back to you shortly.',
    };
  }

  async getContactMessages(status?: string) {
    const qb = this.contactRepository.createQueryBuilder('cm');
    if (status) {
      qb.where('cm.status = :status', { status });
    }
    return qb.orderBy('cm.createdAt', 'DESC').getMany();
  }
}
