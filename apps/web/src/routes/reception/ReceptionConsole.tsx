import { useState, useEffect, type FormEvent } from 'react';
import { apiFetch } from '../../lib/api-client.js';
import {
  UserPlus,
  Calendar,
  CheckCircle2,
  Search,
  UserCheck,
  Building2,
  Clock,
  Loader2,
} from 'lucide-react';

export const ReceptionConsole = () => {
  const [patients, setPatients] = useState<any[]>([]);
  const [doctors, setDoctors] = useState<any[]>([]);
  const [appointments, setAppointments] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  // Walk-in Registration Form
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regDob, setRegDob] = useState('1995-01-01');
  const [regGender, setRegGender] = useState('MALE');

  // Booking Form
  const [selectedPatientId, setSelectedPatientId] = useState('');
  const [selectedDoctorId, setSelectedDoctorId] = useState('');
  const [selectedDeptId, setSelectedDeptId] = useState('');
  const [bookingStartsAt, setBookingStartsAt] = useState('');

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    try {
      const [patRes, docRes, apptRes] = await Promise.all([
        apiFetch('/patients'),
        apiFetch('/doctors'),
        apiFetch('/appointments'),
      ]);
      setPatients(patRes.patients || []);
      setDoctors(docRes.doctors || []);
      setAppointments(apptRes.items || []);
    } catch {}
  };

  const handleRegisterWalkIn = async (e: FormEvent) => {
    e.preventDefault();
    if (!regName.trim()) return;
    setLoading(true);

    try {
      const res = await apiFetch('/patients/walk-in', {
        method: 'POST',
        body: JSON.stringify({
          name: regName,
          email: regEmail || undefined,
          phone: regPhone || undefined,
          dateOfBirth: regDob,
          gender: regGender,
        }),
      });

      alert(`✅ Patient Profile Registered! MRN: ${res.patient.mrn}`);
      setRegName('');
      setRegEmail('');
      setRegPhone('');
      loadData();
    } catch (err: any) {
      alert(`Registration failed: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  const handleBookDeskAppointment = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedPatientId || !selectedDoctorId || !bookingStartsAt) {
      alert('Please fill in patient, doctor, and start date/time.');
      return;
    }
    setLoading(true);

    try {
      const doc = doctors.find((d) => d.id === selectedDoctorId);
      const deptId = selectedDeptId || doc?.doctorDepartments[0]?.departmentId;

      const startsAtDate = new Date(bookingStartsAt);
      const endsAtDate = new Date(startsAtDate.getTime() + 15 * 60 * 1000);

      await apiFetch('/appointments', {
        method: 'POST',
        body: JSON.stringify({
          patientProfileId: selectedPatientId,
          doctorProfileId: selectedDoctorId,
          departmentId: deptId,
          startsAt: startsAtDate.toISOString(),
          endsAt: endsAtDate.toISOString(),
          source: 'FRONT_DESK',
          notes: 'Booked at Reception Desk',
        }),
      });

      alert('✅ Appointment successfully booked by Front Desk!');
      setSelectedPatientId('');
      setSelectedDoctorId('');
      setBookingStartsAt('');
      loadData();
    } catch (err: any) {
      alert(`Desk booking error: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  const handleInstantCheckIn = async (appointmentId: string) => {
    try {
      await apiFetch('/queue/check-in', {
        method: 'POST',
        body: JSON.stringify({ appointmentId }),
      });
      alert('✅ Patient checked in to queue!');
      loadData();
    } catch (err: any) {
      alert(`Check-in error: ${err.message}`);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 lg:px-8 py-8 space-y-8">
      {/* Header */}
      <div className="glass-panel p-6 rounded-3xl border border-white/10 flex items-center justify-between">
        <div>
          <span className="text-xs font-bold tracking-wider text-amber-400 uppercase">Front Desk Operations</span>
          <h2 className="font-display text-2xl font-bold text-slate-100">Receptionist Console</h2>
          <p className="text-xs text-slate-400">Walk-in patient registration, desk booking, and queue check-in.</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Walk-in Registration Panel */}
        <div className="glass-panel p-6 rounded-3xl border border-white/10 space-y-6">
          <h3 className="font-display font-bold text-base text-slate-100 flex items-center gap-2">
            <UserPlus className="h-5 w-5 text-amber-400" />
            <span>Fast Walk-In Patient Registration</span>
          </h3>

          <form onSubmit={handleRegisterWalkIn} className="space-y-4 text-xs">
            <div>
              <label className="block font-semibold text-slate-300 mb-1">Full Name *</label>
              <input
                type="text"
                required
                value={regName}
                onChange={(e) => setRegName(e.target.value)}
                placeholder="Patient's Full Name"
                className="w-full p-2.5 glass-input rounded-xl"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-300 mb-1">Phone Number</label>
                <input
                  type="text"
                  placeholder="+919876543210"
                  value={regPhone}
                  onChange={(e) => setRegPhone(e.target.value)}
                  className="w-full p-2.5 glass-input rounded-xl"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-300 mb-1">Email</label>
                <input
                  type="email"
                  placeholder="patient@example.com"
                  value={regEmail}
                  onChange={(e) => setRegEmail(e.target.value)}
                  className="w-full p-2.5 glass-input rounded-xl"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-300 mb-1">Date of Birth *</label>
                <input
                  type="date"
                  required
                  value={regDob}
                  onChange={(e) => setRegDob(e.target.value)}
                  className="w-full p-2.5 glass-input rounded-xl"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-300 mb-1">Gender *</label>
                <select
                  value={regGender}
                  onChange={(e) => setRegGender(e.target.value)}
                  className="w-full p-2.5 glass-input rounded-xl"
                >
                  <option value="MALE">Male</option>
                  <option value="FEMALE">Female</option>
                  <option value="OTHER">Other</option>
                </select>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 rounded-2xl btn-primary text-xs font-bold flex items-center justify-center gap-2 mt-4"
            >
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserPlus className="h-4 w-4" />}
              <span>Register Patient Profile (No Password Needed)</span>
            </button>
          </form>
        </div>

        {/* On-Behalf Desk Booking Panel */}
        <div className="glass-panel p-6 rounded-3xl border border-white/10 space-y-6">
          <h3 className="font-display font-bold text-base text-slate-100 flex items-center gap-2">
            <Calendar className="h-5 w-5 text-teal-400" />
            <span>Book Appointment On Behalf of Patient</span>
          </h3>

          <form onSubmit={handleBookDeskAppointment} className="space-y-4 text-xs">
            <div>
              <label className="block font-semibold text-slate-300 mb-1">Select Patient Profile *</label>
              <select
                required
                value={selectedPatientId}
                onChange={(e) => setSelectedPatientId(e.target.value)}
                className="w-full p-2.5 glass-input rounded-xl"
              >
                <option value="">-- Choose Registered Patient --</option>
                {patients.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.user?.name} (MRN: {p.mrn})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-300 mb-1">Select Doctor *</label>
              <select
                required
                value={selectedDoctorId}
                onChange={(e) => setSelectedDoctorId(e.target.value)}
                className="w-full p-2.5 glass-input rounded-xl"
              >
                <option value="">-- Choose Doctor --</option>
                {doctors.map((d) => (
                  <option key={d.id} value={d.id}>
                    Dr. {d.user?.name} ({d.specialisation})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-300 mb-1">Start Date & Time *</label>
              <input
                type="datetime-local"
                required
                value={bookingStartsAt}
                onChange={(e) => setBookingStartsAt(e.target.value)}
                className="w-full p-2.5 glass-input rounded-xl"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 rounded-2xl btn-primary text-xs font-bold flex items-center justify-center gap-2 mt-4"
            >
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
              <span>Book Appointment (Source: FRONT_DESK)</span>
            </button>
          </form>
        </div>
      </div>

      {/* Today's Scheduled Appointments Desk Check-in Console */}
      <div className="glass-panel p-6 rounded-3xl border border-white/10 space-y-4">
        <h3 className="font-display font-bold text-base text-slate-100 flex items-center gap-2">
          <UserCheck className="h-5 w-5 text-emerald-400" />
          <span>Desk Check-In Console</span>
        </h3>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-white/10 text-slate-400 uppercase tracking-wider font-semibold">
                <th className="py-3 px-4">Patient Name</th>
                <th className="py-3 px-4">Doctor</th>
                <th className="py-3 px-4">Time</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Check-In Action</th>
              </tr>
            </thead>
            <tbody>
              {appointments.map((appt) => (
                <tr key={appt.id} className="border-b border-white/5 hover:bg-white/5 transition">
                  <td className="py-3.5 px-4 font-semibold text-slate-200">{appt.patientProfile?.user?.name}</td>
                  <td className="py-3.5 px-4 text-slate-300">Dr. {appt.doctorProfile?.user?.name}</td>
                  <td className="py-3.5 px-4 text-slate-400">{new Date(appt.startsAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</td>
                  <td className="py-3.5 px-4">
                    <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-white/5 border border-white/10 text-slate-300">
                      {appt.status}
                    </span>
                  </td>
                  <td className="py-3.5 px-4">
                    {appt.status === 'SCHEDULED' && (
                      <button
                        onClick={() => handleInstantCheckIn(appt.id)}
                        className="px-3 py-1.5 rounded-xl bg-emerald-500/20 border border-emerald-500/30 text-emerald-300 font-bold hover:bg-emerald-500/30 transition"
                      >
                        Check-In Now
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
