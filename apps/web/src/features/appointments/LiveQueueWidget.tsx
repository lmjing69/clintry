import React, { useEffect, useState } from 'react';
import { apiFetch } from '../../lib/api-client.js';
import { Users, Clock, CheckCircle2, AlertCircle, RefreshCw, Sparkles } from 'lucide-react';

interface QueuePositionData {
  appointmentId: string;
  doctorName: string;
  departmentName: string;
  status: string;
  positionAhead: number;
  estimatedWaitMinutes: number;
  expectedConsultationMinutes: number;
}

export const LiveQueueWidget: React.FC = () => {
  const [queueData, setQueueData] = useState<QueuePositionData | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchPosition = async () => {
    try {
      const res = await apiFetch<any>('/queue/my-position');
      if (res && res.appointmentId) {
        setQueueData(res);
      } else {
        setQueueData(null);
      }
    } catch {
      setQueueData(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPosition();
    const interval = setInterval(fetchPosition, 15000); // refresh every 15s
    return () => clearInterval(interval);
  }, []);

  if (loading || !queueData) return null;

  return (
    <div className="bg-gradient-to-r from-teal-950/60 via-slate-900 to-emerald-950/60 border border-teal-500/30 rounded-2xl p-4 md:p-5 backdrop-blur-xl shadow-xl mb-6 relative overflow-hidden">
      <div className="absolute top-0 right-0 w-32 h-32 bg-teal-500/10 rounded-full blur-2xl pointer-events-none"></div>

      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 relative z-10">
        {/* Left Status Badge */}
        <div className="flex items-center gap-3">
          <div className="p-3 rounded-2xl bg-teal-500/20 border border-teal-500/40 text-teal-300 relative">
            <Users className="h-6 w-6" />
            <span className="absolute -top-1 -right-1 w-3 h-3 bg-emerald-400 rounded-full animate-ping"></span>
          </div>

          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-emerald-400 flex items-center gap-1">
                <Sparkles className="h-3 w-3" /> Live OPD Queue Tracker
              </span>
            </div>
            <h4 className="text-sm md:text-base font-bold text-slate-100 font-display">
              {queueData.doctorName}
            </h4>
            <p className="text-xs text-slate-400">{queueData.departmentName}</p>
          </div>
        </div>

        {/* Right Counters */}
        <div className="flex items-center gap-4 w-full sm:w-auto justify-between sm:justify-end border-t sm:border-t-0 pt-3 sm:pt-0 border-slate-800">
          {/* Position Count */}
          <div className="text-center bg-slate-950/70 border border-slate-800 px-4 py-2 rounded-xl">
            <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider block">
              Position Ahead
            </span>
            <span className="text-lg font-bold font-display text-teal-300">
              #{queueData.positionAhead + 1}
            </span>
          </div>

          {/* Est Wait */}
          <div className="text-center bg-slate-950/70 border border-slate-800 px-4 py-2 rounded-xl">
            <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider block">
              Est. Wait Time
            </span>
            <span className="text-lg font-bold font-display text-emerald-400 flex items-center justify-center gap-1">
              <Clock className="h-4 w-4" />
              ~{queueData.estimatedWaitMinutes}m
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
