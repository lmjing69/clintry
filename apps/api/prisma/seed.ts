import { PrismaClient, Role, UserStatus, AvailabilityExceptionType } from '@prisma/client';
import * as argon2 from 'argon2';

const prisma = new PrismaClient();

async function hashPassword(password: string): Promise<string> {
  return argon2.hash(password, {
    type: argon2.argon2id,
    memoryCost: 65536,
    timeCost: 3,
    parallelism: 4,
  });
}

async function main() {
  console.log('🌱 Seeding Clintry database...');

  // Clean existing data in reverse-dependency order
  await prisma.auditLog.deleteMany();
  await prisma.availabilityException.deleteMany();
  await prisma.availabilityRule.deleteMany();
  await prisma.doctorDepartment.deleteMany();
  await prisma.doctorProfile.deleteMany();
  await prisma.patientProfile.deleteMany();
  await prisma.department.deleteMany();
  await prisma.refreshToken.deleteMany();
  await prisma.consent.deleteMany();
  await prisma.user.deleteMany();

  console.log('✓ Cleaned existing tables');

  // 1. Create Staff Users
  const adminPassword = await hashPassword('AdminPassword123!@#');
  const receptionistPassword = await hashPassword('ReceptionPassword123!@#');
  const doctorPassword = await hashPassword('DoctorPassword123!@#');
  const patientPassword = await hashPassword('PatientPassword123!@#');

  const admin = await prisma.user.create({
    data: {
      name: 'System Admin',
      email: 'admin@clintry.test',
      phoneE164: '+919876543210',
      passwordHash: adminPassword,
      role: Role.ADMIN,
      status: UserStatus.ACTIVE,
      mfaEnabled: true,
      mfaSecret: 'JBSWY3DPEHPK3PXP', // Dummy base32 secret
    },
  });

  const receptionist = await prisma.user.create({
    data: {
      name: 'FrontDesk Receptionist',
      email: 'receptionist@clintry.test',
      phoneE164: '+919876543211',
      passwordHash: receptionistPassword,
      role: Role.RECEPTIONIST,
      status: UserStatus.ACTIVE,
      mfaEnabled: true,
      mfaSecret: 'JBSWY3DPEHPK3PXP',
    },
  });

  console.log('✓ Created Admin & Receptionist users');

  // 2. Create Departments
  const deptGen = await prisma.department.create({
    data: {
      name: 'General Medicine',
      code: 'GEN',
      description: 'Primary healthcare, routine physicals, and chronic disease management.',
    },
  });

  const deptCard = await prisma.department.create({
    data: {
      name: 'Cardiology',
      code: 'CARD',
      description: 'Heart health, ECGs, cardiovascular diagnosis, and therapy.',
    },
  });

  const deptPed = await prisma.department.create({
    data: {
      name: 'Pediatrics',
      code: 'PED',
      description: 'Child and adolescent healthcare and immunizations.',
    },
  });

  const deptDerm = await prisma.department.create({
    data: {
      name: 'Dermatology',
      code: 'DERM',
      description: 'Skin, hair, and nail diagnosis and treatment.',
    },
  });

  console.log('✓ Created 4 Departments');

  // 3. Create Doctors
  const doctorUser1 = await prisma.user.create({
    data: {
      name: 'Dr. Sarah Jenkins',
      email: 'dr.sarah@clintry.test',
      phoneE164: '+919876543212',
      passwordHash: doctorPassword,
      role: Role.DOCTOR,
      status: UserStatus.ACTIVE,
      mfaEnabled: true,
      mfaSecret: 'JBSWY3DPEHPK3PXP',
    },
  });

  const docProfile1 = await prisma.doctorProfile.create({
    data: {
      userId: doctorUser1.id,
      registrationNumber: 'REG-10001',
      qualifications: 'MBBS, MD (Cardiology)',
      specialisation: 'Interventional Cardiology',
      bio: 'Senior cardiologist with over 12 years of clinical experience in tertiary healthcare.',
      defaultConsultationMinutes: 20,
      consultationFee: 800.00,
      doctorDepartments: {
        create: [
          { departmentId: deptCard.id, isPrimary: true },
          { departmentId: deptGen.id, isPrimary: false },
        ],
      },
    },
  });

  const doctorUser2 = await prisma.user.create({
    data: {
      name: 'Dr. Rajesh Kumar',
      email: 'dr.rajesh@clintry.test',
      phoneE164: '+919876543213',
      passwordHash: doctorPassword,
      role: Role.DOCTOR,
      status: UserStatus.ACTIVE,
      mfaEnabled: true,
      mfaSecret: 'JBSWY3DPEHPK3PXP',
    },
  });

  const docProfile2 = await prisma.doctorProfile.create({
    data: {
      userId: doctorUser2.id,
      registrationNumber: 'REG-10002',
      qualifications: 'MBBS, DNB (Internal Medicine)',
      specialisation: 'General Physician & Preventive Medicine',
      bio: 'Expert general physician focused on preventive care and lifestyle medicine.',
      defaultConsultationMinutes: 15,
      consultationFee: 500.00,
      doctorDepartments: {
        create: [{ departmentId: deptGen.id, isPrimary: true }],
      },
    },
  });

  console.log('✓ Created 2 Doctor Profiles with department links');

  // 4. Create Availability Rules & Exceptions
  const today = new Date();
  const effectiveFrom = new Date(today.getFullYear(), 0, 1); // Jan 1 of current year

  // Dr. Sarah: Mon (1), Wed (3), Fri (5) 09:00 - 13:00 (20-min slots)
  for (const dayOfWeek of [1, 3, 5]) {
    await prisma.availabilityRule.create({
      data: {
        doctorProfileId: docProfile1.id,
        dayOfWeek,
        startTime: '09:00',
        endTime: '13:00',
        slotMinutes: 20,
        effectiveFrom,
      },
    });

    await prisma.availabilityRule.create({
      data: {
        doctorProfileId: docProfile1.id,
        dayOfWeek,
        startTime: '14:00',
        endTime: '17:00',
        slotMinutes: 20,
        effectiveFrom,
      },
    });
  }

  // Dr. Rajesh: Mon-Sat (1 to 6) 08:30 - 14:00 (15-min slots)
  for (let dayOfWeek = 1; dayOfWeek <= 6; dayOfWeek++) {
    await prisma.availabilityRule.create({
      data: {
        doctorProfileId: docProfile2.id,
        dayOfWeek,
        startTime: '08:30',
        endTime: '14:00',
        slotMinutes: 15,
        effectiveFrom,
      },
    });
  }

  // Add an upcoming Leave exception for Dr. Sarah
  const leaveStart = new Date();
  leaveStart.setDate(leaveStart.getDate() + 10); // 10 days from now
  leaveStart.setHours(9, 0, 0, 0);
  const leaveEnd = new Date(leaveStart);
  leaveEnd.setHours(17, 0, 0, 0);

  await prisma.availabilityException.create({
    data: {
      doctorProfileId: docProfile1.id,
      type: AvailabilityExceptionType.LEAVE,
      startsAt: leaveStart,
      endsAt: leaveEnd,
      reason: 'Attending Cardiology Conference',
    },
  });

  console.log('✓ Created Availability Rules & Exception');

  // 5. Create Patients
  // Self-registered patient
  const patientUser1 = await prisma.user.create({
    data: {
      name: 'Ananya Sharma',
      email: 'patient@clintry.test',
      phoneE164: '+919876543214',
      passwordHash: patientPassword,
      role: Role.PATIENT,
      status: UserStatus.ACTIVE,
    },
  });

  await prisma.patientProfile.create({
    data: {
      userId: patientUser1.id,
      mrn: 'MRN-20240101-1001',
      dateOfBirth: new Date('1992-05-15'),
      gender: 'FEMALE',
      bloodGroup: 'O_POS',
      address: '123 MG Road, Indiranagar, Bengaluru, KA',
      allergies: 'Penicillin',
      emergencyContactName: 'Rohan Sharma',
      emergencyContactPhone: '+919876543215',
      claimedAt: new Date(),
    },
  });

  // Front-desk registered patient (unclaimed / login-less)
  const patientUser2 = await prisma.user.create({
    data: {
      name: 'John Walkin',
      email: 'john.walkin@example.com',
      phoneE164: '+919876543216',
      passwordHash: null, // no credentials yet
      role: Role.PATIENT,
      status: UserStatus.ACTIVE,
    },
  });

  await prisma.patientProfile.create({
    data: {
      userId: patientUser2.id,
      mrn: 'MRN-20240101-1002',
      dateOfBirth: new Date('1985-11-20'),
      gender: 'MALE',
      bloodGroup: 'B_POS',
      address: '45 Brigade Road, Bengaluru, KA',
      claimedAt: null, // unclaimed
    },
  });

  console.log('✓ Created 2 Patient Profiles (1 claimed self-registered, 1 unclaimed front-desk)');

  console.log('\n✅ Database seed completed successfully!');
  console.log('\nCredentials summary for local dev:');
  console.log('  ADMIN:        admin@clintry.test        / AdminPassword123!@#');
  console.log('  RECEPTIONIST: receptionist@clintry.test / ReceptionPassword123!@#');
  console.log('  DOCTOR 1:     dr.sarah@clintry.test     / DoctorPassword123!@#');
  console.log('  DOCTOR 2:     dr.rajesh@clintry.test    / DoctorPassword123!@#');
  console.log('  PATIENT:      patient@clintry.test      / PatientPassword123!@#');
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (e) => {
    console.error('❌ Error seeding database:', e);
    await prisma.$disconnect();
    process.exit(1);
  });
