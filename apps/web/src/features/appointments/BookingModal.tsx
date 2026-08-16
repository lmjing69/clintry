import React, { useState } from 'react';
import {
  X,
  Calendar,
  Clock,
  User,
  CheckCircle2,
  AlertCircle,
  Loader2,
  FileText,
  Printer,
  ShieldCheck,
  MapPin,
} from 'lucide-react';
import type { DoctorProfile, DoctorSlot } from './DoctorCard.js';

interface BookingModalProps {
  doctor: DoctorProfile | null;
  slot: DoctorSlot | null;
  patientProfileId: string;
  onClose: () => void;
  onConfirmBooking: (params: {
    patientProfileId: string;
    doctorProfileId: string;
    departmentId: string;
    startsAt: string;
    endsAt: string;
    source: 'SELF';
    notes?: string;
  }) => Promise<any>;
}

export const BookingModal: React.FC<BookingModalProps> = ({
  doctor,
  slot,
  patientProfileId,
  onClose,
  onConfirmBooking,
}) => {
  const [notes, setNotes] = useState('');
  const [bookingFor, setBookingFor] = useState<'SELF' | 'FAMILY'>('SELF');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmedAppt, setConfirmedAppt] = useState<any | null>(null);

  if (!doctor || !slot) return null;

  const departmentId = doctor.doctorDepartments?.[0]?.department?.id ?? '';
  const departmentName = doctor.doctorDepartments?.[0]?.department?.name ?? 'General Medicine';
  const fee = doctor.consultationFee ? `₹${Number(doctor.consultationFee)}` : '₹500';

  const startDate = new Date(slot.startsAt);
  const endDate = new Date(slot.endsAt);

  const formattedDate = startDate.toLocaleDateString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  const formattedTime = `${startDate.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  })} – ${endDate.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  })}`;

  const handleConfirm = async () => {
    setIsSubmitting(true);
    setError(null);

    try {
      const res = await onConfirmBooking({
        patientProfileId,
        doctorProfileId: doctor.id,
        departmentId,
        startsAt: slot.startsAt,
        endsAt: slot.endsAt,
        source: 'SELF',
        notes: notes.trim() || undefined,
      });

      setConfirmedAppt(res?.appointment ?? res);
    } catch (err: any) {
      setError(err?.message || 'Failed to book appointment. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-fadeIn">
      <div className="relative w-full max-w-lg bg-slate-900 border border-slate-800 rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="p-5 md:p-6 border-b border-slate-800/80 flex items-center justify-between bg-slate-950/50">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-teal-500/10 border border-teal-500/20 text-teal-400">
              <Calendar className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base md:text-lg font-bold text-slate-100 font-display">
                {confirmedAppt ? 'Booking Confirmed!' : 'Confirm Appointment'}
              </h2>
              <p className="text-xs text-slate-400">
                {confirmedAppt ? 'Your slot is secured' : 'Review your slot details below'}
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

        {/* Content Body */}
        <div className="p-5 md:p-6 overflow-y-auto space-y-5">
          {/* SUCCESS RECEIPT STATE */}
          {confirmedAppt ? (
            <div className="space-y-5 text-center">
              <div className="w-16 h-16 bg-emerald-500/20 border border-emerald-500/40 rounded-full flex items-center justify-center mx-auto text-emerald-400 animate-bounce">
                <CheckCircle2 className="h-8 w-8" />
              </div>

              <div>
                <span className="text-xs font-semibold uppercase tracking-wider text-emerald-400 bg-emerald-500/10 px-3 py-1 rounded-full border border-emerald-500/20">
                  Appointment Confirmed
                </span>
                <h3 className="text-xl font-bold font-display text-slate-100 mt-2">
                  {doctor.user.name}
                </h3>
                <p className="text-xs text-teal-400 font-medium">{departmentName}</p>
              </div>

              {/* Slot Receipt Card */}
              <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4 text-left space-y-3">
                <div className="flex justify-between items-center pb-3 border-b border-slate-800/80">
                  <span className="text-xs text-slate-400">Appointment ID</span>
                  <span className="text-xs font-mono font-bold text-teal-300">
                    {confirmedAppt.id?.slice(0, 12) ?? 'CONFIRMED'}
                  </span>
                </div>

                <div className="flex items-start gap-2.5 text-xs text-slate-300">
                  <Calendar className="h-4 w-4 text-teal-400 flex-shrink-0 mt-0.5" />
                  <div>
                    <span className="font-semibold text-slate-100">{formattedDate}</span>
                    <p className="text-slate-400">{formattedTime}</p>
                  </div>
                </div>

                <div className="flex items-start gap-2.5 text-xs text-slate-300">
                  <MapPin className="h-4 w-4 text-teal-400 flex-shrink-0 mt-0.5" />
                  <div>
                    <span className="font-semibold text-slate-100">Clintry Main OPD Clinic</span>
                    <p className="text-slate-400">Room 102, Ground Floor</p>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-slate-800/80 text-xs">
                  <span className="text-slate-400">Consultation Fee:</span>
                  <span className="font-bold text-emerald-400">{fee} (Pay at Clinic)</span>
                </div>
              </div>

              <div className="flex items-center gap-3 pt-2">
                <button
                  onClick={handlePrint}
                  className="flex-1 py-3 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-semibold transition-all flex items-center justify-center gap-1.5"
                >
                  <Printer className="h-4 w-4" />
                  Print Receipt
                </button>
                <button
                  onClick={onClose}
                  className="flex-1 py-3 bg-gradient-to-r from-teal-500 to-emerald-500 text-slate-950 rounded-xl text-xs font-bold transition-all shadow-lg shadow-teal-500/20"
                >
                  Done
                </button>
              </div>
            </div>
          ) : (
            /* BOOKING CONFIRMATION FORM STATE */
            <>
              {error && (
                <div className="p-3.5 bg-rose-500/10 border border-rose-500/20 rounded-xl text-rose-300 text-xs flex items-center gap-2">
                  <AlertCircle className="h-4 w-4 flex-shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              {/* Selected Slot Summary Card */}
              <div className="bg-slate-950 border border-slate-800/90 rounded-2xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="text-sm font-bold text-slate-100">{doctor.user.name}</h4>
                    <p className="text-xs text-teal-400 font-medium">{departmentName}</p>
                  </div>
                  <span className="bg-emerald-500/10 text-emerald-400 text-xs font-bold px-2.5 py-1 rounded-lg border border-emerald-500/20">
                    {fee}
                  </span>
                </div>

                <div className="pt-3 border-t border-slate-800/80 flex flex-col gap-2 text-xs">
                  <div className="flex items-center gap-2 text-slate-200">
                    <Calendar className="h-4 w-4 text-teal-400" />
                    <span className="font-semibold">{formattedDate}</span>
                  </div>
                  <div className="flex items-center gap-2 text-slate-300">
                    <Clock className="h-4 w-4 text-teal-400" />
                    <span>{formattedTime}</span>
                  </div>
                </div>
              </div>

              {/* Patient Selection */}
              <div>
                <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">
                  Booking For
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setBookingFor('SELF')}
                    className={`py-2.5 px-3 rounded-xl text-xs font-semibold transition-all border flex items-center justify-center gap-1.5 ${
                      bookingFor === 'SELF'
                        ? 'bg-teal-500/10 border-teal-500 text-teal-300'
                        : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <User className="h-3.5 w-3.5" />
                    Myself
                  </button>

                  <button
                    type="button"
                    onClick={() => setBookingFor('FAMILY')}
                    className={`py-2.5 px-3 rounded-xl text-xs font-semibold transition-all border flex items-center justify-center gap-1.5 ${
                      bookingFor === 'FAMILY'
                        ? 'bg-teal-500/10 border-teal-500 text-teal-300'
                        : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Family Member
                  </button>
                </div>
              </div>

              {/* Notes Input */}
              <div>
                <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1.5">
                  Reason for Visit / Symptoms (Optional)
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g. Routine checkup, fever, back pain..."
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-teal-500/50 transition-all resize-none"
                />
              </div>

              {/* Payment Notice */}
              <div className="p-3 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-400 flex items-center justify-between">
                <span>Payment Method</span>
                <span className="font-semibold text-slate-200">Pay at Clinic (Cash/UPI)</span>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="flex-1 py-3 bg-slate-950 hover:bg-slate-800 border border-slate-800 text-slate-300 rounded-xl text-xs font-semibold transition-all"
                >
                  Cancel
                </button>

                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={handleConfirm}
                  className="flex-1 py-3 bg-gradient-to-r from-teal-500 to-emerald-500 hover:from-teal-400 hover:to-emerald-400 text-slate-950 rounded-xl text-xs font-bold transition-all shadow-lg shadow-teal-500/20 disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Confirming...</span>
                    </>
                  ) : (
                    <span>Confirm Booking</span>
                  )}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
