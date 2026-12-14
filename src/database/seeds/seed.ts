import { NestFactory } from '@nestjs/core';
import { AppModule } from '../../app.module';
import { DataSource, Repository } from 'typeorm';
import { Role } from '../../modules/auth/entities/role.entity';
import { Permission } from '../../modules/auth/entities/permission.entity';
import { User } from '../../modules/auth/entities/user.entity';
import { PaymentGateway } from '../../modules/payments/entities/payment-gateway.entity';
import { Doctor } from '../../modules/healthcare/entities/doctor.entity';
import { HealthPackage } from '../../modules/healthcare/entities/health-package.entity';
import { Store } from '../../modules/catalog/entities/store.entity';
import { Brand } from '../../modules/catalog/entities/brand.entity';
import { Composition } from '../../modules/catalog/entities/composition.entity';
import { DrugSchedule } from '../../modules/catalog/entities/drug-schedule.entity';
import { Medicine } from '../../modules/catalog/entities/medicine.entity';
import { MedicineImage } from '../../modules/catalog/entities/medicine-image.entity';
import { StoreInventory } from '../../modules/inventory/entities/store-inventory.entity';
import { InventoryBatch } from '../../modules/inventory/entities/inventory-batch.entity';
import { AmbulanceProvider } from '../../modules/healthcare/entities/ambulance-provider.entity';
import { PathologyLab } from '../../modules/healthcare/entities/pathology-lab.entity';
import { LabTestRate } from '../../modules/healthcare/entities/lab-test-rate.entity';
import { DiagnosticCenter } from '../../modules/healthcare/entities/diagnostic-center.entity';
import { DiagnosticTest } from '../../modules/healthcare/entities/diagnostic-test.entity';
import { ServiceProvider } from '../../modules/healthcare/entities/service-provider.entity';
import { EncryptionTransformer } from '../../common/transformers/encryption.transformer';
import * as crypto from 'crypto';
import * as bcrypt from 'bcrypt';

