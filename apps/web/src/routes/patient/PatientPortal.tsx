import React, { useState, useEffect } from 'react';
import { apiFetch } from '../../lib/api-client.js';
import {
  Search,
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
} from 'lucide-react';

export const PatientPortal: React.FC = () => {
  const [departments, setDepartments] = useState<any[]>([]);
  const [doctors, setDoctors] = useState<any[]>([]);
  const [appointments, setAppointments] = useState<any[]>([]);
  const [activeQueue, setActiveQueue] = useState<any>(null);
  const [selectedDept, setSelectedDept] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDoctor, setSelectedDoctor] = useState<any>(null);
  const [availableSlots, setAvailableSlots] = useState<any[]>([]);
  const [bookingSlot, setBookingSlot] = useState<any>(null);
  const [selectedPrescription, setSelectedPrescription] = useState<any>(null);
  const [printData, setPrintData] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<'doctors' | 'appointments' | 'prescriptions'>('doctors');

  // Load Departments & Doctors on mount
  useEffect(() => {
    loadData();
    loadQueuePosition();
    const interval = setInterval(loadQueuePosition, 10000); // 10s poll fallback
    return () => clearInterval(interval);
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
      setDepartments(deptRes.departments || []);
      setDoctors(docRes.doctors || []);
      setAppointments(apptRes.items || []);
    } catch {}
  };

  const loadQueuePosition = async () => {
    try {
      const qRes = await apiFetch('/queue/my-position');
      setActiveQueue(qRes.queuePosition);
    } catch {
      setActiveQueue(null);
    }
  };

  const handleSelectDoctor = async (doctor: any) => {
    setSelectedDoctor(doctor);
    setLoading(true);
    try {
      const todayStr = new Date().toISOString().split('T')[0];
      const nextWeek = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
      const res = await apiFetch(`/availability/slots?doctorId=${doctor.id}&from=${todayStr}&to=${nextWeek}`);
      setAvailableSlots(res.slots || []);
    } catch {
      setAvailableSlots([]);
    } finally {
      setLoading(false);
    }
  };

  const handleBookSlot = async () => {
    if (!selectedDoctor || !bookingSlot) return;
    setLoading(true);
    try {
      await apiFetch('/appointments', {
        method: 'POST',
        body: JSON.stringify({
          patientProfileId: undefined, // backend derives from actor
          doctorProfileId: selectedDoctor.id,
          departmentId: selectedDoctor.doctorDepartments[0]?.departmentId || departments[0]?.id,
          startsAt: bookingSlot.startsAt,
          endsAt: bookingSlot.endsAt,
          source: 'SELF',
        }),
      });
      alert('🎉 Appointment successfully booked!');
      setSelectedDoctor(null);
      setBookingSlot(null);
      loadData();
    } catch (err: any) {
      alert(`Booking failed: ${err.message}`);
    } finally {
      setLoading(false);
    }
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
      {/* Live Queue Banner */}
      {activeQueue && (
        <div className="glass-panel p-5 rounded-3xl border border-teal-500/40 bg-gradient-to-r from-teal-950/40 via-slate-900/80 to-indigo-950/40 flex flex-col md:flex-row items-center justify-between gap-4 shadow-xl">
          <div className="flex items-center gap-4">
            <div className="h-12 w-12 rounded-2xl bg-teal-500/20 border border-teal-500/40 flex items-center justify-center text-teal-300 animate-pulse">
              <Clock className="h-6 w-6" />
            </div>
            <div>
              <span className="text-xs font-bold tracking-wider text-teal-400 uppercase">Live Queue Tracker</span>
              <h3 className="font-display text-lg font-bold text-slate-100">
                Dr. {activeQueue.doctorName} — Position #{activeQueue.position}
              </h3>
              <p className="text-xs text-slate-300">
                {activeQueue.status === 'IN_PROGRESS'
                  ? '🩺 You are currently in consultation with the doctor!'
                  : `Patients ahead: ${activeQueue.positionsAhead} • Estimated wait: ~${activeQueue.estimatedWaitMinutes} minutes`}
              </p>
            </div>
          </div>
          <div className="bg-slate-950/60 px-4 py-2 rounded-2xl border border-white/10 text-center">
            <span className="text-xs text-slate-400 block">Status</span>
            <span className="text-xs font-bold text-teal-300">{activeQueue.status}</span>
          </div>
        </div>
      )}

      {/* Tabs Header */}
      <div className="flex items-center justify-between border-b border-white/10 pb-4">
        <div className="flex items-center gap-2">
          <button
            onClick={() => setActiveTab('doctors')}
            className={`px-4 py-2 rounded-xl text-xs font-semibold transition ${
              activeTab === 'doctors' ? 'bg-teal-500 text-slate-950 shadow-lg shadow-teal-500/20' : 'text-slate-400 hover:text-white'
            }`}
          >
            Find Doctor & Book
          </button>
          <button
            onClick={() => setActiveTab('appointments')}
            className={`px-4 py-2 rounded-xl text-xs font-semibold transition ${
              activeTab === 'appointments' ? 'bg-teal-500 text-slate-950 shadow-lg shadow-teal-500/20' : 'text-slate-400 hover:text-white'
            }`}
          >
            My Appointments ({appointments.length})
          </button>
        </div>

        {/* Search */}
        {activeTab === 'doctors' && (
          <div className="relative w-64">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search specialization or doctor..."
              className="w-full pl-9 pr-4 py-1.5 glass-input rounded-xl text-xs"
            />
          </div>
        )}
      </div>

      {/* TABS CONTENT */}
      {activeTab === 'doctors' && (
        <div className="space-y-6">
          {/* Department Pills */}
          <div className="flex items-center gap-2 overflow-x-auto pb-2">
            <button
              onClick={() => setSelectedDept('')}
              className={`px-3 py-1.5 rounded-full text-xs font-medium border transition ${
                selectedDept === '' ? 'bg-white/10 border-teal-400 text-teal-300' : 'border-white/10 text-slate-400 hover:text-white'
              }`}
            >
              All Departments
            </button>
            {departments.map((d) => (
              <button
                key={d.id}
                onClick={() => setSelectedDept(d.id)}
                className={`px-3 py-1.5 rounded-full text-xs font-medium border transition ${
                  selectedDept === d.id ? 'bg-white/10 border-teal-400 text-teal-300' : 'border-white/10 text-slate-400 hover:text-white'
                }`}
              >
                {d.name}
              </button>
            ))}
          </div>

          {/* Doctor Cards Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {doctors.map((doc) => (
              <div key={doc.id} className="glass-card p-6 rounded-3xl flex flex-col justify-between space-y-4">
                <div>
                  <div className="flex items-center gap-3">
                    <div className="h-12 w-12 rounded-2xl bg-gradient-to-tr from-teal-500/20 to-indigo-500/20 border border-teal-500/30 flex items-center justify-center text-teal-300">
                      <Stethoscope className="h-6 w-6" />
                    </div>
                    <div>
                      <h4 className="font-display font-bold text-slate-100 text-base">Dr. {doc.user?.name}</h4>
                      <p className="text-xs text-teal-400 font-medium">{doc.specialisation || 'General Practice'}</p>
                    </div>
                  </div>
                  <div className="mt-4 space-y-1 text-xs text-slate-400">
                    <p>Qualifications: {doc.qualifications || 'MBBS'}</p>
                    <p>Reg Number: {doc.registrationNumber}</p>
                    <p className="text-slate-200 font-semibold mt-2">Fee: ₹{doc.consultationFee || 500}</p>
                  </div>
                </div>

                <button
                  onClick={() => handleSelectDoctor(doc)}
                  className="w-full py-2.5 rounded-2xl btn-primary text-xs flex items-center justify-center gap-2"
                >
                  <Calendar className="h-4 w-4" />
                  <span>View Available Slots</span>
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {activeTab === 'appointments' && (
        <div className="space-y-4">
          {appointments.map((appt) => (
            <div key={appt.id} className="glass-panel p-5 rounded-2xl flex flex-col md:flex-row items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <div className="h-10 w-10 rounded-xl bg-indigo-500/20 border border-indigo-500/30 flex items-center justify-center text-indigo-300">
                  <Calendar className="h-5 w-5" />
                </div>
                <div>
                  <h4 className="font-bold text-sm text-slate-100">Dr. {appt.doctorProfile?.user?.name}</h4>
                  <p className="text-xs text-slate-400">{appt.department?.name} • {new Date(appt.startsAt).toLocaleString()}</p>
                  <span className="text-xs text-teal-400 font-medium">Source: {appt.source}</span>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <span className="px-3 py-1 rounded-full text-xs font-semibold bg-white/5 border border-white/10 text-slate-300">
                  {appt.status}
                </span>

                <button
                  onClick={() => handleViewPrescription(appt.id)}
                  className="px-3 py-1.5 rounded-xl bg-teal-500/20 border border-teal-500/30 text-teal-300 text-xs font-semibold flex items-center gap-1.5 hover:bg-teal-500/30"
                >
                  <FileText className="h-3.5 w-3.5" />
                  <span>Prescription</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Booking Modal */}
      {selectedDoctor && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-md p-4">
          <div className="glass-panel max-w-lg w-full p-6 rounded-3xl border border-white/10 space-y-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/10 pb-4">
              <div>
                <h3 className="font-display font-bold text-base text-slate-100">Book Appointment</h3>
                <p className="text-xs text-teal-400 font-medium">Dr. {selectedDoctor.user?.name}</p>
              </div>
              <button onClick={() => setSelectedDoctor(null)} className="text-slate-400 hover:text-white">
                <X className="h-5 w-5" />
              </button>
            </div>

            {loading ? (
              <div className="py-12 flex justify-center text-teal-400 gap-2 text-xs">
                <Loader2 className="h-5 w-5 animate-spin" />
                <span>Computing available slots...</span>
              </div>
            ) : (
              <div className="space-y-4">
                <span className="text-xs font-semibold text-slate-300 block">Select Bookable Slot</span>
                <div className="max-h-60 overflow-y-auto grid grid-cols-2 gap-2 pr-1">
                  {availableSlots
                    .filter((s) => s.available)
                    .map((s, idx) => (
                      <button
                        key={idx}
                        onClick={() => setBookingSlot(s)}
                        className={`p-2.5 rounded-xl border text-xs font-medium text-left transition ${
                          bookingSlot === s
                            ? 'bg-teal-500/20 border-teal-400 text-teal-200'
                            : 'bg-slate-900/60 border-white/5 text-slate-300 hover:border-teal-500/30'
                        }`}
                      >
                        {new Date(s.startsAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </button>
                    ))}
                </div>

                <button
                  onClick={handleBookSlot}
                  disabled={!bookingSlot || loading}
                  className="w-full py-3 rounded-2xl btn-primary text-xs font-bold flex items-center justify-center gap-2 mt-4"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  <span>Confirm Appointment</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Printable Prescription Modal */}
      {printData && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-md p-4">
          <div className="glass-panel max-w-2xl w-full p-6 rounded-3xl border border-white/10 space-y-6 shadow-2xl text-slate-100">
            <div className="flex items-center justify-between border-b border-white/10 pb-4">
              <h3 className="font-display font-bold text-lg text-teal-300">Digital Prescription Payload</h3>
              <button onClick={() => setPrintData(null)} className="text-slate-400 hover:text-white">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-4 text-xs">
              <div className="p-4 rounded-2xl bg-slate-900/60 border border-white/5 space-y-1">
                <p><strong>Clinic:</strong> {printData.clinic.name}</p>
                <p><strong>Doctor:</strong> Dr. {printData.doctor.name} ({printData.doctor.registrationNumber})</p>
                <p><strong>Patient:</strong> {printData.patient.name} (MRN: {printData.patient.mrn})</p>
                <p><strong>Digital Signature:</strong> {printData.isSigned ? `Signed at ${printData.signedAt}` : 'Draft (Unsigned)'}</p>
              </div>

              <div className="space-y-2">
                <span className="font-bold text-slate-200">Prescribed Medications:</span>
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-white/10 text-slate-400">
                      <th className="py-2">Drug Name</th>
                      <th className="py-2">Dosage</th>
                      <th className="py-2">Frequency</th>
                      <th className="py-2">Duration</th>
                    </tr>
                  </thead>
                  <tbody>
                    {printData.medications.map((m: any, idx: number) => (
                      <tr key={idx} className="border-b border-white/5">
                        <td className="py-2 font-medium">{m.drugName} {m.strength}</td>
                        <td className="py-2">{m.doseInstructions}</td>
                        <td className="py-2">{m.frequency}</td>
                        <td className="py-2">{m.durationDays} days</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <button
              onClick={() => window.print()}
              className="w-full py-2.5 rounded-xl btn-primary text-xs font-bold flex items-center justify-center gap-2"
            >
              <Printer className="h-4 w-4" />
              <span>Print Prescription</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
