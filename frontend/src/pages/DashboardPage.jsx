import React, { useState, useEffect } from 'react';
import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid
} from 'recharts';
import { Clock, Award, AlertTriangle, CheckSquare } from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../store/AuthContext';

export function DashboardPage() {
  const { t, uiLang } = useAuth();
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .dashboardStats()
      .then((res) => setStats(res.stats))
      .catch(() => setStats(null))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="space-y-3">
        <div className="h-28 rounded-3xl bg-slate-200/70 animate-pulse" />
        <div className="h-64 rounded-3xl bg-slate-200/70 animate-pulse" />
      </div>
    );
  }

  const hoursSaved = ((stats?.estimatedMinutesSavedTotal || 0) / 60).toFixed(1);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-extrabold text-slate-900">{t.dashboardTitle}</h1>
        <p className="text-xs text-slate-500">{t.dashboardSub}</p>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-2 gap-3">
        <div className="bg-white rounded-3xl p-4 border border-brand-100 shadow-sm space-y-1">
          <div className="w-9 h-9 rounded-xl bg-brand-50 text-brand-700 flex items-center justify-center">
            <Clock className="w-5 h-5" />
          </div>
          <p className="text-2xl font-extrabold text-slate-900">
            {hoursSaved} {uiLang === 'hi' ? 'घंटे' : 'hrs'}
          </p>
          <p className="text-xs font-semibold text-slate-500">
            {t.totalHoursSaved} ({stats?.estimatedMinutesSavedTotal ?? 0} {t.minutes})
          </p>
        </div>

        <div className="bg-white rounded-3xl p-4 border border-emerald-100 shadow-sm space-y-1">
          <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
            <Award className="w-5 h-5" />
          </div>
          <p className="text-2xl font-extrabold text-slate-900">{stats?.incentiveEligibleVisits ?? 0}</p>
          <p className="text-xs font-semibold text-slate-500">{t.incentiveEligible}</p>
        </div>

        <div className="bg-white rounded-3xl p-4 border border-slate-100 shadow-sm space-y-1">
          <div className="w-9 h-9 rounded-xl bg-saffron-50 text-saffron-600 flex items-center justify-center">
            <CheckSquare className="w-5 h-5" />
          </div>
          <p className="text-2xl font-extrabold text-slate-900">{stats?.visitsWeek ?? 0}</p>
          <p className="text-xs font-semibold text-slate-500">
            {t.visitsThisWeek} ({stats?.totalVisits ?? 0} {t.totalSuffix})
          </p>
        </div>

        <div className="bg-white rounded-3xl p-4 border border-red-100 shadow-sm space-y-1">
          <div className="w-9 h-9 rounded-xl bg-red-50 text-red-600 flex items-center justify-center">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <p className="text-2xl font-extrabold text-red-700">{stats?.highRiskCount ?? 0}</p>
          <p className="text-xs font-semibold text-slate-500">{t.highRiskFlagged}</p>
        </div>
      </div>

      {/* Weekly Visits Chart */}
      <div className="bg-white rounded-3xl p-4 sm:p-5 border border-slate-100 shadow-sm space-y-3">
        <h2 className="text-sm font-extrabold text-slate-900">{t.weeklyChartTitle}</h2>
        <div className="h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={stats?.weeklySeries || []}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
              <XAxis dataKey="day" tick={{ fontSize: 12 }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
              <Tooltip />
              <Bar dataKey="visits" name={t.chartVisits} fill="#0F766E" radius={[8, 8, 0, 0]} />
              <Bar dataKey="highRisk" name={t.chartHighRisk} fill="#DC2626" radius={[8, 8, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
