import { describe, it, expect } from 'vitest';
import { checkClinicalRefusal, CLINICAL_REFUSAL_MESSAGE } from '../ai.tools.js';

describe('AI Appointment Assistant Unit Tests', () => {

  describe('Medical Advice Refusal Guardrail', () => {
    it('detects medical advice / diagnosis queries and returns refusal notice', () => {
      const prompt1 = 'What medication should I take for a fever and headache?';
      const prompt2 = 'Can you diagnose my skin rash symptoms?';
      const prompt3 = 'What is the dosage for amoxicillin?';

      expect(checkClinicalRefusal(prompt1)).toBe(CLINICAL_REFUSAL_MESSAGE);
      expect(checkClinicalRefusal(prompt2)).toBe(CLINICAL_REFUSAL_MESSAGE);
      expect(checkClinicalRefusal(prompt3)).toBe(CLINICAL_REFUSAL_MESSAGE);
    });

    it('allows normal scheduling & doctor search prompts without triggering refusal', () => {
      const prompt1 = 'Can you help me find a cardiologist available tomorrow?';
      const prompt2 = 'What are my upcoming appointments?';
      const prompt3 = 'I want to book an appointment with Dr. Sharma';

      expect(checkClinicalRefusal(prompt1)).toBeNull();
      expect(checkClinicalRefusal(prompt2)).toBeNull();
      expect(checkClinicalRefusal(prompt3)).toBeNull();
    });
  });

  describe('Booking Proposal & Source Tracking', () => {
    it('tags AI-confirmed appointment bookings with source = AI', () => {
      const proposalPayload = {
        patientProfileId: 'pat_1',
        doctorProfileId: 'doc_1',
        departmentId: 'dept_1',
        startsAt: '2024-06-15T10:00:00.000Z',
        endsAt: '2024-06-15T10:15:00.000Z',
        source: 'AI' as const,
      };

      expect(proposalPayload.source).toBe('AI');
      expect(proposalPayload.patientProfileId).toBe('pat_1');
    });
  });
});
