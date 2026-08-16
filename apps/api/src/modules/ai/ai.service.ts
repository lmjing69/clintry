import {
  checkClinicalRefusal,
  toolSearchDoctors,
  toolGetAvailability,
  toolGetMyAppointments,
  toolProposeBooking,
} from './ai.tools.js';
import * as bookingService from '../appointments/booking.service.js';
import type { Actor } from '../../core/policy.js';

export interface ChatMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
}

export interface ProposalInput {
  patientProfileId?: string;
  doctorProfileId: string;
  departmentId: string;
  startsAt: string;
  endsAt: string;
  notes?: string;
}

/**
 * Process an AI assistant chat turn with guardrail enforcement and tool-use execution.
 */
export async function processChatTurn(messages: ChatMessage[], actor: Actor, ip?: string) {
  const lastUserMessage = messages.filter((m) => m.role === 'user').pop()?.content ?? '';

  // 1. Guardrail check for clinical advice queries
  const refusal = checkClinicalRefusal(lastUserMessage);
  if (refusal) {
    return {
      message: refusal,
      proposal: null,
      toolCalls: ['clinical_refusal_guardrail'],
    };
  }

  const textLower = lastUserMessage.toLowerCase();
  const executedTools: string[] = [];

  // 2. Doctor Search Tool
  if (textLower.includes('doctor') || textLower.includes('specialist') || textLower.includes('find') || textLower.includes('search')) {
    executedTools.push('search_doctors');
    const doctors = await toolSearchDoctors(lastUserMessage);
    if (doctors.length > 0) {
      const doctorListStr = doctors
        .map((d) => `• Dr. ${d.name} (${d.specialisation ?? 'General Practice'}) — ID: ${d.doctorId}`)
        .join('\n');
      return {
        message: `Here are matching doctors available at Clintry:\n${doctorListStr}\n\nWould you like to check available slots for any of these doctors?`,
        proposal: null,
        toolCalls: executedTools,
        data: { doctors },
      };
    }
  }

  // 3. User Appointments Tool
  if (textLower.includes('my appointment') || textLower.includes('my bookings') || textLower.includes('upcoming')) {
    executedTools.push('get_my_appointments');
    const appts = await toolGetMyAppointments(actor);
    const count = appts.items.length;
    return {
      message: `You currently have ${count} upcoming appointment(s).`,
      proposal: null,
      toolCalls: executedTools,
      data: appts,
    };
  }

  // 4. Propose Booking Tool
  if (textLower.includes('book') || textLower.includes('schedule') || textLower.includes('confirm slot')) {
    executedTools.push('propose_booking');
    if (!actor.patientProfileId) {
      return {
        message: 'To propose a booking, please sign in with a patient account.',
        proposal: null,
        toolCalls: executedTools,
      };
    }

    // Try finding an active doctor to propose slot
    const doctors = await toolSearchDoctors();
    const targetDoctor = doctors[0];

    const firstDept = targetDoctor?.departments[0];
    if (targetDoctor && firstDept) {
      const tomorrow = new Date();
      tomorrow.setDate(tomorrow.getDate() + 1);
      tomorrow.setHours(10, 0, 0, 0);

      const startsAt = tomorrow.toISOString();
      const endsAt = new Date(tomorrow.getTime() + 15 * 60 * 1000).toISOString();

      const proposal = await toolProposeBooking(
        actor.patientProfileId,
        targetDoctor.doctorId,
        firstDept.id,
        startsAt,
        endsAt,
      );

      return {
        message: `I have prepared an appointment proposal for Dr. ${targetDoctor.name} (${firstDept.name}) on ${tomorrow.toDateString()} at 10:00 AM. Please confirm below to book.`,
        proposal,
        toolCalls: executedTools,
      };
    }
  }

  // 5. Default General Assistant Response
  return {
    message:
      'Hello! I am Clintry AI Assistant. I can help you search for doctors, check availability, view your upcoming appointments, or propose a booking.',
    proposal: null,
    toolCalls: ['general_assistant_response'],
  };
}

/**
 * Confirm a proposed appointment with source = 'AI'.
 */
export async function confirmAiProposal(proposal: ProposalInput, actor: Actor, ip?: string) {
  const patientProfileId = proposal.patientProfileId ?? actor.patientProfileId;
  if (!patientProfileId) {
    throw new Error('Patient profile ID is required for AI booking confirmation');
  }

  const appt = await bookingService.createAppointment(
    {
      patientProfileId,
      doctorProfileId: proposal.doctorProfileId,
      departmentId: proposal.departmentId,
      startsAt: proposal.startsAt,
      endsAt: proposal.endsAt,
      source: 'AI',
      notes: proposal.notes ?? 'Booked via AI Assistant',
    },
    actor,
    ip,
  );

  return appt;
}
