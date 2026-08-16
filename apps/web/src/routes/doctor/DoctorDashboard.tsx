import React, { useState, useEffect } from 'react';
import { useAuth } from '../../lib/auth-context.js';
import { apiFetch } from '../../lib/api-client.js';
import {
  Users,
  PhoneCall,
  CheckCircle2,
  FileText,
  Plus,
  Trash2,
  ShieldCheck,
  Clock,
  Loader2,
  X,
  Stethoscope,
} from 'lucide-react';

export const DoctorDashboard: React.FC = () => {
  const { user } = useAuth();
  const [queue, setQueue] = useState<any[]>([]);
  const [activeEntry, setActiveEntry] = useState<any>(null);
  const [showConsultationModal, setShowConsultationModal] = useState(false);
  const [loading, setLoading] = useState(false);

  // Consultation Form State
  const [complaint, setComplaint] = useState('');
  const [findings, setFindings] = useState('');
  const [diagnosis, setDiagnosis] = useState('');
  const [advice, setAdvice] = useState('');
  const [signNow, setSignNow] = useState(true);

  // Prescription Items State
  const [rxItems, setRxItems] = useState<any[]>([
    { drugName: '', strength: '', doseInstructions: '', frequency: 'TDS (3x daily)', durationDays: 5 },
  ]);

  useEffect(() => {
    loadQueue();
    const interval = setInterval(loadQueue, 5000); // Poll queue every 5s
    return () => clearInterval(interval);
  }, []);

  const loadQueue = async () => {
    try {
      const res = await apiFetch('/queue');
      const queueList = res.queue || [];
      setQueue(queueList);

      // Find in-progress consultation if active
      const active = queueList.find((q: any) => q.appointment?.status === 'IN_PROGRESS');
      if (active) setActiveEntry(active);
    } catch {}
  };

  const handleCallNext = async () => {
    setLoading(true);
    try {
      const res = await apiFetch('/queue/call-next', { method: 'POST', body: JSON.stringify({}) });
      setActiveEntry(res.queueEntry);
      setShowConsultationModal(true);
      loadQueue();
    } catch (err: any) {
      alert(`Call-Next error: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  const handleAddRxRow = () => {
    setRxItems((prev) => [
      ...prev,
      { drugName: '', strength: '', doseInstructions: '', frequency: 'BD (2x daily)', durationDays: 5 },
    ]);
  };

  const handleRemoveRxRow = (index: number) => {
    setRxItems((prev) => prev.filter((_, i) => i !== index));
  };

  const handleRxChange = (index: number, field: string, value: any) => {
    setRxItems((prev) => {
      const updated = [...prev];
      updated[index][field] = value;
      return updated;
    });
  };

  const handleSubmitConsultation = async () => {
    if (!activeEntry || !complaint.trim()) {
      alert('Please fill in the chief complaint');
      return;
    }
    setLoading(true);

    try {
      // 1. Record Consultation
      const consultRes = await apiFetch('/consultations', {
        method: 'POST',
        body: JSON.stringify({
          appointmentId: activeEntry.appointmentId,
          complaint,
          findings,
          diagnosis,
          advice,
          signNow,
        }),
      });

      // 2. Record Prescription if items exist
      const validItems = rxItems.filter((item) => item.drugName.trim());
      if (validItems.length > 0) {
        await apiFetch('/prescriptions', {
          method: 'POST',
          body: JSON.stringify({
            consultationId: consultRes.consultation.id,
            items: validItems,
            signNow,
          }),
        });
      }

      // 3. Complete Queue Entry
      await apiFetch('/queue/complete', {
        method: 'POST',
        body: JSON.stringify({ appointmentId: activeEntry.appointmentId }),
      });

      alert('✅ Consultation & Prescription recorded and signed!');
      setShowConsultationModal(false);
      setActiveEntry(null);
      setComplaint('');
      setFindings('');
      setDiagnosis('');
      setAdvice('');
      setRxItems([{ drugName: '', strength: '', doseInstructions: '', frequency: 'TDS', durationDays: 5 }]);
      loadQueue();
    } catch (err: any) {
      alert(`Error saving consultation: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 lg:px-8 py-8 space-y-6">
      {/* Header Banner */}
      <div className="flex flex-col md:flex-row items-center justify-between gap-4 bg-white border border-slate-200 p-6 rounded-2xl shadow-xs">
        <div>
          <span className="text-[11px] font-bold tracking-wider text-blue-700 bg-blue-50 border border-blue-200 px-2.5 py-0.5 rounded-md uppercase">
            Doctor Practitioner Console
          </span>
          <h2 className="font-display text-2xl font-bold text-slate-900 mt-2">Welcome, Dr. {user?.name}</h2>
          <p className="text-xs text-slate-500 font-medium">Live OPD consultation queue and digital prescription recorder.</p>
        </div>

        <button
          onClick={handleCallNext}
          disabled={loading}
          className="py-3 px-6 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-2 shadow-xs transition-all disabled:opacity-50"
        >
          {loading ? (
            <Loader2 className="h-5 w-5 animate-spin" />
          ) : (
            <>
              <PhoneCall className="h-4 w-4 text-blue-400" />
              <span>Call Next Patient</span>
            </>
          )}
        </button>
      </div>

      {/* Queue List Table */}
      <div className="bg-white border border-slate-200 p-6 rounded-2xl space-y-4 shadow-xs">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <h3 className="font-display font-bold text-base text-slate-900 flex items-center gap-2">
            <Users className="h-5 w-5 text-blue-600" />
            <span>Today's Patient Queue ({queue.length})</span>
          </h3>
          <span className="text-xs text-slate-400 font-medium">Auto-refreshing every 5s</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500 font-bold uppercase tracking-wider bg-slate-50">
                <th className="py-3 px-4">Pos</th>
                <th className="py-3 px-4">Patient Name</th>
                <th className="py-3 px-4">MRN</th>
                <th className="py-3 px-4">Scheduled Slot</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Action</th>
              </tr>
            </thead>
            <tbody>
              {queue.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-400 font-medium">
                    No patients currently checked in for today's queue.
                  </td>
                </tr>
              ) : (
                queue.map((item) => (
                  <tr key={item.id} className="border-b border-slate-100 hover:bg-slate-50/80 transition-all">
                    <td className="py-3.5 px-4 font-bold text-blue-600">#{item.position}</td>
                    <td className="py-3.5 px-4 font-bold text-slate-900">
                      {item.appointment?.patientProfile?.user?.name}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-slate-500">{item.appointment?.patientProfile?.mrn}</td>
                    <td className="py-3.5 px-4 text-slate-700 font-medium">
                      {new Date(item.appointment?.startsAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </td>
                    <td className="py-3.5 px-4">
                      <span
                        className={`px-2.5 py-1 rounded-full text-xs font-semibold ${
                          item.appointment?.status === 'IN_PROGRESS'
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-amber-50 text-amber-700 border border-amber-200'
                        }`}
                      >
                        {item.appointment?.status}
                      </span>
                    </td>
                    <td className="py-3.5 px-4">
                      {item.appointment?.status === 'IN_PROGRESS' && (
                        <button
                          onClick={() => {
                            setActiveEntry(item);
                            setShowConsultationModal(true);
                          }}
                          className="px-3 py-1.5 rounded-xl bg-slate-900 text-white font-bold text-xs hover:bg-slate-800 transition-all shadow-2xs"
                        >
                          Record Consult
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Consultation Recording Modal */}
      {showConsultationModal && activeEntry && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
          <div className="bg-white max-w-3xl w-full p-6 rounded-3xl border border-slate-200 space-y-5 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div>
                <h3 className="font-display font-bold text-lg text-slate-900">
                  Consultation — {activeEntry.appointment?.patientProfile?.user?.name}
                </h3>
                <p className="text-xs text-blue-600 font-bold">
                  MRN: {activeEntry.appointment?.patientProfile?.mrn}
                </p>
              </div>
              <button onClick={() => setShowConsultationModal(false)} className="text-slate-400 hover:text-slate-600">
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Clinical Notes Form */}
            <div className="space-y-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Chief Complaint *</label>
                <textarea
                  value={complaint}
                  onChange={(e) => setComplaint(e.target.value)}
                  placeholder="Patient complaint details..."
                  className="w-full h-20 p-3 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 font-medium focus:bg-white focus:outline-none focus:border-blue-600"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Clinical Findings</label>
                  <textarea
                    value={findings}
                    onChange={(e) => setFindings(e.target.value)}
                    placeholder="Physical examination & vital signs..."
                    className="w-full h-20 p-3 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 font-medium focus:bg-white focus:outline-none focus:border-blue-600"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Diagnosis</label>
                  <textarea
                    value={diagnosis}
                    onChange={(e) => setDiagnosis(e.target.value)}
                    placeholder="Clinical diagnosis..."
                    className="w-full h-20 p-3 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 font-medium focus:bg-white focus:outline-none focus:border-blue-600"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Treatment Advice</label>
                <textarea
                  value={advice}
                  onChange={(e) => setAdvice(e.target.value)}
                  placeholder="General medical advice, lifestyle modifications..."
                  className="w-full h-16 p-3 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 font-medium focus:bg-white focus:outline-none focus:border-blue-600"
                />
              </div>

              {/* Digital Prescription Section */}
              <div className="border-t border-slate-100 pt-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-900 flex items-center gap-1.5">
                    <FileText className="h-4 w-4 text-blue-600" />
                    <span>Digital Prescription Builder</span>
                  </span>
                  <button
                    onClick={handleAddRxRow}
                    className="px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100 text-xs font-bold flex items-center gap-1"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add Drug</span>
                  </button>
                </div>

                {rxItems.map((item, idx) => (
                  <div key={idx} className="p-3 rounded-2xl bg-slate-50 border border-slate-200 grid grid-cols-1 md:grid-cols-5 gap-2 items-center">
                    <input
                      type="text"
                      placeholder="Drug Name (e.g. Paracetamol)"
                      value={item.drugName}
                      onChange={(e) => handleRxChange(idx, 'drugName', e.target.value)}
                      className="p-2 bg-white border border-slate-200 rounded-lg text-xs md:col-span-2 font-medium"
                    />
                    <input
                      type="text"
                      placeholder="Dose (e.g. 1 tab)"
                      value={item.doseInstructions}
                      onChange={(e) => handleRxChange(idx, 'doseInstructions', e.target.value)}
                      className="p-2 bg-white border border-slate-200 rounded-lg text-xs font-medium"
                    />
                    <input
                      type="text"
                      placeholder="Freq (e.g. TDS)"
                      value={item.frequency}
                      onChange={(e) => handleRxChange(idx, 'frequency', e.target.value)}
                      className="p-2 bg-white border border-slate-200 rounded-lg text-xs font-medium"
                    />
                    <div className="flex items-center gap-1">
                      <input
                        type="number"
                        placeholder="Days"
                        value={item.durationDays}
                        onChange={(e) => handleRxChange(idx, 'durationDays', Number(e.target.value))}
                        className="w-16 p-2 bg-white border border-slate-200 rounded-lg text-xs font-medium"
                      />
                      <button
                        onClick={() => handleRemoveRxRow(idx)}
                        className="p-2 text-rose-500 hover:text-rose-700"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {/* Digital Signature Checkbox */}
              <div className="flex items-center gap-2 pt-2">
                <input
                  type="checkbox"
                  id="signNow"
                  checked={signNow}
                  onChange={(e) => setSignNow(e.target.checked)}
                  className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                />
                <label htmlFor="signNow" className="text-xs text-slate-700 font-bold cursor-pointer flex items-center gap-1">
                  <ShieldCheck className="h-4 w-4 text-emerald-600" />
                  <span>Digitally Sign & Lock Record Immediately</span>
                </label>
              </div>
            </div>

            <button
              onClick={handleSubmitConsultation}
              disabled={loading}
              className="w-full py-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center justify-center gap-2 mt-4 shadow-xs"
            >
              {loading ? <Loader2 className="h-5 w-5 animate-spin" /> : <CheckCircle2 className="h-5 w-5" />}
              <span>Save & Complete Consultation</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

