import { db } from '../../core/db.js';
import { assert, type Actor } from '../../core/policy.js';
import * as availabilityService from '../availability/slots.service.js';
import * as bookingService from '../appointments/booking.service.js';

export const CLINICAL_REFUSAL_MESSAGE =
  'I am an appointment scheduling assistant and cannot provide medical advice, diagnosis, or treatment recommendations. For medical concerns, please consult a qualified doctor or contact the clinic directly.';

const MEDICAL_KEYWORDS = [
  'diagnose',
  'diagnosis',
  'symptom',
  'symptoms',
  'medication',
  'medicine',
  'drug',
  'prescription',
  'treatment',
  'cure',
  'side effect',
  'dosage',
  'painkiller',
  'antibiotic',
  'fever medicine',
  'cough syrup',
];

/**
 * Checks prompt for clinical advice queries. Returns refusal message if detected.
 */
export function checkClinicalRefusal(prompt: string): string | null {
  const lower = prompt.toLowerCase();
  const found = MEDICAL_KEYWORDS.some((kw) => lower.includes(kw));
  return found ? CLINICAL_REFUSAL_MESSAGE : null;
}

export async function toolSearchDoctors(query?: string, departmentId?: string) {
  const doctors = await db.doctorProfile.findMany({
    where: {
      isAcceptingPatients: true,
      ...(departmentId ? { doctorDepartments: { some: { departmentId } } } : {}),
      ...(query
        ? {
            OR: [
              { specialisation: { contains: query, mode: 'insensitive' } },
              { user: { name: { contains: query, mode: 'insensitive' } } },
            ],
          }
        : {}),
    },
    select: {
      id: true,
      specialisation: true,
      qualifications: true,
      consultationFee: true,
      user: { select: { name: true } },
      doctorDepartments: { select: { department: { select: { id: true, name: true } } } },
    },
    take: 10,
  });

  return doctors.map((d) => ({
    doctorId: d.id,
    name: d.user.name,
    specialisation: d.specialisation,
    qualifications: d.qualifications,
    fee: d.consultationFee,
    departments: d.doctorDepartments.map((dd) => dd.department),
  }));
}

export async function toolGetAvailability(
  doctorProfileId: string,
  startDateStr: string,
  endDateStr: string,
) {
  const from = new Date(startDateStr);
  const to = new Date(endDateStr);
  return await availabilityService.computeSlots(doctorProfileId, from, to, 'Asia/Kolkata');
}

export async function toolGetMyAppointments(actor: Actor) {
  return await bookingService.listAppointments(
    { page: 1, limit: 10, status: 'SCHEDULED' },
    actor,
  );
}

export async function toolProposeBooking(
  patientProfileId: string,
  doctorProfileId: string,
  departmentId: string,
  startsAt: string,
  endsAt: string,
) {
  const [doctor, department] = await Promise.all([
    db.doctorProfile.findUnique({
      where: { id: doctorProfileId },
      select: { user: { select: { name: true } } },
    }),
    db.department.findUnique({
      where: { id: departmentId },
      select: { name: true },
    }),
  ]);

  return {
    proposalId: `prop_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
    patientProfileId,
    doctorProfileId,
    departmentId,
    startsAt,
    endsAt,
    doctorName: doctor?.user.name ?? 'Doctor',
    departmentName: department?.name ?? 'Department',
    notes: 'Proposed by AI Assistant',
  };
}
