import React, { useState } from 'react';
import { X, Sparkles, AlertCircle, CheckCircle2, Loader2 } from 'lucide-react';
import type { DoctorProfile } from './DoctorCard.js';

interface WaitlistModalProps {
  doctor: DoctorProfile | null;
  patientProfileId: string;
  onClose: () => void;
  onSubmitWaitlist: (params: {
    doctorProfileId: string;
    departmentId: string;
    patientProfileId: string;
    desiredFrom: string;
    desiredTo: string;
  }) => Promise<any>;
}

export const WaitlistModal: React.FC<WaitlistModalProps> = ({
  doctor,
  patientProfileId,
  onClose,
  onSubmitWaitlist,
}) => {
  const [desiredDate, setDesiredDate] = useState(
    new Date().toISOString().split('T')[0],
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSuccess, setIsSuccess] = useState(false);

  if (!doctor) return null;

  const departmentId = doctor.doctorDepartments?.[0]?.department?.id ?? '';
  const departmentName = doctor.doctorDepartments?.[0]?.department?.name ?? 'General Medicine';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setError(null);

    const fromDate = new Date(desiredDate);
    fromDate.setUTCHours(9, 0, 0, 0);
    const toDate = new Date(desiredDate);
    toDate.setUTCHours(18, 0, 0, 0);

    try {
      await onSubmitWaitlist({
        doctorProfileId: doctor.id,
        departmentId,
        patientProfileId,
        desiredFrom: fromDate.toISOString(),
        desiredTo: toDate.toISOString(),
      });
      setIsSuccess(true);
    } catch (err: any) {
      setError(err?.message || 'Failed to join waitlist. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-fadeIn">
      <div className="relative w-full max-w-md bg-white border border-slate-200 rounded-3xl shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="p-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-blue-50 border border-blue-200 text-blue-600">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 font-display">
                {isSuccess ? 'Waitlist Joined!' : 'Join Slot Waitlist'}
              </h3>
              <p className="text-xs text-slate-500">
                {isSuccess ? 'We will notify you on slot availability' : doctor.user.name}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-xl transition-all"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Form Body */}
        <div className="p-5 space-y-4">
          {isSuccess ? (
            <div className="text-center py-4 space-y-3">
              <div className="w-12 h-12 bg-emerald-50 text-emerald-600 border border-emerald-200 rounded-full flex items-center justify-center mx-auto shadow-xs">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <p className="text-sm font-bold text-slate-900">
                You are on the waitlist for {doctor.user.name}
              </p>
              <p className="text-xs text-slate-500">
                If an appointment is cancelled for {desiredDate}, you will automatically receive an instant notification to claim the open slot.
              </p>
              <button
                onClick={onClose}
                className="mt-3 w-full py-2.5 bg-slate-900 text-white rounded-xl text-xs font-bold transition-all shadow-xs"
              >
                Close
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {error && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 text-xs flex items-center gap-2 font-medium">
                  <AlertCircle className="h-4 w-4 flex-shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs space-y-1">
                <span className="text-slate-500 font-medium">Doctor:</span>
                <p className="font-bold text-slate-900">{doctor.user.name}</p>
                <p className="text-blue-600 font-semibold">{departmentName}</p>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">
                  Target Date Needed
                </label>
                <input
                  type="date"
                  value={desiredDate}
                  min={new Date().toISOString().split('T')[0]}
                  onChange={(e) => setDesiredDate(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs text-slate-900 font-semibold focus:bg-white focus:outline-none focus:border-blue-600"
                  required
                />
              </div>

              <div className="flex items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-700 rounded-xl text-xs font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex-1 py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold shadow-xs flex items-center justify-center gap-1.5"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      <span>Submitting...</span>
                    </>
                  ) : (
                    <span>Submit Waitlist</span>
                  )}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
