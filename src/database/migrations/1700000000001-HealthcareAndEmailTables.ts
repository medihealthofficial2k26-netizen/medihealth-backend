import { MigrationInterface, QueryRunner } from 'typeorm';

export class HealthcareAndEmailTables1700000000001 implements MigrationInterface {
  name = 'HealthcareAndEmailTables1700000000001';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS doctors (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        name VARCHAR(100) NOT NULL,
        specialty VARCHAR(50) NOT NULL,
        qualification VARCHAR(100) NOT NULL,
        experience_years INTEGER NOT NULL DEFAULT 5,
        rating DECIMAL(2,1) DEFAULT 4.8,
        review_count INTEGER DEFAULT 120,
        consultation_fee DECIMAL(10,2) NOT NULL,
        video_fee DECIMAL(10,2) NOT NULL,
        chamber_address TEXT,
        hospital_affiliation VARCHAR(150),
        about TEXT,
        available_days JSONB DEFAULT '["Monday","Wednesday","Friday","Saturday"]',
        available_slots JSONB DEFAULT '["10:00 AM","11:30 AM","04:00 PM","06:30 PM"]',
        avatar_url TEXT,
        is_verified BOOLEAN DEFAULT TRUE,
        is_active BOOLEAN DEFAULT TRUE,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS doctor_appointments (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID REFERENCES users(id) ON DELETE SET NULL,
        doctor_id UUID REFERENCES doctors(id) ON DELETE CASCADE,
        patient_name VARCHAR(100) NOT NULL,
        patient_phone VARCHAR(20) NOT NULL,
        patient_age INTEGER,
        patient_gender VARCHAR(10),
        appointment_type VARCHAR(20) NOT NULL DEFAULT 'CHAMBER',
        appointment_date DATE NOT NULL,
        appointment_time VARCHAR(30) NOT NULL,
        fee DECIMAL(10,2) NOT NULL,
        payment_status VARCHAR(20) DEFAULT 'PENDING',
        status VARCHAR(20) DEFAULT 'CONFIRMED',
        video_meeting_link TEXT,
        prescription_notes TEXT,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS health_packages (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        title VARCHAR(150) NOT NULL,
        slug VARCHAR(100) UNIQUE NOT NULL,
        category VARCHAR(50) NOT NULL,
        price DECIMAL(10,2) NOT NULL,
        original_price DECIMAL(10,2) NOT NULL,
        discount_percentage INTEGER NOT NULL DEFAULT 0,
        parameters_count INTEGER NOT NULL DEFAULT 10,
        fasting_required BOOLEAN DEFAULT FALSE,
        fasting_hours INTEGER DEFAULT 0,
        report_hours INTEGER DEFAULT 24,
        sample_type VARCHAR(50) DEFAULT 'Blood & Urine',
        tag VARCHAR(50),
        description TEXT,
        parameters_list JSONB DEFAULT '[]',
        is_active BOOLEAN DEFAULT TRUE,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS health_package_bookings (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID REFERENCES users(id) ON DELETE SET NULL,
        package_id UUID REFERENCES health_packages(id) ON DELETE CASCADE,
        patient_name VARCHAR(100) NOT NULL,
        patient_phone VARCHAR(20) NOT NULL,
        patient_age INTEGER,
        patient_gender VARCHAR(10),
        collection_address TEXT NOT NULL,
        collection_date DATE NOT NULL,
        collection_time_slot VARCHAR(30) NOT NULL,
        total_amount DECIMAL(10,2) NOT NULL,
        payment_status VARCHAR(20) DEFAULT 'PENDING',
        booking_status VARCHAR(30) DEFAULT 'BOOKED',
        report_url TEXT,
        phlebotomist_name VARCHAR(100),
        phlebotomist_phone VARCHAR(20),
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS emergency_requests (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID REFERENCES users(id) ON DELETE SET NULL,
        request_type VARCHAR(30) NOT NULL,
        contact_phone VARCHAR(20) NOT NULL,
        patient_name VARCHAR(100),
        location_address TEXT NOT NULL,
        latitude DECIMAL(9,6),
        longitude DECIMAL(9,6),
        condition_notes TEXT,
        status VARCHAR(30) DEFAULT 'DISPATCHED',
        ambulance_number VARCHAR(50),
        driver_phone VARCHAR(20),
        driver_name VARCHAR(100),
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS contact_messages (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        name VARCHAR(100) NOT NULL,
        email VARCHAR(100) NOT NULL,
        phone VARCHAR(20),
        subject VARCHAR(200),
        message TEXT NOT NULL,
        status VARCHAR(20) DEFAULT 'UNREAD',
        reply_notes TEXT,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS email_logs (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        recipient VARCHAR(150) NOT NULL,
        subject VARCHAR(255) NOT NULL,
        body_html TEXT,
        body_text TEXT,
        status VARCHAR(20) DEFAULT 'SENT',
        provider VARCHAR(30) DEFAULT 'MOCK',
        error_message TEXT,
        sent_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // Indexes
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS idx_doctors_specialty ON doctors(specialty);`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS idx_doctors_is_active ON doctors(is_active);`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS idx_doctor_appointments_user_id ON doctor_appointments(user_id);`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS idx_health_packages_slug ON health_packages(slug);`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS idx_health_package_bookings_user_id ON health_package_bookings(user_id);`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS idx_emergency_requests_user_id ON emergency_requests(user_id);`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS idx_email_logs_recipient ON email_logs(recipient);`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS email_logs;`);
    await queryRunner.query(`DROP TABLE IF EXISTS contact_messages;`);
    await queryRunner.query(`DROP TABLE IF EXISTS emergency_requests;`);
    await queryRunner.query(`DROP TABLE IF EXISTS health_package_bookings;`);
    await queryRunner.query(`DROP TABLE IF EXISTS health_packages;`);
    await queryRunner.query(`DROP TABLE IF EXISTS doctor_appointments;`);
    await queryRunner.query(`DROP TABLE IF EXISTS doctors;`);
  }
}
