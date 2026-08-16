import { db } from '../../core/db.js';
import { assert, type Actor } from '../../core/policy.js';

export interface DateRange {
  from: Date;
  to: Date;
}

/**
 * Overview operational metrics for clinic administration.
 */
export async function getOverviewMetrics(from: Date, to: Date, actor: Actor) {
  assert(actor, 'report:read');

  const [total, statusCounts, uniquePatients, newPatients] = await Promise.all([
    db.appointment.count({
      where: { startsAt: { gte: from, lte: to } },
    }),
    db.appointment.groupBy({
      by: ['status'],
      where: { startsAt: { gte: from, lte: to } },
      _count: { id: true },
    }),
    db.appointment.groupBy({
      by: ['patientProfileId'],
      where: { startsAt: { gte: from, lte: to } },
    }),
    db.patientProfile.count({
      where: { createdAt: { gte: from, lte: to } },
    }),
  ]);

  const counts: Record<string, number> = {};
  for (const item of statusCounts) {
    counts[item.status] = item._count.id;
  }

  const completed = counts['COMPLETED'] ?? 0;
  const cancelledPatient = counts['CANCELLED_BY_PATIENT'] ?? 0;
  const cancelledClinic = counts['CANCELLED_BY_CLINIC'] ?? 0;
  const cancelled = cancelledPatient + cancelledClinic;
  const noShow = counts['NO_SHOW'] ?? 0;

  const completionRate = total > 0 ? Number(((completed / total) * 100).toFixed(1)) : 0;
  const cancellationRate = total > 0 ? Number(((cancelled / total) * 100).toFixed(1)) : 0;
  const noShowRate = total > 0 ? Number(((noShow / total) * 100).toFixed(1)) : 0;

  return {
    dateRange: { from: from.toISOString(), to: to.toISOString() },
    totalAppointments: total,
    statusBreakdown: {
      scheduled: counts['SCHEDULED'] ?? 0,
      checkedIn: counts['CHECKED_IN'] ?? 0,
      inProgress: counts['IN_PROGRESS'] ?? 0,
      completed,
      cancelledByPatient: cancelledPatient,
      cancelledByClinic: cancelledClinic,
      noShow,
      rescheduled: counts['RESCHEDULED'] ?? 0,
    },
    rates: {
      completionRate,
      cancellationRate,
      noShowRate,
    },
    uniquePatientsServed: uniquePatients.length,
    newPatientRegistrations: newPatients,
  };
}

/**
 * Aggregate demand breakdown by department.
 */
export async function getDepartmentDemand(from: Date, to: Date, actor: Actor) {
  assert(actor, 'report:read');

  const departments = await db.department.findMany({
    select: { id: true, name: true, code: true },
  });

  const apptGroup = await db.appointment.groupBy({
    by: ['departmentId', 'status'],
    where: { startsAt: { gte: from, lte: to } },
    _count: { id: true },
  });

  return departments.map((dept) => {
    const deptRows = apptGroup.filter((g) => g.departmentId === dept.id);
    let total = 0;
    let completed = 0;
    let cancelled = 0;
    let noShow = 0;

    for (const r of deptRows) {
      const count = r._count.id;
      total += count;
      if (r.status === 'COMPLETED') completed += count;
      if (r.status === 'CANCELLED_BY_PATIENT' || r.status === 'CANCELLED_BY_CLINIC') cancelled += count;
      if (r.status === 'NO_SHOW') noShow += count;
    }

    return {
      departmentId: dept.id,
      name: dept.name,
      code: dept.code,
      totalAppointments: total,
      completed,
      cancelled,
      noShow,
      completionRate: total > 0 ? Number(((completed / total) * 100).toFixed(1)) : 0,
    };
  });
}

/**
 * Doctor workload and utilization metrics.
 */
export async function getDoctorUtilization(from: Date, to: Date, actor: Actor) {
  assert(actor, 'report:read');

  const doctors = await db.doctorProfile.findMany({
    select: {
      id: true,
      registrationNumber: true,
      specialisation: true,
      defaultConsultationMinutes: true,
      user: { select: { name: true } },
    },
  });

  const appts = await db.appointment.findMany({
    where: {
      startsAt: { gte: from, lte: to },
      status: { in: ['SCHEDULED', 'CHECKED_IN', 'IN_PROGRESS', 'COMPLETED'] },
    },
    select: {
      doctorProfileId: true,
      startsAt: true,
      endsAt: true,
      status: true,
    },
  });

  return doctors.map((doc) => {
    const docAppts = appts.filter((a) => a.doctorProfileId === doc.id);
    const totalBookedMinutes = docAppts.reduce((sum, a) => {
      const mins = (a.endsAt.getTime() - a.startsAt.getTime()) / (1000 * 60);
      return sum + Math.max(0, mins);
    }, 0);

    const completedCount = docAppts.filter((a) => a.status === 'COMPLETED').length;

    // Estimate capacity: assuming 6 hours per day default available consultation time
    const dayDiff = Math.max(1, Math.ceil((to.getTime() - from.getTime()) / (1000 * 60 * 60 * 24)));
    const estimatedCapacityMinutes = dayDiff * 6 * 60;
    const utilizationPercentage = Number(((totalBookedMinutes / estimatedCapacityMinutes) * 100).toFixed(1));

    return {
      doctorId: doc.id,
      name: doc.user.name,
      registrationNumber: doc.registrationNumber,
      specialisation: doc.specialisation,
      totalAppointments: docAppts.length,
      completedAppointments: completedCount,
      totalBookedMinutes,
      estimatedCapacityMinutes,
      utilizationPercentage,
    };
  });
}

