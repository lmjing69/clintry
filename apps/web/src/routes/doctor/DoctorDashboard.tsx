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
    <div className="max-w-7xl mx-auto px-4 lg:px-8 py-8 space-y-8">
      {/* Header Banner */}
      <div className="flex flex-col md:flex-row items-center justify-between gap-4 glass-panel p-6 rounded-3xl border border-white/10">
        <div>
          <span className="text-xs font-bold tracking-wider text-teal-400 uppercase">Doctor Practitioner Console</span>
          <h2 className="font-display text-2xl font-bold text-slate-100">Welcome, Dr. {user?.name}</h2>
          <p className="text-xs text-slate-400">Live consultation queue and digital prescription recorder.</p>
        </div>

        <button
          onClick={handleCallNext}
          disabled={loading}
          className="py-3 px-6 rounded-2xl btn-primary text-xs font-bold flex items-center gap-2 shadow-xl shadow-teal-500/20"
        >
          {loading ? (
            <Loader2 className="h-5 w-5 animate-spin" />
          ) : (
            <>
              <PhoneCall className="h-5 w-5 animate-pulse" />
              <span>Call Next Patient</span>
            </>
          )}
        </button>
      </div>

      {/* Queue List Table */}
      <div className="glass-panel p-6 rounded-3xl border border-white/10 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-display font-bold text-base text-slate-100 flex items-center gap-2">
            <Users className="h-5 w-5 text-teal-400" />
            <span>Today's Patient Queue ({queue.length})</span>
          </h3>
          <span className="text-xs text-slate-400">Auto-refreshing every 5s</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-white/10 text-slate-400 font-semibold uppercase tracking-wider">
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
                  <td colSpan={6} className="py-8 text-center text-slate-500">
                    No patients currently checked in for today's queue.
                  </td>
                </tr>
              ) : (
                queue.map((item) => (
                  <tr key={item.id} className="border-b border-white/5 hover:bg-white/5 transition">
                    <td className="py-3.5 px-4 font-bold text-teal-400">#{item.position}</td>
                    <td className="py-3.5 px-4 font-semibold text-slate-200">
                      {item.appointment?.patientProfile?.user?.name}
                    </td>
                    <td className="py-3.5 px-4 text-slate-400">{item.appointment?.patientProfile?.mrn}</td>
                    <td className="py-3.5 px-4 text-slate-300">
                      {new Date(item.appointment?.startsAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </td>
                    <td className="py-3.5 px-4">
                      <span
                        className={`px-2.5 py-1 rounded-full text-xs font-semibold ${
                          item.appointment?.status === 'IN_PROGRESS'
                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                            : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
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
                          className="px-3 py-1.5 rounded-xl bg-teal-500 text-slate-950 font-bold hover:bg-teal-400 transition"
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
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-md p-4">
          <div className="glass-panel max-w-3xl w-full p-6 rounded-3xl border border-white/10 space-y-6 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-white/10 pb-4">
              <div>
                <h3 className="font-display font-bold text-lg text-slate-100">
                  Consultation — {activeEntry.appointment?.patientProfile?.user?.name}
                </h3>
                <p className="text-xs text-teal-400 font-medium">
                  MRN: {activeEntry.appointment?.patientProfile?.mrn}
                </p>
              </div>
              <button onClick={() => setShowConsultationModal(false)} className="text-slate-400 hover:text-white">
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Clinical Notes Form */}
            <div className="space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-200 mb-1">Chief Complaint *</label>
                <textarea
                  value={complaint}
                  onChange={(e) => setComplaint(e.target.value)}
                  placeholder="Patient complaint details..."
                  className="w-full h-20 p-3 glass-input rounded-xl"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-slate-200 mb-1">Clinical Findings</label>
                  <textarea
                    value={findings}
                    onChange={(e) => setFindings(e.target.value)}
                    placeholder="Physical examination & vital signs..."
                    className="w-full h-20 p-3 glass-input rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-200 mb-1">Diagnosis</label>
                  <textarea
                    value={diagnosis}
                    onChange={(e) => setDiagnosis(e.target.value)}
                    placeholder="Clinical diagnosis..."
                    className="w-full h-20 p-3 glass-input rounded-xl"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-200 mb-1">Treatment Advice</label>
                <textarea
                  value={advice}
                  onChange={(e) => setAdvice(e.target.value)}
                  placeholder="General medical advice, lifestyle modifications..."
                  className="w-full h-16 p-3 glass-input rounded-xl"
                />
              </div>

              {/* Digital Prescription Section */}
              <div className="border-t border-white/10 pt-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-200 flex items-center gap-1.5">
                    <FileText className="h-4 w-4 text-teal-400" />
                    <span>Digital Prescription Builder</span>
                  </span>
                  <button
                    onClick={handleAddRxRow}
                    className="px-2.5 py-1 rounded-lg bg-teal-500/20 text-teal-300 hover:bg-teal-500/30 text-xs font-semibold flex items-center gap-1"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add Drug</span>
                  </button>
                </div>

                {rxItems.map((item, idx) => (
                  <div key={idx} className="p-3 rounded-2xl bg-slate-900/60 border border-white/5 grid grid-cols-1 md:grid-cols-5 gap-2 items-center">
                    <input
                      type="text"
                      placeholder="Drug Name (e.g. Paracetamol)"
                      value={item.drugName}
                      onChange={(e) => handleRxChange(idx, 'drugName', e.target.value)}
                      className="p-2 glass-input rounded-lg text-xs md:col-span-2"
                    />
                    <input
                      type="text"
                      placeholder="Dose (e.g. 1 tab)"
                      value={item.doseInstructions}
                      onChange={(e) => handleRxChange(idx, 'doseInstructions', e.target.value)}
                      className="p-2 glass-input rounded-lg text-xs"
                    />
                    <input
                      type="text"
                      placeholder="Freq (e.g. TDS)"
                      value={item.frequency}
                      onChange={(e) => handleRxChange(idx, 'frequency', e.target.value)}
                      className="p-2 glass-input rounded-lg text-xs"
                    />
                    <div className="flex items-center gap-1">
                      <input
                        type="number"
                        placeholder="Days"
                        value={item.durationDays}
                        onChange={(e) => handleRxChange(idx, 'durationDays', Number(e.target.value))}
                        className="w-16 p-2 glass-input rounded-lg text-xs"
                      />
                      <button
                        onClick={() => handleRemoveRxRow(idx)}
                        className="p-2 text-rose-400 hover:text-rose-300"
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
                  className="rounded border-white/20 bg-slate-900 text-teal-500 focus:ring-teal-500"
                />
                <label htmlFor="signNow" className="text-xs text-slate-300 font-medium cursor-pointer flex items-center gap-1">
                  <ShieldCheck className="h-4 w-4 text-emerald-400" />
                  <span>Digitally Sign & Lock Record Immediately</span>
                </label>
              </div>
            </div>

            <button
              onClick={handleSubmitConsultation}
              disabled={loading}
              className="w-full py-3 rounded-2xl btn-primary text-xs font-bold flex items-center justify-center gap-2 mt-4"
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
