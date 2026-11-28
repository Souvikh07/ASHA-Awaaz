import React, { useState, useEffect, useCallback } from 'react';
import { Clock, AlertTriangle, CheckCircle2, CloudOff } from 'lucide-react';
import { useAuth } from '../store/AuthContext';
import { api } from '../services/api';
import { ProgressRing } from '../components/ProgressRing';
import { VoiceFlow } from '../components/VoiceFlow';

export function HomePage({ pendingCount, offlineQueue = [], queueVisit, isOnline }) {
  const { worker, t } = useAuth();
  const [stats, setStats] = useState(null);
  const [recentVisits, setRecentVisits] = useState([]);
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    try {
      const [sRes, vRes] = await Promise.all([
        api.dashboardStats(),
        api.listVisits({ limit: 5 })
      ]);
      setStats(sRes.stats);
      setRecentVisits(vRes.visits || []);
    } catch {
      // Offline or transient failure
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  return (
    <div className="space-y-4">
      {/* Greeting + Today's Progress + Time Saved */}
      <section className="bg-white rounded-3xl p-4 sm:p-5 border border-brand-100 shadow-sm flex items-center justify-between gap-4">
        <div className="space-y-1.5 min-w-0">
          <p className="text-xs font-bold text-brand-700 uppercase tracking-wide">
            {t.greeting}, {worker?.name?.split(' ')[0]} {t.ji} 🙏
          </p>
          <h1 className="text-lg sm:text-xl font-extrabold text-slate-900">
            {t.todayProgress}
          </h1>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-emerald-50 text-emerald-800 text-xs font-bold">
              <Clock className="w-3.5 h-3.5" />
              {stats?.estimatedMinutesSavedToday ?? 0} {t.minutes} {t.timeSavedToday}
            </span>
            {pendingCount > 0 && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-amber-100 text-amber-900 text-xs font-bold">
                <CloudOff className="w-3.5 h-3.5" />
                {pendingCount} {t.pendingSync}
              </span>
            )}
          </div>
        </div>

        <ProgressRing value={stats?.visitsToday ?? 0} max={stats?.dailyTarget ?? 10} />
      </section>

      {/* Primary Voice-First Flow */}
      <VoiceFlow onVisitSaved={loadData} queueVisit={queueVisit} isOnline={isOnline} />

      {/* High-Risk Alert Cards */}
      {stats?.highRiskAlerts?.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-xs font-extrabold uppercase tracking-wider text-red-700 flex items-center gap-1.5 px-1">
            <AlertTriangle className="w-4 h-4" />
            {t.highRiskAlerts} ({stats.highRiskAlerts.length})
          </h2>
          <div className="space-y-2">
            {stats.highRiskAlerts.slice(0, 3).map((v) => (
              <div
                key={v._id}
                className="bg-red-50 border border-red-200 rounded-2xl p-3.5 flex items-start justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="font-bold text-sm text-red-950 truncate">
                    {v.beneficiary?.name || t.selectPatientPlaceholder} • {v.type}
                  </p>
                  <p className="text-xs text-red-800 mt-0.5 line-clamp-2">
                    {(v.riskReasons || []).join(' • ')}
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-red-600 text-white text-[10px] font-bold shrink-0">
                  {t.phcReferBadge}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Recent Visits (Saved + Pending Sync) */}
      <section className="space-y-2">
        <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 px-1">
          {t.recentVisits}
        </h2>
        {offlineQueue.length > 0 && (
          <div className="space-y-2">
            {offlineQueue.map((item) => (
              <div
                key={item.localId}
                className="bg-amber-50 rounded-2xl p-3.5 border border-amber-300 shadow-sm flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-base text-amber-950 truncate">
                      {item.payload?.type || 'ANC'} {item.payload?.visitNumber ? `#${item.payload.visitNumber}` : ''}
                    </span>
                  </div>
                  <p className="text-xs text-amber-800 mt-0.5 truncate">{t.waitingForNet}</p>
                </div>
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-200 text-amber-950 text-xs font-extrabold shrink-0">
                  <CloudOff className="w-3.5 h-3.5" /> {t.pendingSync}
                </span>
              </div>
            ))}
          </div>
        )}
        {loading ? (
          <div className="space-y-2">
            {[1, 2].map((n) => (
              <div key={n} className="h-16 rounded-2xl bg-slate-200/70 animate-pulse" />
            ))}
          </div>
        ) : recentVisits.length === 0 && offlineQueue.length === 0 ? (
          <div className="bg-white rounded-2xl p-6 border border-slate-100 text-center text-sm text-slate-500">
            {t.noVisitsYet}
          </div>
        ) : (
          <div className="space-y-2">
            {recentVisits.map((v) => (
              <div
                key={v._id}
                className="bg-white rounded-2xl p-3.5 border border-slate-100 shadow-sm flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-base text-slate-900 truncate">
                      {v.beneficiary?.name || t.selectPatientPlaceholder}
                    </span>
                    <span className="px-2 py-0.5 rounded-lg bg-brand-50 text-brand-800 text-[11px] font-bold">
                      {v.type} {v.visitNumber ? `#${v.visitNumber}` : ''}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5 truncate">
                    {v.bp?.systolic ? `BP ${v.bp.systolic}/${v.bp.diastolic}` : v.bp?.status ? `BP ${v.bp.status}` : 'BP --'}
                    {v.hemoglobin ? ` • Hb ${v.hemoglobin}` : ''}
                    {v.babyWeightKg ? ` • ${v.babyWeightKg} kg` : v.weightKg ? ` • ${v.weightKg} kg` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {v.status === 'draft' && (
                    <span className="px-2 py-1 rounded-full bg-amber-100 text-amber-900 text-[10px] font-bold">
                      {t.pendingSync}
                    </span>
                  )}
                  {v.riskFlag === 'high' ? (
                    <span className="px-2 py-1 rounded-full bg-red-100 text-red-700 text-[10px] font-bold">
                      {t.highRiskTitle}
                    </span>
                  ) : (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
