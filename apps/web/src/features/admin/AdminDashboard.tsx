import React, { useState, useEffect } from 'react';
import { apiFetch } from '../../lib/api-client.js';
import {
  BarChart3,
  TrendingUp,
  Download,
  Users,
  Building2,
  Stethoscope,
  Clock,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Loader2,
  Plus,
} from 'lucide-react';

export const AdminDashboard: React.FC = () => {
  const [metrics, setMetrics] = useState<any>(null);
  const [deptDemand, setDeptDemand] = useState<any[]>([]);
  const [doctorUtil, setDoctorUtil] = useState<any[]>([]);
  const [waitTimeAcc, setWaitTimeAcc] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadAnalytics();
  }, []);

  const loadAnalytics = async () => {
    setLoading(true);
    try {
      const [overviewRes, deptRes, docRes, wtRes] = await Promise.all([
        apiFetch('/admin/analytics/overview'),
        apiFetch('/admin/analytics/departments'),
        apiFetch('/admin/analytics/doctors'),
        apiFetch('/admin/analytics/wait-time-accuracy'),
      ]);
      setMetrics(overviewRes.metrics);
      setDeptDemand(deptRes.departments || []);
      setDoctorUtil(docRes.doctors || []);
      setWaitTimeAcc(wtRes.waitTime);
    } catch (err: any) {
      alert(`Error loading admin analytics: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  const handleDownloadCsv = (type: 'overview' | 'departments' | 'doctors' | 'wait-time') => {
    window.open(`/api/admin/analytics/export?type=${type}`, '_blank');
  };

  if (loading) {
    return (
      <div className="py-24 flex flex-col items-center justify-center text-teal-400 gap-3">
        <Loader2 className="h-8 w-8 animate-spin" />
        <span className="text-sm font-semibold">Loading Admin Analytics Engine...</span>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 lg:px-8 py-8 space-y-8">
      {/* Header */}
      <div className="glass-panel p-6 rounded-3xl border border-white/10 flex flex-col md:flex-row items-center justify-between gap-4">
        <div>
          <span className="text-xs font-bold tracking-wider text-purple-400 uppercase">System Administration</span>
          <h2 className="font-display text-2xl font-bold text-slate-100">Operational Analytics Dashboard</h2>
          <p className="text-xs text-slate-400">Strictly aggregated metrics — zero PHI or clinical content.</p>
        </div>

        {/* CSV Export Dropdown / Buttons */}
        <div className="flex items-center gap-2">
          <button
            onClick={() => handleDownloadCsv('overview')}
            className="px-3.5 py-2 rounded-xl glass-card border border-white/10 text-xs font-semibold text-slate-200 flex items-center gap-2 hover:border-purple-400/40"
          >
            <Download className="h-4 w-4 text-purple-400" />
            <span>Overview CSV</span>
          </button>
          <button
            onClick={() => handleDownloadCsv('doctors')}
            className="px-3.5 py-2 rounded-xl glass-card border border-white/10 text-xs font-semibold text-slate-200 flex items-center gap-2 hover:border-purple-400/40"
          >
            <Download className="h-4 w-4 text-teal-400" />
            <span>Doctor CSV</span>
          </button>
        </div>
      </div>

      {/* Top Overview Cards Grid */}
      {metrics && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          <div className="glass-card p-5 rounded-3xl space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-400">Total Volume</span>
              <BarChart3 className="h-5 w-5 text-indigo-400" />
            </div>
            <p className="font-display text-3xl font-bold text-slate-100">{metrics.totalAppointments}</p>
            <span className="text-xs text-indigo-300 font-medium">Appointments Booked</span>
          </div>

          <div className="glass-card p-5 rounded-3xl space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-400">Completion Rate</span>
              <CheckCircle2 className="h-5 w-5 text-emerald-400" />
            </div>
            <p className="font-display text-3xl font-bold text-emerald-400">{metrics.rates?.completionRate}%</p>
            <span className="text-xs text-slate-400">{metrics.statusBreakdown?.completed} visits completed</span>
          </div>

          <div className="glass-card p-5 rounded-3xl space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-400">Cancellation Rate</span>
              <XCircle className="h-5 w-5 text-rose-400" />
            </div>
            <p className="font-display text-3xl font-bold text-rose-400">{metrics.rates?.cancellationRate}%</p>
            <span className="text-xs text-slate-400">Patient & Clinic cancellations</span>
          </div>

          <div className="glass-card p-5 rounded-3xl space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-400">No-Show Rate</span>
              <AlertTriangle className="h-5 w-5 text-amber-400" />
            </div>
            <p className="font-display text-3xl font-bold text-amber-400">{metrics.rates?.noShowRate}%</p>
            <span className="text-xs text-slate-400">{metrics.statusBreakdown?.noShow} marked no-show</span>
          </div>
        </div>
      )}

      {/* Doctor Utilization Ratios */}
      <div className="glass-panel p-6 rounded-3xl border border-white/10 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-display font-bold text-base text-slate-100 flex items-center gap-2">
            <Stethoscope className="h-5 w-5 text-teal-400" />
            <span>Doctor Workload & Schedule Utilization</span>
          </h3>
          <button
            onClick={() => handleDownloadCsv('doctors')}
            className="text-xs text-teal-400 font-semibold flex items-center gap-1 hover:underline"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export CSV</span>
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-white/10 text-slate-400 uppercase tracking-wider font-semibold">
                <th className="py-3 px-4">Reg Number</th>
                <th className="py-3 px-4">Doctor Name</th>
                <th className="py-3 px-4">Specialisation</th>
                <th className="py-3 px-4">Booked Visits</th>
                <th className="py-3 px-4">Consultation Mins</th>
                <th className="py-3 px-4">Utilization %</th>
              </tr>
            </thead>
            <tbody>
              {doctorUtil.map((d) => (
                <tr key={d.doctorId} className="border-b border-white/5 hover:bg-white/5 transition">
                  <td className="py-3.5 px-4 font-mono text-slate-400">{d.registrationNumber}</td>
                  <td className="py-3.5 px-4 font-bold text-slate-200">Dr. {d.name}</td>
                  <td className="py-3.5 px-4 text-teal-400 font-medium">{d.specialisation || 'General Practice'}</td>
                  <td className="py-3.5 px-4 text-slate-300">{d.totalAppointments}</td>
                  <td className="py-3.5 px-4 text-slate-300">{d.totalBookedMinutes} mins</td>
                  <td className="py-3.5 px-4 font-bold text-emerald-400">{d.utilizationPercentage}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Wait-Time Estimator Accuracy Monitor */}
      {waitTimeAcc && (
        <div className="glass-panel p-6 rounded-3xl border border-white/10 flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="flex items-center gap-4">
            <div className="h-12 w-12 rounded-2xl bg-purple-500/20 border border-purple-500/30 flex items-center justify-center text-purple-300">
              <Clock className="h-6 w-6" />
            </div>
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-purple-400">Estimator Accuracy Evaluator</span>
              <h4 className="font-display font-bold text-lg text-slate-100">
                Avg Actual Wait: {waitTimeAcc.averageActualWaitMinutes} mins vs Expected: {waitTimeAcc.averageExpectedWaitMinutes} mins
              </h4>
              <p className="text-xs text-slate-400">
                Sample size: {waitTimeAcc.sampleSize} completed visits • Variance offset: {waitTimeAcc.accuracyVarianceMinutes} mins
              </p>
            </div>
          </div>
          <button
            onClick={() => handleDownloadCsv('wait-time')}
            className="px-4 py-2.5 rounded-2xl btn-primary text-xs font-bold flex items-center gap-2"
          >
            <Download className="h-4 w-4" />
            <span>Download Report</span>
          </button>
        </div>
      )}
    </div>
  );
};
