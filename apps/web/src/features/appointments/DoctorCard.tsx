import React, { useState } from 'react';
import {
  ShieldCheck,
  MapPin,
  Clock,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Sparkles,
  AlertCircle,
  Award,
} from 'lucide-react';

export interface DoctorSlot {
  startsAt: string; // ISO string
  endsAt: string;
  isAvailable: boolean;
}

export interface DoctorProfile {
  id: string;
  registrationNumber: string;
  qualifications?: string | null;
  specialisation?: string | null;
  bio?: string | null;
  defaultConsultationMinutes: number;
  consultationFee?: number | string | null;
  isAcceptingPatients: boolean;
  user: {
    id: string;
    name: string;
  };
  doctorDepartments?: Array<{
    department: {
      id: string;
      name: string;
      code?: string | null;
    };
  }>;
}

interface DoctorCardProps {
  doctor: DoctorProfile;
  selectedDate: string;
  slots: DoctorSlot[];
  isLoadingSlots: boolean;
  onSlotSelect: (doctor: DoctorProfile, slot: DoctorSlot) => void;
  onOpenWaitlist?: (doctor: DoctorProfile) => void;
}

export const DoctorCard: React.FC<DoctorCardProps> = ({
  doctor,
  selectedDate,
  slots,
  isLoadingSlots,
  onSlotSelect,
  onOpenWaitlist,
}) => {
  const [isSlotPickerOpen, setIsSlotPickerOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<'today' | 'tomorrow' | 'date3'>('today');

  // Dates for day tabs
  const today = new Date();
  const tomorrow = new Date(today);
  tomorrow.setDate(tomorrow.getDate() + 1);
  const day3 = new Date(today);
  day3.setDate(day3.getDate() + 2);

  const formatDateLabel = (d: Date) =>
    d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });

  // Categorize slots by time of day
  const getSlotHour = (isoStr: string) => new Date(isoStr).getUTCHours();

  const morningSlots = slots.filter((s) => {
    const h = getSlotHour(s.startsAt);
    return h >= 6 && h < 12;
  });

  const afternoonSlots = slots.filter((s) => {
    const h = getSlotHour(s.startsAt);
    return h >= 12 && h < 16;
  });

  const eveningSlots = slots.filter((s) => {
    const h = getSlotHour(s.startsAt);
    return h >= 16 && h < 22;
  });

  const availableCount = slots.filter((s) => s.isAvailable).length;

  const departmentName =
    doctor.doctorDepartments?.[0]?.department?.name ?? doctor.specialisation ?? 'General Medicine';

  const fee = doctor.consultationFee ? `₹${Number(doctor.consultationFee)}` : '₹500';

  return (
    <div className="bg-white border border-slate-200 hover:border-slate-300 rounded-2xl p-5 md:p-6 transition-all shadow-xs hover:shadow-md mb-5">
      {/* Main Doctor Info Row */}
      <div className="flex flex-col md:flex-row gap-5 items-start justify-between">
        {/* Left Avatar & Info */}
        <div className="flex gap-4 items-start">
          {/* Avatar */}
          <div className="relative flex-shrink-0">
            <div className="w-14 h-14 md:w-16 md:h-16 rounded-2xl bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-800 font-display font-bold text-lg md:text-xl shadow-xs">
              {doctor.user.name
                .split(' ')
                .map((n) => n[0])
                .join('')
                .slice(0, 2)
                .toUpperCase()}
            </div>
            <div className="absolute -bottom-1 -right-1 bg-blue-600 text-white p-1 rounded-full shadow-xs" title="Verified Doctor Profile">
              <ShieldCheck className="h-3 w-3" />
            </div>
          </div>

          {/* Details */}
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-lg font-bold font-display text-slate-900">
                {doctor.user.name}
              </h3>
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold bg-blue-50 text-blue-700 border border-blue-200/80 px-2 py-0.5 rounded-full">
                <CheckCircle2 className="h-3 w-3" />
                Verified
              </span>
            </div>

            <p className="text-xs font-semibold text-blue-600 mt-0.5">
              {departmentName} {doctor.qualifications ? `• ${doctor.qualifications}` : ''}
            </p>

            <div className="flex items-center gap-4 text-xs text-slate-500 mt-2 flex-wrap font-medium">
              <span className="flex items-center gap-1">
                <Award className="h-3.5 w-3.5 text-slate-400" />
                Reg No: {doctor.registrationNumber}
              </span>
              <span className="flex items-center gap-1 text-slate-600">
                <MapPin className="h-3.5 w-3.5 text-slate-400" />
                Clintry Main OPD Clinic
              </span>
            </div>

            {/* Fees and Availability Status */}
            <div className="flex items-center gap-3 mt-3">
              <span className="bg-slate-100 border border-slate-200 text-slate-800 text-xs font-bold px-3 py-1 rounded-lg flex items-center gap-1.5">
                <span className="text-slate-500 font-normal">Fee:</span>
                <span className="text-slate-900 font-bold text-sm">{fee}</span>
              </span>

              {availableCount > 0 ? (
                <span className="text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-lg flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                  Available Today ({availableCount} slots)
                </span>
              ) : (
                <span className="text-xs font-semibold text-amber-700 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-lg flex items-center gap-1">
                  <AlertCircle className="h-3.5 w-3.5" />
                  Fully Booked Today
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Right CTA Action Buttons */}
        <div className="w-full md:w-auto flex flex-col sm:flex-row md:flex-col gap-2 mt-2 md:mt-0">
          <button
            onClick={() => setIsSlotPickerOpen(!isSlotPickerOpen)}
            className="w-full sm:w-auto px-5 py-2.5 rounded-xl font-bold text-xs bg-slate-900 hover:bg-slate-800 text-white shadow-xs transition-all flex items-center justify-center gap-2"
          >
            <Calendar className="h-4 w-4" />
            <span>Book Clinic Visit</span>
            {isSlotPickerOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>

          {availableCount === 0 && onOpenWaitlist && (
            <button
              onClick={() => onOpenWaitlist(doctor)}
              className="w-full sm:w-auto px-4 py-2 rounded-xl font-semibold text-xs bg-slate-50 border border-slate-200 hover:bg-slate-100 text-slate-700 transition-all flex items-center justify-center gap-1.5"
            >
              <Sparkles className="h-3.5 w-3.5 text-blue-600" />
              <span>Join Slot Waitlist</span>
            </button>
          )}
        </div>
      </div>

      {/* Embedded Slot Picker Drawer */}
      {isSlotPickerOpen && (
        <div className="mt-5 pt-5 border-t border-slate-100">
          {/* Day Tabs */}
          <div className="flex items-center gap-2 mb-4 overflow-x-auto pb-1">
            <button
              onClick={() => setActiveTab('today')}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                activeTab === 'today'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'bg-slate-50 border border-slate-200 text-slate-600 hover:bg-slate-100'
              }`}
            >
              Today, {formatDateLabel(today)}
            </button>

            <button
              onClick={() => setActiveTab('tomorrow')}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                activeTab === 'tomorrow'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'bg-slate-50 border border-slate-200 text-slate-600 hover:bg-slate-100'
              }`}
            >
              Tomorrow, {formatDateLabel(tomorrow)}
            </button>

            <button
              onClick={() => setActiveTab('date3')}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                activeTab === 'date3'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'bg-slate-50 border border-slate-200 text-slate-600 hover:bg-slate-100'
              }`}
            >
              {formatDateLabel(day3)}
            </button>
          </div>

          {/* Loading Indicator */}
          {isLoadingSlots ? (
            <div className="py-8 text-center text-slate-500 flex flex-col items-center gap-2">
              <div className="h-5 w-5 border-2 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
              <span className="text-xs font-medium">Fetching available 15-min slots...</span>
            </div>
          ) : slots.length === 0 ? (
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-5 text-center">
              <AlertCircle className="h-6 w-6 text-amber-500 mx-auto mb-1.5" />
              <p className="text-xs font-bold text-slate-800">No slots available for this day</p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                The doctor has no active schedule for the selected date.
              </p>
              {onOpenWaitlist && (
                <button
                  onClick={() => onOpenWaitlist(doctor)}
                  className="mt-3 inline-flex items-center gap-1 text-xs font-bold bg-white border border-slate-300 hover:bg-slate-100 text-slate-800 px-3 py-1.5 rounded-lg shadow-2xs"
                >
                  <Sparkles className="h-3.5 w-3.5 text-blue-600" />
                  Notify me on slot availability
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {/* Morning Slots */}
              {morningSlots.length > 0 && (
                <div>
                  <div className="text-[11px] font-bold text-slate-400 mb-2 uppercase tracking-wider flex items-center gap-1">
                    <span>🌅</span> Morning ({morningSlots.length} slots)
                  </div>
                  <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 gap-2">
                    {morningSlots.map((slot, idx) => (
                      <button
                        key={idx}
                        disabled={!slot.isAvailable}
                        onClick={() => onSlotSelect(doctor, slot)}
                        className={`py-2 px-1 rounded-xl text-xs font-bold transition-all text-center border ${
                          slot.isAvailable
                            ? 'bg-blue-50/50 border-blue-200 text-blue-700 hover:bg-blue-600 hover:text-white hover:border-blue-600 shadow-2xs'
                            : 'bg-slate-50 border-slate-200 text-slate-400 cursor-not-allowed line-through'
                        }`}
                      >
                        {new Date(slot.startsAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Afternoon Slots */}
              {afternoonSlots.length > 0 && (
                <div>
                  <div className="text-[11px] font-bold text-slate-400 mb-2 uppercase tracking-wider flex items-center gap-1">
                    <span>☀️</span> Afternoon ({afternoonSlots.length} slots)
                  </div>
                  <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 gap-2">
                    {afternoonSlots.map((slot, idx) => (
                      <button
                        key={idx}
                        disabled={!slot.isAvailable}
                        onClick={() => onSlotSelect(doctor, slot)}
                        className={`py-2 px-1 rounded-xl text-xs font-bold transition-all text-center border ${
                          slot.isAvailable
                            ? 'bg-blue-50/50 border-blue-200 text-blue-700 hover:bg-blue-600 hover:text-white hover:border-blue-600 shadow-2xs'
                            : 'bg-slate-50 border-slate-200 text-slate-400 cursor-not-allowed line-through'
                        }`}
                      >
                        {new Date(slot.startsAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Evening Slots */}
              {eveningSlots.length > 0 && (
                <div>
                  <div className="text-[11px] font-bold text-slate-400 mb-2 uppercase tracking-wider flex items-center gap-1">
                    <span>🌆</span> Evening ({eveningSlots.length} slots)
                  </div>
                  <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 gap-2">
                    {eveningSlots.map((slot, idx) => (
                      <button
                        key={idx}
                        disabled={!slot.isAvailable}
                        onClick={() => onSlotSelect(doctor, slot)}
                        className={`py-2 px-1 rounded-xl text-xs font-bold transition-all text-center border ${
                          slot.isAvailable
                            ? 'bg-blue-50/50 border-blue-200 text-blue-700 hover:bg-blue-600 hover:text-white hover:border-blue-600 shadow-2xs'
                            : 'bg-slate-50 border-slate-200 text-slate-400 cursor-not-allowed line-through'
                        }`}
                      >
                        {new Date(slot.startsAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
