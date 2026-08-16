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
  UserCheck,
  AlertCircle,
  Video,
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
    <div className="bg-slate-900/90 border border-slate-800 hover:border-slate-700/80 rounded-2xl p-5 md:p-6 transition-all shadow-xl hover:shadow-2xl hover:shadow-teal-900/10 mb-6 backdrop-blur-xl">
      {/* Main Doctor Info Row */}
      <div className="flex flex-col md:flex-row gap-5 items-start justify-between">
        {/* Left Avatar & Info */}
        <div className="flex gap-4 items-start">
          {/* Avatar with Gradient Badge */}
          <div className="relative flex-shrink-0">
            <div className="w-16 h-16 md:w-20 md:h-20 rounded-2xl bg-gradient-to-br from-teal-500/20 via-emerald-500/10 to-slate-900 border border-teal-500/30 flex items-center justify-center text-teal-300 font-display font-bold text-xl md:text-2xl shadow-inner">
              {doctor.user.name
                .split(' ')
                .map((n) => n[0])
                .join('')
                .slice(0, 2)
                .toUpperCase()}
            </div>
            <div className="absolute -bottom-1 -right-1 bg-teal-500 text-slate-950 p-1 rounded-full shadow-md" title="Verified Doctor Profile">
              <ShieldCheck className="h-3.5 w-3.5 font-bold" />
            </div>
          </div>

          {/* Details */}
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-lg md:text-xl font-bold font-display text-slate-100">
                {doctor.user.name}
              </h3>
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 px-2.5 py-0.5 rounded-full">
                <CheckCircle2 className="h-3 w-3" />
                Verified
              </span>
            </div>

            <p className="text-sm font-medium text-teal-400 mt-0.5">
              {departmentName} {doctor.qualifications ? `• ${doctor.qualifications}` : ''}
            </p>

            <div className="flex items-center gap-4 text-xs text-slate-400 mt-2 flex-wrap">
              <span className="flex items-center gap-1">
                <Award className="h-3.5 w-3.5 text-slate-500" />
                Reg No: {doctor.registrationNumber}
              </span>
              <span className="flex items-center gap-1 text-slate-300 font-medium">
                <MapPin className="h-3.5 w-3.5 text-slate-500" />
                Clintry Main OPD Clinic
              </span>
            </div>

            {/* Fees and Rating */}
            <div className="flex items-center gap-3 mt-3">
              <span className="bg-slate-950/80 border border-slate-800 text-slate-200 text-xs font-semibold px-3 py-1 rounded-lg flex items-center gap-1.5">
                <span className="text-slate-400 font-normal">Fee:</span>
                <span className="text-emerald-400 font-bold text-sm">{fee}</span>
              </span>

              {availableCount > 0 ? (
                <span className="text-xs font-medium text-emerald-400 bg-emerald-500/10 px-2.5 py-1 rounded-lg flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
                  Available Today ({availableCount} slots)
                </span>
              ) : (
                <span className="text-xs font-medium text-amber-400 bg-amber-500/10 px-2.5 py-1 rounded-lg flex items-center gap-1">
                  <AlertCircle className="h-3 w-3" />
                  Fully Booked Today
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Right CTA Action Buttons */}
        <div className="w-full md:w-auto flex flex-col sm:flex-row md:flex-col gap-2.5 mt-2 md:mt-0">
          <button
            onClick={() => setIsSlotPickerOpen(!isSlotPickerOpen)}
            className="w-full sm:w-auto px-5 py-3 rounded-xl font-semibold text-sm bg-gradient-to-r from-teal-500 to-emerald-500 hover:from-teal-400 hover:to-emerald-400 text-slate-950 shadow-lg shadow-teal-500/20 hover:shadow-teal-500/30 transition-all flex items-center justify-center gap-2"
          >
            <Calendar className="h-4 w-4" />
            <span>Book Clinic Visit</span>
            {isSlotPickerOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>

          {availableCount === 0 && onOpenWaitlist && (
            <button
              onClick={() => onOpenWaitlist(doctor)}
              className="w-full sm:w-auto px-4 py-2.5 rounded-xl font-medium text-xs bg-slate-950 border border-teal-500/30 hover:border-teal-500/60 text-teal-300 transition-all flex items-center justify-center gap-1.5"
            >
              <Sparkles className="h-3.5 w-3.5 text-teal-400" />
              <span>Join Slot Waitlist</span>
            </button>
          )}
        </div>
      </div>

      {/* Embedded Practo-Style Slot Picker Drawer */}
      {isSlotPickerOpen && (
        <div className="mt-5 pt-5 border-t border-slate-800/80 animate-fadeIn">
          {/* Day Tabs */}
          <div className="flex items-center gap-2 mb-4 overflow-x-auto pb-1">
            <button
              onClick={() => setActiveTab('today')}
              className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all ${
                activeTab === 'today'
                  ? 'bg-teal-500 text-slate-950 shadow-md shadow-teal-500/20'
                  : 'bg-slate-950 border border-slate-800 text-slate-400 hover:text-slate-200'
              }`}
            >
              Today, {formatDateLabel(today)}
            </button>

            <button
              onClick={() => setActiveTab('tomorrow')}
              className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all ${
                activeTab === 'tomorrow'
                  ? 'bg-teal-500 text-slate-950 shadow-md shadow-teal-500/20'
                  : 'bg-slate-950 border border-slate-800 text-slate-400 hover:text-slate-200'
              }`}
            >
              Tomorrow, {formatDateLabel(tomorrow)}
            </button>

            <button
              onClick={() => setActiveTab('date3')}
              className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all ${
                activeTab === 'date3'
                  ? 'bg-teal-500 text-slate-950 shadow-md shadow-teal-500/20'
                  : 'bg-slate-950 border border-slate-800 text-slate-400 hover:text-slate-200'
              }`}
            >
              {formatDateLabel(day3)}
            </button>
          </div>

          {/* Loading Indicator */}
          {isLoadingSlots ? (
            <div className="py-8 text-center text-slate-400 flex flex-col items-center gap-2">
              <div className="h-6 w-6 border-2 border-teal-500 border-t-transparent rounded-full animate-spin"></div>
              <span className="text-xs font-medium">Fetching available 15-min slots...</span>
            </div>
          ) : slots.length === 0 ? (
            <div className="bg-slate-950/70 border border-slate-800/80 rounded-xl p-6 text-center">
              <AlertCircle className="h-8 w-8 text-amber-400 mx-auto mb-2" />
              <p className="text-sm font-semibold text-slate-200">No slots available for this day</p>
              <p className="text-xs text-slate-400 mt-1">
                The doctor has no active schedule or is on leave for the selected date.
              </p>
              {onOpenWaitlist && (
                <button
                  onClick={() => onOpenWaitlist(doctor)}
                  className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold bg-teal-500/10 border border-teal-500/30 hover:bg-teal-500/20 text-teal-300 px-3 py-1.5 rounded-lg transition-all"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  Get notified if a slot opens up
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {/* Morning Slots */}
              {morningSlots.length > 0 && (
                <div>
                  <div className="text-xs font-semibold text-slate-400 mb-2 flex items-center gap-1.5 uppercase tracking-wider">
                    <span>🌅</span> Morning ({morningSlots.length} slots)
                  </div>
                  <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 gap-2">
                    {morningSlots.map((slot, idx) => (
                      <button
                        key={idx}
                        disabled={!slot.isAvailable}
                        onClick={() => onSlotSelect(doctor, slot)}
                        className={`py-2 px-1 rounded-xl text-xs font-semibold transition-all text-center border ${
                          slot.isAvailable
                            ? 'bg-slate-950 border-teal-500/40 text-teal-300 hover:bg-teal-500 hover:text-slate-950 hover:border-teal-500 hover:scale-[1.03] shadow-sm hover:shadow-teal-500/30'
                            : 'bg-slate-950/40 border-slate-800 text-slate-600 cursor-not-allowed line-through'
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
                  <div className="text-xs font-semibold text-slate-400 mb-2 flex items-center gap-1.5 uppercase tracking-wider">
                    <span>☀️</span> Afternoon ({afternoonSlots.length} slots)
                  </div>
                  <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 gap-2">
                    {afternoonSlots.map((slot, idx) => (
                      <button
                        key={idx}
                        disabled={!slot.isAvailable}
                        onClick={() => onSlotSelect(doctor, slot)}
                        className={`py-2 px-1 rounded-xl text-xs font-semibold transition-all text-center border ${
                          slot.isAvailable
                            ? 'bg-slate-950 border-teal-500/40 text-teal-300 hover:bg-teal-500 hover:text-slate-950 hover:border-teal-500 hover:scale-[1.03] shadow-sm hover:shadow-teal-500/30'
                            : 'bg-slate-950/40 border-slate-800 text-slate-600 cursor-not-allowed line-through'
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
                  <div className="text-xs font-semibold text-slate-400 mb-2 flex items-center gap-1.5 uppercase tracking-wider">
                    <span>🌆</span> Evening ({eveningSlots.length} slots)
                  </div>
                  <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 gap-2">
                    {eveningSlots.map((slot, idx) => (
                      <button
                        key={idx}
                        disabled={!slot.isAvailable}
                        onClick={() => onSlotSelect(doctor, slot)}
                        className={`py-2 px-1 rounded-xl text-xs font-semibold transition-all text-center border ${
                          slot.isAvailable
                            ? 'bg-slate-950 border-teal-500/40 text-teal-300 hover:bg-teal-500 hover:text-slate-950 hover:border-teal-500 hover:scale-[1.03] shadow-sm hover:shadow-teal-500/30'
                            : 'bg-slate-950/40 border-slate-800 text-slate-600 cursor-not-allowed line-through'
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
