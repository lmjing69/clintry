import React, { useState } from 'react';
import { X, Sparkles, Calendar, Clock, AlertCircle, CheckCircle2, Loader2 } from 'lucide-react';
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
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-fadeIn">
      <div className="relative w-full max-w-md bg-slate-900 border border-slate-800 rounded-3xl shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="p-5 border-b border-slate-800/80 flex items-center justify-between bg-slate-950/50">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-teal-500/10 border border-teal-500/20 text-teal-400">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-100 font-display">
                {isSuccess ? 'Waitlist Joined!' : 'Join Slot Waitlist'}
              </h3>
              <p className="text-xs text-slate-400">
                {isSuccess ? 'We will notify you on slot availability' : doctor.user.name}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-200 hover:bg-slate-800 rounded-xl transition-all"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Form Body */}
        <div className="p-5 space-y-4">
          {isSuccess ? (
            <div className="text-center py-4 space-y-3">
              <div className="w-12 h-12 bg-emerald-500/20 text-emerald-400 rounded-full flex items-center justify-center mx-auto">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <p className="text-sm font-semibold text-slate-200">
                You are on the waitlist for {doctor.user.name}
              </p>
              <p className="text-xs text-slate-400">
                If an appointment is cancelled for {desiredDate}, you will automatically receive an instant notification to claim the open slot.
              </p>
              <button
                onClick={onClose}
                className="mt-3 w-full py-2.5 bg-teal-500 text-slate-950 rounded-xl text-xs font-bold transition-all shadow-md"
              >
                Close
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {error && (
                <div className="p-3 bg-rose-500/10 border border-rose-500/20 rounded-xl text-rose-300 text-xs flex items-center gap-2">
                  <AlertCircle className="h-4 w-4 flex-shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <div className="bg-slate-950 border border-slate-800 rounded-xl p-3 text-xs space-y-1">
                <span className="text-slate-400">Doctor:</span>
                <p className="font-bold text-slate-100">{doctor.user.name}</p>
                <p className="text-teal-400">{departmentName}</p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1.5">
                  Target Date Needed
                </label>
                <input
                  type="date"
                  value={desiredDate}
                  min={new Date().toISOString().split('T')[0]}
                  onChange={(e) => setDesiredDate(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-xs text-slate-200 focus:outline-none focus:border-teal-500/50"
                  required
                />
              </div>

              <div className="flex items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="flex-1 py-2.5 bg-slate-950 hover:bg-slate-800 border border-slate-800 text-slate-300 rounded-xl text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex-1 py-2.5 bg-gradient-to-r from-teal-500 to-emerald-500 hover:from-teal-400 hover:to-emerald-400 text-slate-950 rounded-xl text-xs font-bold shadow-lg shadow-teal-500/20 flex items-center justify-center gap-1.5"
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