async function bootstrap() {
  console.log('Bootstrapping NestJS context for comprehensive database seeding...');
  const app = await NestFactory.createApplicationContext(AppModule);
  const dataSource = app.get(DataSource);

  const encryptionKey = process.env.PII_ENCRYPTION_KEY || 'supersecretkeymustbe32byteslong!';
  EncryptionTransformer.initialize(encryptionKey);

  // ==================== 1. PERMISSIONS ====================
  console.log('Seeding permissions...');
  const permissionsList = [
    { name: 'MANAGE_STORES', moduleName: 'STORES', description: 'Onboard and verify pharmacy merchants' },
    { name: 'MANAGE_CATALOG', moduleName: 'CATALOG', description: 'Create and update global medicine details' },
    { name: 'MANAGE_ORDERS', moduleName: 'ORDERS', description: 'View, accept, and cancel order requests' },
    { name: 'VIEW_INVENTORY', moduleName: 'INVENTORY', description: 'View store stocks and rack physical details' },
    { name: 'SYNC_ERP', moduleName: 'INVENTORY', description: 'Pushed inventory entries mapping authorization' },
    { name: 'DELIVER_ORDER', moduleName: 'LOGISTICS', description: 'Assign and update order dispatch stages' },
    { name: 'REVIEW_PRESCRIPTIONS', moduleName: 'PRESCRIPTIONS', description: 'Review and digitize customer prescription uploads' },
  ];

  const permissionEntities: Permission[] = [];
  for (const perm of permissionsList) {
    let existingPerm = await dataSource.getRepository(Permission).findOne({ where: { name: perm.name } });
    if (!existingPerm) {
      existingPerm = dataSource.getRepository(Permission).create(perm);
      existingPerm = await dataSource.getRepository(Permission).save(existingPerm);
    }
    permissionEntities.push(existingPerm);
  }

  // ==================== 2. ROLES ====================
  console.log('Seeding roles...');
  const rolesList = [
    { name: 'ADMIN', description: 'Super Administrators with complete dashboard capabilities' },
    { name: 'MERCHANT', description: 'Pharmacy owners managing stock syncs and order package checks' },
    { name: 'CUSTOMER', description: 'Standard platform users purchasing drugs' },
    { name: 'DELIVERY_AGENT', description: 'Logistics agents carrying orders' },
  ];

  const roleEntities: { [key: string]: Role } = {};
  for (const r of rolesList) {
    let existingRole = await dataSource.getRepository(Role).findOne({ where: { name: r.name }, relations: ['permissions'] });
    if (!existingRole) {
      existingRole = dataSource.getRepository(Role).create(r);
      if (r.name === 'ADMIN') {
        existingRole.permissions = permissionEntities;
      } else if (r.name === 'MERCHANT') {
        existingRole.permissions = permissionEntities.filter((p) =>
          ['VIEW_INVENTORY', 'SYNC_ERP', 'MANAGE_ORDERS', 'REVIEW_PRESCRIPTIONS'].includes(p.name),
        );
      } else if (r.name === 'DELIVERY_AGENT') {
        existingRole.permissions = permissionEntities.filter((p) => ['DELIVER_ORDER'].includes(p.name));
      }
      existingRole = await dataSource.getRepository(Role).save(existingRole);
    }
    roleEntities[r.name] = existingRole;
  }

  // ==================== 3. USERS ====================
  console.log('Seeding default platform users...');
  const passwordHash = await bcrypt.hash('admin123', 10);

  const usersToSeed = [
    {
      firstName: 'MediHealth',
      lastName: 'SuperAdmin',
      email: 'admin@medihealth.co.in',
      phone: '+919999999999',
      role: 'ADMIN',
    },
    {
      firstName: 'Maa Tara',
      lastName: 'Pharmacist',
      email: 'merchant@medihealth.co.in',
      phone: '+918888888888',
      role: 'MERCHANT',
    },
    {
      firstName: 'Anirban',
      lastName: 'Roy',
      email: 'customer@medihealth.co.in',
      phone: '+917777777777',
      role: 'CUSTOMER',
    },
  ];

  for (const u of usersToSeed) {
    const phoneHash = crypto.createHash('sha256').update(u.phone).digest('hex');
    const emailHash = crypto.createHash('sha256').update(u.email).digest('hex');

    let user = await dataSource.getRepository(User).findOne({ where: { phoneHash } });
    if (!user) {
      user = dataSource.getRepository(User).create({
        firstName: u.firstName,
        lastName: u.lastName,
        email: u.email,
        phone: u.phone,
        phoneHash,
        emailHash,
        passwordHash,
        isActive: true,
        roles: [roleEntities[u.role]],
      });
      await dataSource.getRepository(User).save(user);
    } else {
      user.passwordHash = passwordHash;
      await dataSource.getRepository(User).save(user);
    }
  }

  // ==================== 4. PAYMENT GATEWAYS ====================
  console.log('Seeding payment gateways...');
  const gateways = [
    { name: 'RAZORPAY', apiEndpoint: 'https://api.razorpay.com/v1', isActive: true },
    { name: 'PHONEPE', apiEndpoint: 'https://api.phonepe.com/apis/hermes', isActive: true },
    { name: 'CASHFREE', apiEndpoint: 'https://api.cashfree.com/pg', isActive: true },
    { name: 'STRIPE', apiEndpoint: 'https://api.stripe.com/v1', isActive: true },
    { name: 'UPI', apiEndpoint: null, isActive: true },
    { name: 'COD', apiEndpoint: null, isActive: true },
  ];

  for (const gw of gateways) {
    let existing = await dataSource.getRepository(PaymentGateway).findOne({ where: { name: gw.name } });
    if (!existing) {
      const createdGw = dataSource.getRepository(PaymentGateway).create(gw as any);
      await dataSource.getRepository(PaymentGateway).save(createdGw);
    }
  }

  // ==================== 5. SPECIALIST DOCTORS (16 SPECIALTIES) ====================
  console.log('Seeding 16 specialist doctors...');
  const doctorsList = [
    {
      name: 'Dr. Debabrata Roy',
      specialty: 'cardio',
      qualification: 'MBBS, MD (Cardiology), DM (AIIMS)',
      experienceYears: 16,
      rating: 4.9,
      reviewCount: 320,
      consultationFee: 800,
      videoFee: 600,
      chamberAddress: 'Apollo Clinic, Salt Lake Sector 1, Kolkata - 700064',
      hospitalAffiliation: 'Apollo Gleneagles Hospital',
      about: 'Senior Interventional Cardiologist specializing in preventive heart checkup, coronary angioplasty, hypertension management, and echocardiography.',
      availableDays: ['Monday', 'Wednesday', 'Friday'],
      availableSlots: ['10:00 AM', '11:30 AM', '05:00 PM', '06:30 PM'],
    },
    {
      name: 'Dr. Snigdha Mukherjee',
      specialty: 'pulmo',
      qualification: 'MBBS, MD (Pulmonary Medicine), FCCP (USA)',
      experienceYears: 12,
      rating: 4.8,
      reviewCount: 195,
      consultationFee: 700,
      videoFee: 550,
      chamberAddress: 'Woodlands Multispeciality Hospital, Alipore, Kolkata',
      hospitalAffiliation: 'Woodlands Hospital & Chest Research Institute',
      about: 'Expert Pulmonologist with special focus on Asthma, COPD rehabilitation, chronic bronchitis, lung allergy, and sleep apnea.',
      availableDays: ['Tuesday', 'Thursday', 'Saturday'],
      availableSlots: ['11:00 AM', '01:00 PM', '04:30 PM', '06:00 PM'],
    },
    {
      name: 'Dr. Aniruddha Bhattacharya',
      specialty: 'nephro',
      qualification: 'MBBS, MD, DM (Nephrology), DNB',
      experienceYears: 14,
      rating: 4.9,
      reviewCount: 160,
      consultationFee: 850,
      videoFee: 650,
      chamberAddress: 'Fortis Hospital & Kidney Institute, Anandapur, Kolkata',
      hospitalAffiliation: 'Fortis Healthcare',
      about: 'Renowned Kidney Specialist handling chronic kidney disease (CKD), hemodialysis management, kidney stone prevention, and proteinuria.',
      availableDays: ['Monday', 'Thursday', 'Saturday'],
      availableSlots: ['10:30 AM', '12:00 PM', '05:00 PM'],
    },
    {
      name: 'Dr. Sourav Banerjee',
      specialty: 'uro',
      qualification: 'MBBS, MS (General Surgery), MCh (Urology)',
      experienceYears: 11,
      rating: 4.8,
      reviewCount: 142,
      consultationFee: 750,
      videoFee: 600,
      chamberAddress: 'AMRI Hospital, Dhakuria, Kolkata',
      hospitalAffiliation: 'AMRI Hospitals',
      about: 'Expert Urologist specializing in laser treatment for kidney stones, prostate enlargement (BPH), UTI infections, and laparoscopic surgery.',
      availableDays: ['Tuesday', 'Friday', 'Saturday'],
      availableSlots: ['02:00 PM', '03:30 PM', '06:00 PM'],
    },
    {
      name: 'Dr. Sharmistha Sen',
      specialty: 'ophthal',
      qualification: 'MBBS, MS (Ophthalmology), FICO (UK)',
      experienceYears: 15,
      rating: 4.9,
      reviewCount: 280,
      consultationFee: 600,
      videoFee: 450,
      chamberAddress: 'Disha Eye Hospital, New Town, Kolkata',
      hospitalAffiliation: 'Disha Eye Care & Research',
      about: 'Senior Consultant Ophthalmologist with extensive expertise in phaco cataract surgery, glaucoma screening, retina care, and digital vision strain.',
      availableDays: ['Monday', 'Wednesday', 'Saturday'],
      availableSlots: ['09:30 AM', '11:00 AM', '03:30 PM', '05:00 PM'],
    },
    {
      name: 'Dr. Arijit Dasgupta',
      specialty: 'dental',
      qualification: 'BDS, MDS (Orthodontics & Dentofacial Orthopedics)',
      experienceYears: 9,
      rating: 4.8,
      reviewCount: 210,
      consultationFee: 500,
      videoFee: 400,
      chamberAddress: 'Smile Craft Dental Clinic, Gariahat, Kolkata - 700019',
      hospitalAffiliation: 'Dental Speciality Care Clinic',
      about: 'Specialist Dental Surgeon providing painless single-sitting root canal (RCT), ceramic crown placement, invisible aligners, teeth whitening, and scaling.',
      availableDays: ['Monday', 'Tuesday', 'Thursday', 'Friday', 'Saturday'],
      availableSlots: ['10:00 AM', '12:00 PM', '04:00 PM', '07:00 PM'],
    },
    {
      name: 'Dr. Kaushik Chakraborty',
      specialty: 'onco',
      qualification: 'MBBS, MD (Radiotherapy), DM (Medical Oncology - Tata Memorial)',
      experienceYears: 17,
      rating: 5.0,
      reviewCount: 310,
      consultationFee: 1000,
      videoFee: 800,
      chamberAddress: 'Tata Medical Center, Rajarhat, Kolkata',
      hospitalAffiliation: 'Tata Medical Center',
      about: 'Leading Medical Oncologist specializing in precision cancer immunotherapy, targeted chemotherapy protocols, breast cancer management, and biopsy reviews.',
      availableDays: ['Monday', 'Wednesday', 'Friday'],
      availableSlots: ['01:00 PM', '03:00 PM', '05:30 PM'],
    },
    {
      name: 'Dr. Payel Sengupta',
      specialty: 'psycho',
      qualification: 'MBBS, MD (Psychiatry - NIMHANS), DPM',
      experienceYears: 10,
      rating: 4.9,
      reviewCount: 240,
      consultationFee: 800,
      videoFee: 700,
      chamberAddress: 'MindCare Wellness Clinic, Park Street, Kolkata',
      hospitalAffiliation: 'Institute of Psychiatry Kolkata',
      about: 'Compassionate Psychiatrist & Mental Health Expert addressing anxiety disorders, clinical depression, panic attacks, insomnia, and stress therapy.',
      availableDays: ['Monday', 'Tuesday', 'Wednesday', 'Friday', 'Saturday'],
      availableSlots: ['11:00 AM', '02:00 PM', '04:00 PM', '06:00 PM', '07:30 PM'],
    },
    {
      name: 'Dr. Subhankar Maitra',
      specialty: 'gastro',
      qualification: 'MBBS, MD (Medicine), DM (Gastroenterology)',
      experienceYears: 13,
      rating: 4.8,
      reviewCount: 275,
      consultationFee: 750,
      videoFee: 600,
      chamberAddress: 'Medica Superspecialty Hospital, Mukundapur, Kolkata',
      hospitalAffiliation: 'Medica Superspecialty Hospital',
      about: 'Senior Gastroenterologist & Hepatologist treating GERD acidity, fatty liver grades, irritable bowel syndrome (IBS), endoscopy, and ulcers.',
      availableDays: ['Monday', 'Wednesday', 'Thursday', 'Saturday'],
      availableSlots: ['10:00 AM', '12:00 PM', '05:00 PM', '06:30 PM'],
    },
    {
      name: 'Dr. Rupa Chowdhury',
      specialty: 'pediatrics',
      qualification: 'MBBS, MD (Pediatrics), DCH',
      experienceYears: 14,
      rating: 4.9,
      reviewCount: 380,
      consultationFee: 600,
      videoFee: 500,
      chamberAddress: 'Child Health Clinic, Kankurgachi, Kolkata',
      hospitalAffiliation: 'Calcutta Medical Research Institute (CMRI)',
      about: 'Senior Pediatrician providing newborn vaccination schedules, pediatric nutrition guidance, growth milestones monitoring, and childhood fever care.',
      availableDays: ['Monday', 'Tuesday', 'Thursday', 'Saturday'],
      availableSlots: ['09:00 AM', '11:00 AM', '04:00 PM', '06:00 PM'],
    },
    {
      name: 'Dr. Tanmoy Samanta',
      specialty: 'ortho',
      qualification: 'MBBS, MS (Orthopedics), MCh (Ortho - UK)',
      experienceYears: 15,
      rating: 4.8,
      reviewCount: 230,
      consultationFee: 700,
      videoFee: 550,
      chamberAddress: 'Peerless Hospital, Panchasayar, Kolkata',
      hospitalAffiliation: 'Peerless Hospital & B.K. Roy Research Centre',
      about: 'Orthopedic & Joint Replacement Surgeon treating knee osteoarthritis, shoulder rotator cuff pain, sports ligament injuries, and spine disc issues.',
      availableDays: ['Tuesday', 'Thursday', 'Friday'],
      availableSlots: ['10:30 AM', '01:00 PM', '05:00 PM'],
    },
    {
      name: 'Dr. Nilanjana Guha',
      specialty: 'gyne',
      qualification: 'MBBS, MS (Obstetrics & Gynecology), MRCOG (London)',
      experienceYears: 18,
      rating: 4.9,
      reviewCount: 420,
      consultationFee: 800,
      videoFee: 650,
      chamberAddress: 'Bhagirathi Neotia Woman and Child Care Centre, Rawdon St, Kolkata',
      hospitalAffiliation: 'Neotia Healthcare',
      about: 'Senior Gynecologist & High-Risk Pregnancy Specialist providing comprehensive antenatal care, PCOS management, infertility guidance, and menopause care.',
      availableDays: ['Monday', 'Wednesday', 'Friday', 'Saturday'],
      availableSlots: ['10:00 AM', '12:30 PM', '04:30 PM', '06:30 PM'],
    },
    {
      name: 'Dr. Amitav Ghosh',
      specialty: 'neuro',
      qualification: 'MBBS, MD, DM (Neurology - NIMHANS)',
      experienceYears: 16,
      rating: 4.9,
      reviewCount: 290,
      consultationFee: 900,
      videoFee: 750,
      chamberAddress: 'Ruby General Hospital, EM Bypass, Kolkata',
      hospitalAffiliation: 'Ruby General Hospital',
      about: 'Senior Neurologist dealing with migraine management, stroke neuro-rehabilitation, peripheral neuropathy, epilepsy, and Parkinson care.',
      availableDays: ['Monday', 'Thursday', 'Saturday'],
      availableSlots: ['11:00 AM', '02:00 PM', '05:30 PM'],
    },
    {
      name: 'Dr. Priyanka Chatterjee',
      specialty: 'derma',
      qualification: 'MBBS, MD (Dermatology, Venereology & Leprosy)',
      experienceYears: 11,
      rating: 4.8,
      reviewCount: 350,
      consultationFee: 650,
      videoFee: 500,
      chamberAddress: 'Skin & Laser Clinic, Southern Avenue, Kolkata',
      hospitalAffiliation: 'Belle Vue Clinic',
      about: 'Consultant Dermatologist & Cosmetologist treating chronic eczema, severe acne vulgaris, psoriasis, hair loss PRP therapy, and skin allergies.',
      availableDays: ['Tuesday', 'Wednesday', 'Friday', 'Saturday'],
      availableSlots: ['10:30 AM', '01:00 PM', '04:00 PM', '06:30 PM'],
    },
    {
      name: 'Dr. Bivas Ray',
      specialty: 'diabete',
      qualification: 'MBBS, MD (Medicine), Fellowship in Diabetology (UK)',
      experienceYears: 14,
      rating: 4.8,
      reviewCount: 310,
      consultationFee: 650,
      videoFee: 500,
      chamberAddress: 'Diabetes Care Centre, Behala Chowrasta, Kolkata',
      hospitalAffiliation: 'Kothari Medical Centre',
      about: 'Diabetologist specializing in HbA1c normalization, insulin dosage optimization, diabetic foot care, and customized lifestyle nutritional plans.',
      availableDays: ['Monday', 'Wednesday', 'Friday', 'Saturday'],
      availableSlots: ['09:30 AM', '11:30 AM', '04:00 PM', '06:00 PM'],
    },
    {
      name: 'Dr. Kalyan Bose',
      specialty: 'general',
      qualification: 'MBBS, MD (General Medicine)',
      experienceYears: 20,
      rating: 4.9,
      reviewCount: 520,
      consultationFee: 500,
      videoFee: 400,
      chamberAddress: 'City Health Polyclinic, Shyambazar, Kolkata',
      hospitalAffiliation: 'Medical College & Hospital Kolkata',
      about: 'Senior Consultant Physician with 20+ years treating viral fevers, seasonal infections, dengue, thyroid disorders, and routine preventive health checks.',
      availableDays: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
      availableSlots: ['09:00 AM', '11:00 AM', '05:00 PM', '07:30 PM'],
    },
  ];

  for (const doc of doctorsList) {
    let existing = await dataSource.getRepository(Doctor).findOne({ where: { name: doc.name } });
    if (!existing) {
      const createdDoc = dataSource.getRepository(Doctor).create(doc as any);
      await dataSource.getRepository(Doctor).save(createdDoc);
    }
  }

  // ==================== 6. PREVENTIVE HEALTH PACKAGES ====================
  console.log('Seeding health checkup packages...');
  const packages = [
    {
      title: 'Full Body Wellness Screening',
      slug: 'full-body-wellness',
      category: 'full_body',
      price: 1499,
      originalPrice: 2999,
      discountPercentage: 50,
      parametersCount: 65,
      fastingRequired: true,
      fastingHours: 10,
      reportHours: 24,
      sampleType: 'Blood & Urine',
      tag: 'Most Popular',
      description: 'Comprehensive annual full body screening assessing liver function, kidney health, complete blood counts (CBC), lipid markers, thyroid (TSH), and fasting blood glucose.',
      parametersList: [
        'Complete Hemogram (24 Tests)',
        'Liver Function Test (11 Tests)',
        'Kidney Function Test (8 Tests)',
        'Lipid Profile for Heart (9 Tests)',
        'Fasting Blood Glucose',
        'HbA1c Glycated Hemoglobin',
        'Thyroid Stimulating Hormone (TSH)',
        'Urine Routine & Microscopic (10 Tests)',
      ],
    },
    {
      title: 'Comprehensive Cardiac Health Panel',
      slug: 'comprehensive-cardiac-panel',
      category: 'cardiac',
      price: 1899,
      originalPrice: 3499,
      discountPercentage: 45,
      parametersCount: 42,
      fastingRequired: true,
      fastingHours: 12,
      reportHours: 24,
      sampleType: 'Blood',
      tag: 'Heart Care',
      description: 'Advanced cardiovascular health evaluation analyzing high-sensitivity C-reactive protein (hs-CRP), homocysteine, apolipoproteins, total cholesterol, LDL, HDL, and triglycerides.',
      parametersList: [
        'High-Sensitivity C-Reactive Protein (hs-CRP)',
        'Homocysteine Cardiac Risk Factor',
        'Lipid Profile Extended (Cholesterol, LDL, HDL, VLDL)',
        'Apolipoprotein A1 & B Ratio',
        'Serum Electrolytes (Sodium, Potassium, Chloride)',
        'Cardiac Risk Index & Atherogenic Index',
      ],
    },
    {
      title: 'Advanced Diabetes Care Screening',
      slug: 'advanced-diabetes-care',
      category: 'diabetes',
      price: 899,
      originalPrice: 1699,
      discountPercentage: 47,
      parametersCount: 28,
      fastingRequired: true,
      fastingHours: 10,
      reportHours: 12,
      sampleType: 'Blood & Urine',
      tag: 'Diabetes Control',
      description: 'Targeted panel to track blood sugar regulation, average 3-month HbA1c control, urine microalbuminuria to check early diabetic kidney impact, and lipid health.',
      parametersList: [
        'Fasting Plasma Blood Glucose',
        'Post-Prandial (PP) Glucose',
        'HbA1c Glycosylated Hemoglobin',
        'Estimated Average Glucose (eAG)',
        'Urine Microalbumin to Creatinine Ratio',
        'Serum Creatinine & eGFR Kidney Filtration',
      ],
    },
    {
      title: 'Senior Citizen Complete Care (60+ Yrs)',
      slug: 'senior-citizen-complete-care',
      category: 'senior',
      price: 2199,
      originalPrice: 4200,
      discountPercentage: 48,
      parametersCount: 78,
      fastingRequired: true,
      fastingHours: 10,
      reportHours: 24,
      sampleType: 'Blood & Urine',
      tag: 'Senior Health',
      description: 'Tailored specifically for elders with bone mineral markers (Vitamin D3, Calcium, Phosphorus), Vitamin B12, rheumatoid arthritis screening, uric acid, and vital organs.',
      parametersList: [
        'Vitamin D3 (25-Hydroxy)',
        'Vitamin B12 Cyanocobalamin',
        'Serum Calcium & Ionic Calcium',
        'Uric Acid (Gout Arthritis)',
        'Rheumatoid Factor (RA Quantitative)',
        'Complete Liver & Kidney Profiles',
        'Full Hemogram with ESR',
      ],
    },
    {
      title: "Women's Wellness & Hormonal Balance",
      slug: 'womens-wellness-hormonal',
      category: 'women',
      price: 1799,
      originalPrice: 3200,
      discountPercentage: 44,
      parametersCount: 52,
      fastingRequired: true,
      fastingHours: 10,
      reportHours: 24,
      sampleType: 'Blood',
      tag: 'Women Health',
      description: 'Dedicated women screening panel checking anemia profiles (Iron, Ferritin, TIBC), full Thyroid Profile (T3, T4, TSH), Calcium, Vitamin D, and metabolic wellness.',
      parametersList: [
        'Complete Iron Profile (Serum Iron, Ferritin, TIBC)',
        'Complete Thyroid Profile (Total T3, Total T4, TSH)',
        'Calcium & Phosphorus',
        'Hemoglobin & Red Blood Cell Indices',
        'Fasting Blood Sugar & Lipid Health',
        'Liver Function & Kidney Markers',
      ],
    },
    {
      title: 'Liver & Kidney Vital Function Panel',
      slug: 'liver-kidney-vital-panel',
      category: 'vital_organs',
      price: 999,
      originalPrice: 1800,
      discountPercentage: 45,
      parametersCount: 30,
      fastingRequired: false,
      fastingHours: 0,
      reportHours: 12,
      sampleType: 'Blood & Urine',
      tag: 'Vital Organs',
      description: 'Specialized screening assessing SGOT, SGPT, Bilirubin, Albumin, Blood Urea Nitrogen (BUN), Serum Creatinine, Uric Acid, and Electrolytes.',
      parametersList: [
        'SGPT/ALT & SGOT/AST Enzymes',
        'Total, Direct & Indirect Bilirubin',
        'Total Protein, Albumin & Globulin A/G Ratio',
        'Blood Urea Nitrogen (BUN)',
        'Serum Creatinine with eGFR Rate',
        'Serum Uric Acid & Electrolytes',
      ],
    },
  ];

  for (const pkg of packages) {
    let existing = await dataSource.getRepository(HealthPackage).findOne({ where: { slug: pkg.slug } });
    if (!existing) {
      const createdPkg = dataSource.getRepository(HealthPackage).create(pkg as any);
      await dataSource.getRepository(HealthPackage).save(createdPkg);
    }
  }

  // ==================== 7. PHARMACY STORES ====================
  console.log('Seeding pharmacy stores...');
  const stores = [
    {
      name: 'M/S Maa Tara Pharmacy',
      licenseNumber: 'WB-KOL-2022-DL-88231',
      ownerName: 'Debashis Chatterjee',
      email: 'maatarapharmacy@gmail.com',
      phone: '+919830188231',
      address: '14/B, Bidhan Sarani, Shyambazar',
      city: 'Kolkata',
      state: 'West Bengal',
      pinCode: '700004',
      latitude: 22.6012,
      longitude: 88.3714,
      geolocation: { type: 'Point', coordinates: [88.3714, 22.6012] },
      rating: 4.8,
      commissionPercentage: 8.5,
      status: 'VERIFIED',
    },
    {
      name: 'Apollo Pharmacy Salt Lake',
      licenseNumber: 'WB-KOL-2021-DL-11045',
      ownerName: 'Apollo Hospitals Enterprise Ltd',
      email: 'saltlake.apollo@apollopharmacy.org',
      phone: '+919831100234',
      address: 'Block CA, Sector 1, Salt Lake City',
      city: 'Kolkata',
      state: 'West Bengal',
      pinCode: '700064',
      latitude: 22.5867,
      longitude: 88.4172,
      geolocation: { type: 'Point', coordinates: [88.4172, 22.5867] },
      rating: 4.9,
      commissionPercentage: 10.0,
      status: 'VERIFIED',
    },
    {
      name: 'Frank Ross Pharmacy Gariahat',
      licenseNumber: 'WB-KOL-2020-DL-44912',
      ownerName: 'Emami Frank Ross Ltd',
      email: 'gariahat@frankrosspharmacy.com',
      phone: '+919830244912',
      address: '28, Gariahat Road, South Kolkata',
      city: 'Kolkata',
      state: 'West Bengal',
      pinCode: '700019',
      latitude: 22.5194,
      longitude: 88.3653,
      geolocation: { type: 'Point', coordinates: [88.3653, 22.5194] },
      rating: 4.7,
      commissionPercentage: 9.0,
      status: 'VERIFIED',
    },
    {
      name: 'Dhanvantari MediPoint New Town',
      licenseNumber: 'WB-KOL-2023-DL-99120',
      ownerName: 'Dhanvantari Healthcare LLP',
      email: 'newtown@dhanvantarimedi.com',
      phone: '+919830599120',
      address: 'Action Area 1, Near Axis Mall, New Town',
      city: 'Kolkata',
      state: 'West Bengal',
      pinCode: '700156',
      latitude: 22.5831,
      longitude: 88.4682,
      geolocation: { type: 'Point', coordinates: [88.4682, 22.5831] },
      rating: 4.8,
      commissionPercentage: 9.5,
      status: 'VERIFIED',
    },
  ];

  const storeEntities: Store[] = [];
  const merchantSeedUser = await dataSource.getRepository(User).findOne({
    where: { emailHash: crypto.createHash('sha256').update('merchant@medihealth.co.in').digest('hex') },
  });
  for (let sIdx = 0; sIdx < stores.length; sIdx++) {
    const st = stores[sIdx];
    let existing = await dataSource.getRepository(Store).findOne({ where: { licenseNumber: st.licenseNumber } });
    if (!existing) {
      const createdStore = dataSource.getRepository(Store).create({
        ...(st as any),
        ownerUserId: sIdx === 0 && merchantSeedUser ? merchantSeedUser.id : null,
      }) as unknown as Store;
      existing = await dataSource.getRepository(Store).save(createdStore);
    } else if (sIdx === 0 && merchantSeedUser && !existing.ownerUserId) {
      existing.ownerUserId = merchantSeedUser.id;
      existing = await dataSource.getRepository(Store).save(existing);
    }
    storeEntities.push(existing);
  }

  // ==================== 8. BRANDS, COMPOSITIONS & MEDICINES ====================
  console.log('Seeding medicines & catalog...');
  const brandMicro = await getOrCreate(dataSource.getRepository(Brand), { name: 'Micro Labs Ltd', description: 'Micro Labs' });
  const brandSun = await getOrCreate(dataSource.getRepository(Brand), { name: 'Sun Pharma Ltd', description: 'Sun Pharmaceutical Industries' });
  const brandCipla = await getOrCreate(dataSource.getRepository(Brand), { name: 'Cipla Ltd', description: 'Cipla Healthcare' });
  const brandAlkem = await getOrCreate(dataSource.getRepository(Brand), { name: 'Alkem Laboratories', description: 'Alkem Labs' });

  const compPCM = await getOrCreate(dataSource.getRepository(Composition), { name: 'Paracetamol 650mg' });
  const compPan = await getOrCreate(dataSource.getRepository(Composition), { name: 'Pantoprazole 40mg + Domperidone 30mg' });
  const compTelma = await getOrCreate(dataSource.getRepository(Composition), { name: 'Telmisartan 40mg' });
  const compAzithro = await getOrCreate(dataSource.getRepository(Composition), { name: 'Azithromycin 500mg' });
  const compMontair = await getOrCreate(dataSource.getRepository(Composition), { name: 'Montelukast 10mg + Levocetirizine 5mg' });

  const schedH = await getOrCreate(dataSource.getRepository(DrugSchedule), { name: 'Schedule H', restrictionRules: 'Prescription required by law.' });
  const schedOTC = await getOrCreate(dataSource.getRepository(DrugSchedule), { name: 'Schedule OTC', restrictionRules: 'Over the counter medication.' });

  const medicinesList = [
    {
      name: 'Dolo 650mg Tablet',
      brand: brandMicro,
      composition: compPCM,
      drugSchedule: schedOTC,
      form: 'Tablet',
      packingSize: '15 Tablets per strip',
      description: 'Dolo 650 is a fever reducer and mild-to-moderate pain reliever containing 650mg Paracetamol.',
      storageCondition: 'Store below 25°C in a dry place.',
      isPrescriptionRequired: false,
      isColdChainRequired: false,
      mrp: 33.6,
      salePrice: 30.0,
      margCode: 'DOLO650',
      imageUrl: '/assets/images/medicines/dolo-650.png',
    },
    {
      name: 'Pan-D Capsule',
      brand: brandAlkem,
      composition: compPan,
      drugSchedule: schedH,
      form: 'Capsule',
      packingSize: '15 Capsules per strip',
      description: 'Pan-D combines Pantoprazole and Domperidone to provide relief from acidity, heartburn, and GERD symptoms.',
      storageCondition: 'Store below 30°C.',
      isPrescriptionRequired: true,
      isColdChainRequired: false,
      mrp: 198.0,
      salePrice: 168.0,
      margCode: 'PANDCAP',
      imageUrl: '/assets/images/medicines/pan-d.png',
    },
    {
      name: 'Telma 40mg Tablet',
      brand: brandSun,
      composition: compTelma,
      drugSchedule: schedH,
      form: 'Tablet',
      packingSize: '30 Tablets per strip',
      description: 'Telma 40 contains Telmisartan, an angiotensin receptor blocker used for hypertension and heart health protection.',
      storageCondition: 'Store in a cool dry place.',
      isPrescriptionRequired: true,
      isColdChainRequired: false,
      mrp: 265.0,
      salePrice: 225.0,
      margCode: 'TELMA40',
      imageUrl: '/assets/images/medicines/telma-40.png',
    },
    {
      name: 'Azithral 500mg Tablet',
      brand: brandSun,
      composition: compAzithro,
      drugSchedule: schedH,
      form: 'Tablet',
      packingSize: '5 Tablets per strip',
      description: 'Azithral 500 contains Azithromycin, an antibiotic used to treat respiratory, throat, ear, and skin bacterial infections.',
      storageCondition: 'Store below 25°C.',
      isPrescriptionRequired: true,
      isColdChainRequired: false,
      mrp: 135.0,
      salePrice: 115.0,
      margCode: 'AZITH500',
      imageUrl: '/assets/images/medicines/azithral-500.png',
    },
    {
      name: 'Montair-LC Tablet',
      brand: brandCipla,
      composition: compMontair,
      drugSchedule: schedH,
      form: 'Tablet',
      packingSize: '10 Tablets per strip',
      description: 'Montair-LC combines Montelukast and Levocetirizine for effective relief from allergic rhinitis, sneezing, and runny nose.',
      storageCondition: 'Store below 30°C away from moisture.',
      isPrescriptionRequired: true,
      isColdChainRequired: false,
      mrp: 185.0,
      salePrice: 155.0,
      margCode: 'MONTAIRLC',
      imageUrl: '/assets/images/medicines/montair-lc.png',
    },
  ];

  const primaryStore = storeEntities[0];

  for (const item of medicinesList) {
    let med = await dataSource.getRepository(Medicine).findOne({ where: { name: item.name } });
    if (!med) {
      med = dataSource.getRepository(Medicine).create({
        name: item.name,
        brand: item.brand,
        composition: item.composition,
        drugSchedule: item.drugSchedule,
        form: item.form,
        packingSize: item.packingSize,
        description: item.description,
        storageCondition: item.storageCondition,
        isPrescriptionRequired: item.isPrescriptionRequired,
        isColdChainRequired: item.isColdChainRequired,
        status: 'ACTIVE',
      });
      med = await dataSource.getRepository(Medicine).save(med);
    }

    const existingImg = await dataSource.getRepository(MedicineImage).findOne({
      where: { medicine: { id: med.id }, isPrimary: true },
    });
    if (!existingImg && item.imageUrl) {
      await dataSource.getRepository(MedicineImage).save(
        dataSource.getRepository(MedicineImage).create({
          medicine: med,
          imageUrl: item.imageUrl,
          isPrimary: true,
        }),
      );
    }

    for (const storeTarget of storeEntities.slice(0, 3)) {
      let inv = await dataSource.getRepository(StoreInventory).findOne({
        where: { store: { id: storeTarget.id }, medicine: { id: med.id } },
      });
      if (!inv) {
        inv = dataSource.getRepository(StoreInventory).create({
          store: storeTarget,
          medicine: med,
          margItemCode: item.margCode,
          rackLocation: 'RACK-A-04',
          stockQty: 150,
          mrp: item.mrp,
          salePrice: item.salePrice,
          isAvailable: true,
        });
        inv = await dataSource.getRepository(StoreInventory).save(inv);

        const batch = dataSource.getRepository(InventoryBatch).create({
          storeInventory: inv,
          batchNumber: `BT2026${Math.floor(1000 + Math.random() * 9000)}`,
          expiryDate: new Date('2028-12-31'),
          stockQty: 150,
          status: 'AVAILABLE',
        });
        await dataSource.getRepository(InventoryBatch).save(batch);
      }
    }
  }

  // ==================== 9. UPDATE SEEDED DOCTORS WITH WB LOCATIONS ====================
  const seededDocs = await dataSource.getRepository(Doctor).find();
  const wbCoords = [
    { city: 'Kolkata', district: 'Kolkata', lat: 22.5726, lng: 88.3639 },
    { city: 'Salt Lake', district: 'North 24 Parganas', lat: 22.5867, lng: 88.4172 },
    { city: 'Howrah', district: 'Howrah', lat: 22.5958, lng: 88.2636 },
    { city: 'Behala', district: 'South 24 Parganas', lat: 22.4981, lng: 88.3112 },
    { city: 'Siliguri', district: 'Darjeeling', lat: 26.7271, lng: 88.3953 },
    { city: 'Durgapur', district: 'Paschim Bardhaman', lat: 23.5204, lng: 87.3119 },
  ];
  for (let i = 0; i < seededDocs.length; i++) {
    const d = seededDocs[i];
    const coord = wbCoords[i % wbCoords.length];
    if (!d.avatarUrl) {
      const isFemale = /(Snigdha|Sharmistha|Payel|Priyanka|Ananya|Riya|Sohini)/i.test(d.name);
      d.avatarUrl = isFemale ? '/assets/images/doctors/doctor-female.png' : '/assets/images/doctors/doctor-male.png';
      await dataSource.getRepository(Doctor).save(d);
    }
    if (!d.latitude || !d.city) {
      d.city = coord.city;
      d.district = coord.district;
      d.state = 'West Bengal';
      d.latitude = coord.lat;
      d.longitude = coord.lng;
      d.approvalStatus = 'APPROVED';
      d.affiliatedHospitals = d.hospitalAffiliation ? [d.hospitalAffiliation] : ['Kolkata Medical Hub'];
      d.practiceLocations = [{ name: d.chamberAddress, city: coord.city, district: coord.district, address: d.chamberAddress, latitude: coord.lat, longitude: coord.lng }];
      await dataSource.getRepository(Doctor).save(d);
    }
  }

  // ==================== 10. AMBULANCE OWNERS ====================
  console.log('Seeding ambulance providers...');
  const ambulances = [
    { ownerName: 'Subrata Dey', phone: '+919830011221', licenseNumber: 'WB-AMB-2024-001', vehicleNumber: 'WB-02-AL-4411', vehicleType: 'ICU' as const, city: 'Kolkata', district: 'Kolkata', address: 'Park Circus, Kolkata', latitude: 22.5431, longitude: 88.3652 },
    { ownerName: 'Bikash Mandal', phone: '+919830011222', licenseNumber: 'WB-AMB-2024-002', vehicleNumber: 'WB-04-OX-7788', vehicleType: 'OXYGEN' as const, city: 'Salt Lake', district: 'North 24 Parganas', address: 'Sector V, Salt Lake', latitude: 22.5735, longitude: 88.4331 },
    { ownerName: 'Ramesh Ghosh', phone: '+919830011223', licenseNumber: 'WB-AMB-2024-003', vehicleNumber: 'WB-12-BL-2299', vehicleType: 'ALS' as const, city: 'Howrah', district: 'Howrah', address: 'Shibpur, Howrah', latitude: 22.5675, lng: 88.3164, longitude: 88.3164 },
  ];
  for (const amb of ambulances) {
    const exists = await dataSource.getRepository(AmbulanceProvider).findOne({ where: { licenseNumber: amb.licenseNumber } });
    if (!exists) {
      await dataSource.getRepository(AmbulanceProvider).save(dataSource.getRepository(AmbulanceProvider).create(amb));
    }
  }

  // ==================== 11. PATHOLOGY LABS & 30-40% DISCOUNTED RATES ====================
  console.log('Seeding pathology labs and software rates...');
  const labsData = [
    { name: 'Suraksha Diagnostics Lab', licenseNumber: 'WB-LAB-001', phone: '+919831011001', address: 'Salt Lake, Kolkata', city: 'Kolkata', softwareName: 'LabSmart API', discount: 35 },
    { name: 'Dr. Lal PathLabs Partner', licenseNumber: 'WB-LAB-002', phone: '+919831011002', address: 'Gariahat, Kolkata', city: 'Kolkata', softwareName: 'CrelioHealth API', discount: 30 },
    { name: 'Apollo Diagnostics Centre', licenseNumber: 'WB-LAB-003', phone: '+919831011003', address: 'Shyambazar, Kolkata', city: 'Kolkata', softwareName: 'MedLims Sync', discount: 40 },
    { name: 'Peerless Reference Lab', licenseNumber: 'WB-LAB-004', phone: '+919831011004', address: 'Panchasayar, Kolkata', city: 'Kolkata', softwareName: 'LabPro ERP', discount: 35 },
    { name: 'Medica Pathology Hub', licenseNumber: 'WB-LAB-005', phone: '+919831011005', address: 'Mukundapur, Kolkata', city: 'Kolkata', softwareName: 'BioLims API', discount: 38 },
  ];
  const sampleBloodTests = [
    { testCode: 'CBC', testName: 'Complete Blood Count (CBC)', base: 450 },
    { testCode: 'FBS', testName: 'Fasting Blood Sugar', base: 180 },
    { testCode: 'LIPID', testName: 'Lipid Profile', base: 850 },
    { testCode: 'TSH', testName: 'Thyroid Profile (TSH)', base: 650 },
    { testCode: 'HBA1C', testName: 'HbA1c Glycated Hemoglobin', base: 600 },
  ];
  for (let idx = 0; idx < labsData.length; idx++) {
    const ld = labsData[idx];
    let lab = await dataSource.getRepository(PathologyLab).findOne({ where: { licenseNumber: ld.licenseNumber } });
    if (!lab) {
      lab = await dataSource.getRepository(PathologyLab).save(
        dataSource.getRepository(PathologyLab).create({
          name: ld.name,
          licenseNumber: ld.licenseNumber,
          phone: ld.phone,
          address: ld.address,
          city: ld.city,
          state: 'West Bengal',
          softwareName: ld.softwareName,
          discountMinPercent: 30,
          discountMaxPercent: 40,
          latitude: 22.5726 + idx * 0.01,
          longitude: 88.3639 + idx * 0.01,
        }),
      );
      for (const st of sampleBloodTests) {
        const orig = st.base + idx * 30;
        const discountedRate = Number((orig * (1 - ld.discount / 100)).toFixed(2));
        await dataSource.getRepository(LabTestRate).save(
          dataSource.getRepository(LabTestRate).create({
            lab,
            testCode: st.testCode,
            testName: st.testName,
            originalRate: orig,
            discountPercent: ld.discount,
            discountedRate,
          }),
        );
      }
    }
  }

  // ==================== 12. DIAGNOSTIC CENTERS, HOSPITALS & NURSING HOMES (20% DISCOUNT) ====================
  console.log('Seeding diagnostic centers, hospitals & nursing homes...');
  const centersData = [
    { name: 'CMRI Diagnostic & Imaging Wing', facilityType: 'HOSPITAL' as const, licenseNumber: 'WB-DIAG-001', phone: '+919831022001', address: 'Diamond Harbour Rd, Kolkata', city: 'Kolkata', softwareType: 'HIS Connect' },
    { name: 'Eko X-Ray & Imaging Institute', facilityType: 'DIAGNOSTIC_CENTER' as const, licenseNumber: 'WB-DIAG-002', phone: '+919831022002', address: 'Jawaharlal Nehru Rd, Kolkata', city: 'Kolkata', softwareType: 'MedRIS API' },
    { name: 'Belle Vue Nursing Home Diagnostics', facilityType: 'NURSING_HOME' as const, licenseNumber: 'WB-DIAG-003', phone: '+919831022003', address: 'Loudon Street, Kolkata', city: 'Kolkata', softwareType: 'CareHIS API' },
  ];
  const diagTestsList = [
    { testName: 'MRI Brain Scan', category: 'RADIOLOGY', originalRate: 6500 },
    { testName: 'CT Scan Chest (HRCT)', category: 'RADIOLOGY', originalRate: 4200 },
    { testName: 'USG Whole Abdomen', category: 'IMAGING', originalRate: 1600 },
    { testName: 'Digital Chest X-Ray', category: 'RADIOLOGY', originalRate: 550 },
    { testName: '2D Echocardiography (Echo)', category: 'CARDIOLOGY', originalRate: 2200 },
  ];
  for (const cd of centersData) {
    let center = await dataSource.getRepository(DiagnosticCenter).findOne({ where: { licenseNumber: cd.licenseNumber } });
    if (!center) {
      center = await dataSource.getRepository(DiagnosticCenter).save(
        dataSource.getRepository(DiagnosticCenter).create({ ...cd, state: 'West Bengal', latitude: 22.55, longitude: 88.35 }),
      );
      for (const dt of diagTestsList) {
        await dataSource.getRepository(DiagnosticTest).save(
          dataSource.getRepository(DiagnosticTest).create({
            center,
            testName: dt.testName,
            category: dt.category,
            originalRate: dt.originalRate,
            discountPercent: 20,
            discountedRate: Number((dt.originalRate * 0.8).toFixed(2)),
          }),
        );
      }
    }
  }

  // ==================== 13. PHYSIOTHERAPISTS, NURSES & PHARMACISTS ====================
  console.log('Seeding physiotherapists, nurses, and pharmacists...');
  const careProviders = [
    { providerType: 'PHYSIOTHERAPIST' as const, name: 'Dr. Arnab Mukherjee (PT)', phone: '+919830133001', qualifications: 'BPT, MPT (Orthopedics)', feeAmount: 600, feePeriod: 'PER_VISIT' as const, address: 'Ballygunge, Kolkata', city: 'Kolkata', latitude: 22.528, longitude: 88.3659, photoUrl: '/assets/images/providers/physio.png' },
    { providerType: 'PHYSIOTHERAPIST' as const, name: 'Dr. Sohini Banerjee (PT)', phone: '+919830133002', qualifications: 'BPT, Neuro Rehab Specialist', feeAmount: 700, feePeriod: 'PER_VISIT' as const, address: 'Salt Lake Sector 2, Kolkata', city: 'Salt Lake', latitude: 22.586, longitude: 88.417, photoUrl: '/assets/images/providers/physio.png' },
    { providerType: 'NURSE' as const, name: 'Ananya Das (Staff Nurse)', phone: '+919830144001', qualifications: 'GNM Nursing, ICU Trained', feeAmount: 1200, feePeriod: 'PER_DAY' as const, address: 'Behala, Kolkata', city: 'Kolkata', latitude: 22.498, longitude: 88.311, photoUrl: '/assets/images/providers/nurse.png' },
    { providerType: 'NURSE' as const, name: 'Riya Chatterjee (B.Sc. Nursing)', phone: '+919830144002', qualifications: 'B.Sc. Nursing (WBUHS)', feeAmount: 1500, feePeriod: 'PER_DAY' as const, address: 'Kasba, Kolkata', city: 'Kolkata', latitude: 22.517, longitude: 88.387, photoUrl: '/assets/images/providers/nurse.png' },
    { providerType: 'PHARMACIST' as const, name: 'Suman Kar (Registered Pharmacist)', phone: '+919830155001', qualifications: 'B.Pharm, WBPC Reg #44120', licenseNumber: 'WBPC-44120', feeAmount: 65000, feePeriod: 'PER_YEAR' as const, advanceMin: 2000, advanceMax: 3000, address: 'Shyambazar, Kolkata', city: 'Kolkata', latitude: 22.601, longitude: 88.371, photoUrl: '/assets/images/providers/pharmacist.png' },
    { providerType: 'PHARMACIST' as const, name: 'Tapan Roy (Senior Pharmacist)', phone: '+919830155002', qualifications: 'D.Pharm, WBPC Reg #38910', licenseNumber: 'WBPC-38910', feeAmount: 70000, feePeriod: 'PER_YEAR' as const, advanceMin: 2000, advanceMax: 3000, address: 'Howrah Maidan, Howrah', city: 'Howrah', latitude: 22.583, longitude: 88.329, photoUrl: '/assets/images/providers/pharmacist.png' },
  ];
  for (const cp of careProviders) {
    const exists = await dataSource.getRepository(ServiceProvider).findOne({
      where: { phone: cp.phone, providerType: cp.providerType },
    });
    if (!exists) {
      await dataSource.getRepository(ServiceProvider).save(
        dataSource.getRepository(ServiceProvider).create({ ...cp, state: 'West Bengal', isAvailable: true, isActive: true }),
      );
    }
  }

  console.log('✅ Database seeded completely! All West Bengal pharmacies, doctors, ambulances, labs, diagnostics, physiotherapists, nurses, and pharmacists are active.');
  await app.close();
}

async function getOrCreate<T extends object>(repo: Repository<T>, findCriteria: any): Promise<T> {
  let item = await repo.findOne({ where: findCriteria });
  if (!item) {
    const created = repo.create(findCriteria) as any;
    item = await repo.save(created);
  }
  return item as T;
}

bootstrap().catch((err) => {
  console.error('Seeding execution failed:', err);
  process.exit(1);
});
