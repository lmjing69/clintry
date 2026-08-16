import React, { useEffect, useState } from 'react';
import { apiFetch } from '../../lib/api-client.js';
import { Users, Clock, Sparkles } from 'lucide-react';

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
    <div className="bg-white border border-blue-200 rounded-2xl p-4 md:p-5 shadow-xs mb-6 relative overflow-hidden">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 relative z-10">
        {/* Left Status Badge */}
        <div className="flex items-center gap-3">
          <div className="p-3 rounded-2xl bg-blue-50 border border-blue-200 text-blue-600 relative">
            <Users className="h-5 w-5" />
            <span className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-blue-600 rounded-full animate-ping"></span>
          </div>

          <div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-blue-700 bg-blue-50 px-2 py-0.5 rounded-md border border-blue-200 flex items-center gap-1">
                <Sparkles className="h-3 w-3" /> Live OPD Tracker
              </span>
            </div>
            <h4 className="text-sm md:text-base font-bold text-slate-900 font-display mt-0.5">
              {queueData.doctorName}
            </h4>
            <p className="text-xs text-slate-500 font-medium">{queueData.departmentName}</p>
          </div>
        </div>

        {/* Right Counters */}
        <div className="flex items-center gap-3 w-full sm:w-auto justify-between sm:justify-end border-t sm:border-t-0 pt-3 sm:pt-0 border-slate-100">
          {/* Position Count */}
          <div className="text-center bg-slate-50 border border-slate-200 px-4 py-2 rounded-xl">
            <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
              Position Ahead
            </span>
            <span className="text-lg font-extrabold font-display text-slate-900">
              #{queueData.positionAhead + 1}
            </span>
          </div>

          {/* Est Wait */}
          <div className="text-center bg-blue-50 border border-blue-200 px-4 py-2 rounded-xl">
            <span className="text-[10px] font-bold text-blue-700 uppercase tracking-wider block">
              Est. Wait Time
            </span>
            <span className="text-lg font-extrabold font-display text-blue-700 flex items-center justify-center gap-1">
              <Clock className="h-4 w-4" />
              ~{queueData.estimatedWaitMinutes}m
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
