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
    <div className="max-w-7xl mx-auto px-4 lg:px-8 py-8 space-y-6">
      {/* Header */}
      <div className="bg-white border border-slate-200 p-6 rounded-2xl flex items-center justify-between shadow-xs">
        <div>
          <span className="text-[11px] font-bold tracking-wider text-amber-700 bg-amber-50 border border-amber-200 px-2.5 py-0.5 rounded-md uppercase">
            Front Desk Operations
          </span>
          <h2 className="font-display text-2xl font-bold text-slate-900 mt-2">Receptionist Console</h2>
          <p className="text-xs text-slate-500 font-medium">Walk-in patient registration, desk booking, and queue check-in.</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Walk-in Registration Panel */}
        <div className="bg-white border border-slate-200 p-6 rounded-2xl space-y-5 shadow-xs">
          <h3 className="font-display font-bold text-base text-slate-900 flex items-center gap-2">
            <UserPlus className="h-5 w-5 text-amber-600" />
            <span>Fast Walk-In Patient Registration</span>
          </h3>

          <form onSubmit={handleRegisterWalkIn} className="space-y-4 text-xs">
            <div>
              <label className="block font-bold text-slate-700 mb-1">Full Name *</label>
              <input
                type="text"
                required
                value={regName}
                onChange={(e) => setRegName(e.target.value)}
                placeholder="Patient's Full Name"
                className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 font-medium focus:bg-white focus:outline-none focus:border-blue-600"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Phone Number</label>
                <input
                  type="text"
                  placeholder="+919876543210"
                  value={regPhone}
                  onChange={(e) => setRegPhone(e.target.value)}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 font-medium focus:bg-white focus:outline-none focus:border-blue-600"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Email</label>
                <input
                  type="email"
                  placeholder="patient@example.com"
                  value={regEmail}
                  onChange={(e) => setRegEmail(e.target.value)}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 font-medium focus:bg-white focus:outline-none focus:border-blue-600"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Date of Birth *</label>
                <input
                  type="date"
                  required
                  value={regDob}
                  onChange={(e) => setRegDob(e.target.value)}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 font-medium focus:bg-white focus:outline-none focus:border-blue-600"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Gender *</label>
                <select
                  value={regGender}
                  onChange={(e) => setRegGender(e.target.value)}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 font-medium focus:bg-white focus:outline-none focus:border-blue-600"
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
              className="w-full py-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center justify-center gap-2 mt-4 shadow-xs"
            >
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserPlus className="h-4 w-4" />}
              <span>Register Patient Profile (No Password Needed)</span>
            </button>
          </form>
        </div>

        {/* On-Behalf Desk Booking Panel */}
        <div className="bg-white border border-slate-200 p-6 rounded-2xl space-y-5 shadow-xs">
          <h3 className="font-display font-bold text-base text-slate-900 flex items-center gap-2">
            <Calendar className="h-5 w-5 text-blue-600" />
            <span>Book Appointment On Behalf of Patient</span>
          </h3>

          <form onSubmit={handleBookDeskAppointment} className="space-y-4 text-xs">
            <div>
              <label className="block font-bold text-slate-700 mb-1">Select Patient Profile *</label>
              <select
                required
                value={selectedPatientId}
                onChange={(e) => setSelectedPatientId(e.target.value)}
                className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 font-medium focus:bg-white focus:outline-none focus:border-blue-600"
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
              <label className="block font-bold text-slate-700 mb-1">Select Doctor *</label>
              <select
                required
                value={selectedDoctorId}
                onChange={(e) => setSelectedDoctorId(e.target.value)}
                className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 font-medium focus:bg-white focus:outline-none focus:border-blue-600"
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
              <label className="block font-bold text-slate-700 mb-1">Start Date & Time *</label>
              <input
                type="datetime-local"
                required
                value={bookingStartsAt}
                onChange={(e) => setBookingStartsAt(e.target.value)}
                className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 font-medium focus:bg-white focus:outline-none focus:border-blue-600"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center justify-center gap-2 mt-4 shadow-xs"
            >
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
              <span>Book Appointment (Source: FRONT_DESK)</span>
            </button>
          </form>
        </div>
      </div>

      {/* Today's Scheduled Appointments Desk Check-in Console */}
      <div className="bg-white border border-slate-200 p-6 rounded-2xl space-y-4 shadow-xs">
        <h3 className="font-display font-bold text-base text-slate-900 flex items-center gap-2">
          <UserCheck className="h-5 w-5 text-emerald-600" />
          <span>Desk Check-In Console</span>
        </h3>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500 uppercase tracking-wider font-bold bg-slate-50">
                <th className="py-3 px-4">Patient Name</th>
                <th className="py-3 px-4">Doctor</th>
                <th className="py-3 px-4">Time</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Check-In Action</th>
              </tr>
            </thead>
            <tbody>
              {appointments.map((appt) => (
                <tr key={appt.id} className="border-b border-slate-100 hover:bg-slate-50 transition-all">
                  <td className="py-3.5 px-4 font-bold text-slate-900">{appt.patientProfile?.user?.name}</td>
                  <td className="py-3.5 px-4 font-semibold text-slate-700">Dr. {appt.doctorProfile?.user?.name}</td>
                  <td className="py-3.5 px-4 text-slate-500">{new Date(appt.startsAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</td>
                  <td className="py-3.5 px-4">
                    <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-100 border border-slate-200 text-slate-800">
                      {appt.status}
                    </span>
                  </td>
                  <td className="py-3.5 px-4">
                    {appt.status === 'SCHEDULED' && (
                      <button
                        onClick={() => handleInstantCheckIn(appt.id)}
                        className="px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 font-bold hover:bg-emerald-100 transition-all shadow-2xs"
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

