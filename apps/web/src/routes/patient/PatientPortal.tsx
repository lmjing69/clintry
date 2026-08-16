import React, { useState, useEffect } from 'react';
import { apiFetch } from '../../lib/api-client.js';
import { useAuth } from '../../lib/auth-context.js';
import {
  DoctorSearchFilters,
  DoctorCard,
  BookingModal,
  LiveQueueWidget,
  WaitlistModal,
  type DoctorProfile,
  type DoctorSlot,
} from '../../features/appointments/index.js';
import {
  Calendar,
  Clock,
  User,
  Stethoscope,
  CheckCircle2,
  AlertCircle,
  FileText,
  Printer,
  ChevronRight,
  Sparkles,
  X,
  Loader2,
  Award,
  ShieldCheck,
} from 'lucide-react';

export const PatientPortal: React.FC = () => {
  const { user } = useAuth();
  const patientProfileId = user?.patientProfileId || '';

  const [departments, setDepartments] = useState<any[]>([]);
  const [doctors, setDoctors] = useState<DoctorProfile[]>([]);
  const [appointments, setAppointments] = useState<any[]>([]);
  const [selectedDept, setSelectedDept] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDate, setSelectedDate] = useState<string>(
    new Date().toISOString().split('T')[0],
  );

  // Slots cache per doctor: { [doctorId]: DoctorSlot[] }
  const [doctorSlotsMap, setDoctorSlotsMap] = useState<Record<string, DoctorSlot[]>>({});
  const [loadingSlotsDoctorId, setLoadingSlotsDoctorId] = useState<string | null>(null);

  // Modals state
  const [modalDoctor, setModalDoctor] = useState<DoctorProfile | null>(null);
  const [modalSlot, setModalSlot] = useState<DoctorSlot | null>(null);
  const [waitlistDoctor, setWaitlistDoctor] = useState<DoctorProfile | null>(null);

  // Tabs
  const [activeTab, setActiveTab] = useState<'doctors' | 'appointments' | 'prescriptions'>('doctors');
  const [printData, setPrintData] = useState<any>(null);

  // Load Departments & Doctors on mount or filter changes
  useEffect(() => {
    loadData();
  }, [selectedDept, searchQuery]);

  const loadData = async () => {
    try {
      const queryParams = new URLSearchParams();
      if (searchQuery.trim()) queryParams.set('q', searchQuery.trim());
      if (selectedDept) queryParams.set('departmentId', selectedDept);
      const queryString = queryParams.toString();
      const doctorsUrl = `/doctors${queryString ? `?${queryString}` : ''}`;

      const [deptRes, docRes, apptRes] = await Promise.all([
        apiFetch('/departments'),
        apiFetch(doctorsUrl),
        apiFetch('/appointments'),
      ]);

      const loadedDepts = deptRes.departments || deptRes.items || [];
      const loadedDocs = docRes.doctors || docRes.items || [];
      setDepartments(loadedDepts);
      setDoctors(loadedDocs);
      setAppointments(apptRes.items || apptRes.appointments || []);

      // Fetch slots for all loaded doctors for the selected date
      fetchSlotsForDoctors(loadedDocs, selectedDate);
    } catch {}
  };

  const fetchSlotsForDoctors = async (docList: DoctorProfile[], targetDate: string) => {
    for (const doc of docList) {
      try {
        setLoadingSlotsDoctorId(doc.id);
        const res = await apiFetch(`/doctors/${doc.id}/slots?from=${targetDate}&to=${targetDate}`);
        const rawSlots = res.slots || [];
        setDoctorSlotsMap((prev) => ({
          ...prev,
          [doc.id]: rawSlots.map((s: any) => ({
            startsAt: s.startsAt,
            endsAt: s.endsAt,
            isAvailable: s.isAvailable ?? true,
          })),
        }));
      } catch {
        setDoctorSlotsMap((prev) => ({ ...prev, [doc.id]: [] }));
      } finally {
        setLoadingSlotsDoctorId(null);
      }
    }
  };

  const handleDateChange = (newDate: string) => {
    setSelectedDate(newDate);
    fetchSlotsForDoctors(doctors, newDate);
  };

  const handleSlotSelect = (doc: DoctorProfile, slot: DoctorSlot) => {
    setModalDoctor(doc);
    setModalSlot(slot);
  };

  const handleConfirmBooking = async (payload: any) => {
    const res = await apiFetch('/appointments', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    loadData();
    return res;
  };

  const handleSubmitWaitlist = async (payload: any) => {
    const res = await apiFetch('/waitlist', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res;
  };

  const handleViewPrescription = async (apptId: string) => {
    try {
      const res = await apiFetch(`/consultations/${apptId}`);
      if (res.consultation?.prescriptions?.[0]) {
        const rxId = res.consultation.prescriptions[0].id;
        const printRes = await apiFetch(`/prescriptions/${rxId}/print`);
        setPrintData(printRes.printData);
      } else {
        alert('No prescription recorded for this visit yet.');
      }
    } catch (err: any) {
      alert(`Could not load prescription: ${err.message}`);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 lg:px-8 py-8 space-y-8">
      {/* Live OPD Queue Widget */}
      <LiveQueueWidget />

      {/* Main Tab Navigation */}
      <div className="flex items-center gap-3 border-b border-slate-800 pb-3">
        <button
          onClick={() => setActiveTab('doctors')}
          className={`px-5 py-2.5 rounded-xl font-bold text-xs md:text-sm transition-all flex items-center gap-2 ${
            activeTab === 'doctors'
              ? 'bg-gradient-to-r from-teal-500 to-emerald-500 text-slate-950 shadow-lg shadow-teal-500/20'
              : 'bg-slate-900 border border-slate-800 text-slate-400 hover:text-slate-200'
          }`}
        >
          <Stethoscope className="h-4 w-4" />
          <span>Find & Book Doctors</span>
        </button>

        <button
          onClick={() => setActiveTab('appointments')}
          className={`px-5 py-2.5 rounded-xl font-bold text-xs md:text-sm transition-all flex items-center gap-2 ${
            activeTab === 'appointments'
              ? 'bg-gradient-to-r from-teal-500 to-emerald-500 text-slate-950 shadow-lg shadow-teal-500/20'
              : 'bg-slate-900 border border-slate-800 text-slate-400 hover:text-slate-200'
          }`}
        >
          <Calendar className="h-4 w-4" />
          <span>My Appointments ({appointments.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('prescriptions')}
          className={`px-5 py-2.5 rounded-xl font-bold text-xs md:text-sm transition-all flex items-center gap-2 ${
            activeTab === 'prescriptions'
              ? 'bg-gradient-to-r from-teal-500 to-emerald-500 text-slate-950 shadow-lg shadow-teal-500/20'
              : 'bg-slate-900 border border-slate-800 text-slate-400 hover:text-slate-200'
          }`}
        >
          <FileText className="h-4 w-4" />
          <span>Medical Records & Rx</span>
        </button>
      </div>

      {/* TAB 1: DOCTORS DIRECTORY & PRACTO-STYLE SLOT PICKER */}
      {activeTab === 'doctors' && (
        <div className="space-y-6">
          {/* Search & Specialty Filter Bar */}
          <DoctorSearchFilters
            searchTerm={searchQuery}
            onSearchChange={setSearchQuery}
            selectedDepartmentId={selectedDept}
            onDepartmentSelect={setSelectedDept}
            departments={departments}
            selectedDate={selectedDate}
            onDateChange={handleDateChange}
            totalCount={doctors.length}
          />

          {/* Doctor Cards Listing */}
          {doctors.length === 0 ? (
            <div className="bg-slate-900/80 border border-slate-800 rounded-3xl p-12 text-center max-w-xl mx-auto">
              <Stethoscope className="h-12 w-12 text-teal-400/60 mx-auto mb-4" />
              <h3 className="text-lg font-bold text-slate-100 font-display">No Doctors Found</h3>
              <p className="text-xs text-slate-400 mt-1">
                Try clearing your search query or selecting a different specialty department.
              </p>
              <button
                onClick={() => {
                  setSearchQuery('');
                  setSelectedDept('');
                }}
                className="mt-4 px-4 py-2 bg-slate-800 hover:bg-slate-700 text-teal-300 text-xs font-semibold rounded-xl"
              >
                Reset Filters
              </button>
            </div>
          ) : (
            <div>
              {doctors.map((doc) => (
                <DoctorCard
                  key={doc.id}
                  doctor={doc}
                  selectedDate={selectedDate}
                  slots={doctorSlotsMap[doc.id] || []}
                  isLoadingSlots={loadingSlotsDoctorId === doc.id}
                  onSlotSelect={handleSlotSelect}
                  onOpenWaitlist={(d) => setWaitlistDoctor(d)}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: MY APPOINTMENTS */}
      {activeTab === 'appointments' && (
        <div className="space-y-4">
          <h3 className="text-lg font-bold text-slate-100 font-display">Your Booked Appointments</h3>
          {appointments.length === 0 ? (
            <div className="bg-slate-900/80 border border-slate-800 rounded-3xl p-8 text-center">
              <Calendar className="h-10 w-10 text-slate-500 mx-auto mb-2" />
              <p className="text-sm font-semibold text-slate-300">No appointments scheduled yet</p>
              <button
                onClick={() => setActiveTab('doctors')}
                className="mt-3 px-4 py-2 bg-teal-500 text-slate-950 font-bold text-xs rounded-xl shadow-md"
              >
                Browse & Book Doctors
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {appointments.map((appt) => (
                <div
                  key={appt.id}
                  className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3 relative overflow-hidden"
                >
                  <div className="flex justify-between items-start">
                    <div>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-teal-400 bg-teal-500/10 border border-teal-500/20 px-2 py-0.5 rounded-md">
                        {appt.status}
                      </span>
                      <h4 className="font-bold text-slate-100 font-display mt-2">
                        Dr. {appt.doctorProfile?.user?.name ?? 'Doctor'}
                      </h4>
                      <p className="text-xs text-slate-400">
                        {appt.department?.name ?? 'Specialist'}
                      </p>
                    </div>
                    <span className="text-xs font-mono font-bold text-slate-400 bg-slate-950 px-2.5 py-1 rounded-lg border border-slate-800">
                      #{appt.id.slice(0, 8)}
                    </span>
                  </div>

                  <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between text-xs text-slate-300">
                    <span className="flex items-center gap-1.5 font-semibold">
                      <Calendar className="h-3.5 w-3.5 text-teal-400" />
                      {new Date(appt.startsAt).toLocaleDateString([], {
                        weekday: 'short',
                        month: 'short',
                        day: 'numeric',
                      })}
                    </span>
                    <span className="flex items-center gap-1 text-slate-400">
                      <Clock className="h-3.5 w-3.5 text-teal-400" />
                      {new Date(appt.startsAt).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: MEDICAL RECORDS & PRESCRIPTIONS */}
      {activeTab === 'prescriptions' && (
        <div className="space-y-4">
          <h3 className="text-lg font-bold text-slate-100 font-display">Medical Records & Prescriptions</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {appointments
              .filter((a) => a.status === 'COMPLETED' || a.status === 'IN_PROGRESS')
              .map((appt) => (
                <div
                  key={appt.id}
                  className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3"
                >
                  <div className="flex justify-between items-start">
                    <div>
                      <h4 className="font-bold text-slate-100 font-display">
                        Visit: Dr. {appt.doctorProfile?.user?.name ?? 'Doctor'}
                      </h4>
                      <p className="text-xs text-slate-400">{appt.department?.name}</p>
                    </div>
                    <button
                      onClick={() => handleViewPrescription(appt.id)}
                      className="px-3 py-1.5 bg-teal-500/10 border border-teal-500/30 hover:bg-teal-500/20 text-teal-300 text-xs font-semibold rounded-xl flex items-center gap-1"
                    >
                      <FileText className="h-3.5 w-3.5" />
                      View Rx
                    </button>
                  </div>
                </div>
              ))}
          </div>
        </div>
      )}

      {/* BOOKING CONFIRMATION MODAL */}
      <BookingModal
        doctor={modalDoctor}
        slot={modalSlot}
        patientProfileId={patientProfileId}
        onClose={() => {
          setModalDoctor(null);
          setModalSlot(null);
        }}
        onConfirmBooking={handleConfirmBooking}
      />

      {/* WAITLIST MODAL */}
      <WaitlistModal
        doctor={waitlistDoctor}
        patientProfileId={patientProfileId}
        onClose={() => setWaitlistDoctor(null)}
        onSubmitWaitlist={handleSubmitWaitlist}
      />

      {/* PRINT PRESCRIPTION MODAL */}
      {printData && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 max-w-lg w-full space-y-4">
            <div className="flex justify-between items-center pb-3 border-b border-slate-800">
              <h3 className="font-bold text-slate-100">Prescription Slip</h3>
              <button
                onClick={() => setPrintData(null)}
                className="text-slate-400 hover:text-slate-200"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="bg-slate-950 p-4 rounded-xl text-xs space-y-2 font-mono text-slate-300">
              <p>Clinic: {printData.clinicName}</p>
              <p>Doctor: {printData.doctorName}</p>
              <p>Patient: {printData.patientName}</p>
              <p>Diagnosis: {printData.consultation?.diagnosis ?? 'N/A'}</p>
            </div>
            <button
              onClick={() => window.print()}
              className="w-full py-2.5 bg-teal-500 text-slate-950 font-bold text-xs rounded-xl"
            >
              Print / Save PDF
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