/**
 * Evaluates wait-time estimator accuracy (Actual wait duration vs expected).
 */
export async function getWaitTimeAccuracy(from: Date, to: Date, actor: Actor) {
  assert(actor, 'report:read');

  const queueEntries = await db.queueEntry.findMany({
    where: {
      startedAt: { gte: from, lte: to },
    },
    include: {
      appointment: {
        select: {
          doctorProfile: { select: { defaultConsultationMinutes: true } },
        },
      },
    },
  });

  if (queueEntries.length === 0) {
    return {
      sampleSize: 0,
      averageActualWaitMinutes: 0,
      averageExpectedWaitMinutes: 0,
      accuracyVarianceMinutes: 0,
    };
  }

  let totalActualMins = 0;
  let totalExpectedMins = 0;

  for (const entry of queueEntries) {
    const actualMins = (entry.startedAt!.getTime() - entry.checkedInAt.getTime()) / (1000 * 60);
    totalActualMins += Math.max(0, actualMins);
    const expectedMins = entry.appointment.doctorProfile.defaultConsultationMinutes;
    totalExpectedMins += expectedMins;
  }

  const averageActual = Number((totalActualMins / queueEntries.length).toFixed(1));
  const averageExpected = Number((totalExpectedMins / queueEntries.length).toFixed(1));
  const variance = Number((averageActual - averageExpected).toFixed(1));

  return {
    sampleSize: queueEntries.length,
    averageActualWaitMinutes: averageActual,
    averageExpectedWaitMinutes: averageExpected,
    accuracyVarianceMinutes: variance,
  };
}

/**
 * Format aggregate reports as RFC 4180 CSV strings.
 */
export async function exportAnalyticsCsv(
  reportType: 'overview' | 'departments' | 'doctors' | 'wait-time',
  from: Date,
  to: Date,
  actor: Actor,
): Promise<string> {
  assert(actor, 'report:read');

  const escapeCsv = (val: unknown) => {
    const str = String(val ?? '');
    return str.includes(',') || str.includes('"') || str.includes('\n')
      ? `"${str.replace(/"/g, '""')}"`
      : str;
  };

  if (reportType === 'departments') {
    const depts = await getDepartmentDemand(from, to, actor);
    const headers = ['Department Code', 'Department Name', 'Total Appointments', 'Completed', 'Cancelled', 'No-Show', 'Completion Rate %'];
    const rows = depts.map((d) => [d.code ?? '', d.name, d.totalAppointments, d.completed, d.cancelled, d.noShow, `${d.completionRate}%`]);
    return [headers.map(escapeCsv).join(','), ...rows.map((r) => r.map(escapeCsv).join(','))].join('\n');
  }

  if (reportType === 'doctors') {
    const docs = await getDoctorUtilization(from, to, actor);
    const headers = ['Reg Number', 'Doctor Name', 'Specialisation', 'Total Appointments', 'Completed', 'Booked Minutes', 'Utilization %'];
    const rows = docs.map((d) => [d.registrationNumber, d.name, d.specialisation ?? '', d.totalAppointments, d.completedAppointments, d.totalBookedMinutes, `${d.utilizationPercentage}%`]);
    return [headers.map(escapeCsv).join(','), ...rows.map((r) => r.map(escapeCsv).join(','))].join('\n');
  }

  if (reportType === 'wait-time') {
    const wt = await getWaitTimeAccuracy(from, to, actor);
    const headers = ['Metric', 'Value'];
    const rows = [
      ['Sample Size', wt.sampleSize],
      ['Avg Actual Wait (Mins)', wt.averageActualWaitMinutes],
      ['Avg Expected Wait (Mins)', wt.averageExpectedWaitMinutes],
      ['Accuracy Variance (Mins)', wt.accuracyVarianceMinutes],
    ];
    return [headers.map(escapeCsv).join(','), ...rows.map((r) => r.map(escapeCsv).join(','))].join('\n');
  }

  // Default: Overview
  const overview = await getOverviewMetrics(from, to, actor);
  const headers = ['Metric', 'Value'];
  const rows = [
    ['Total Appointments', overview.totalAppointments],
    ['Completed Appointments', overview.statusBreakdown.completed],
    ['Cancelled By Patient', overview.statusBreakdown.cancelledByPatient],
    ['Cancelled By Clinic', overview.statusBreakdown.cancelledByClinic],
    ['No Show', overview.statusBreakdown.noShow],
    ['Completion Rate', `${overview.rates.completionRate}%`],
    ['Cancellation Rate', `${overview.rates.cancellationRate}%`],
    ['No Show Rate', `${overview.rates.noShowRate}%`],
    ['Unique Patients Served', overview.uniquePatientsServed],
    ['New Registrations', overview.newPatientRegistrations],
  ];
  return [headers.map(escapeCsv).join(','), ...rows.map((r) => r.map(escapeCsv).join(','))].join('\n');
}
