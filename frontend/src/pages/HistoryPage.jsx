import React, { useState, useEffect, useCallback } from 'react';
import { CheckCircle2, CloudOff, AlertOctagon, Calendar, Pill } from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../store/AuthContext';

export function HistoryPage({ offlineQueue = [] }) {
  const { t } = useAuth();
  const [visits, setVisits] = useState([]);
  const [riskFilter, setRiskFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [loading, setLoading] = useState(true);

  const loadVisits = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.listVisits({
        riskFlag: riskFilter || undefined,
        type: typeFilter || undefined,
        limit: 100
      });
      setVisits(res.visits || []);
    } catch {
      setVisits([]);
    } finally {
      setLoading(false);
    }
  }, [riskFilter, typeFilter]);

  useEffect(() => {
    loadVisits();
  }, [loadVisits]);

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-extrabold text-slate-900">{t.historyTitle}</h1>

      {/* Filters */}
      <div className="flex flex-wrap gap-2">
        {[
          { val: '', label: t.allTypes },
          { val: 'ANC', label: 'ANC' },
          { val: 'HBNC', label: 'HBNC' },
          { val: 'PNC', label: 'PNC' }
        ].map((item) => (
          <button
            key={item.val}
            type="button"
            onClick={() => setTypeFilter(item.val)}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold min-h-0 ${
              typeFilter === item.val ? 'bg-brand-700 text-white' : 'bg-white border border-slate-200 text-slate-700'
            }`}
          >
            {item.label}
          </button>
        ))}

        <button
          type="button"
          onClick={() => setRiskFilter((r) => (r === 'high' ? '' : 'high'))}
          className={`px-3 py-1.5 rounded-xl text-xs font-bold min-h-0 ${
            riskFilter === 'high' ? 'bg-red-600 text-white' : 'bg-red-50 border border-red-200 text-red-700'
          }`}
        >
          {t.highRiskOnly}
        </button>
      </div>

      {/* Offline Pending Queue */}
      {offlineQueue.length > 0 && (
        <div className="space-y-2">
          <h2 className="text-xs font-bold uppercase text-amber-800">
            {t.pendingOfflineTitle} ({offlineQueue.length})
          </h2>
          {offlineQueue.map((item) => (
            <div key={item.localId} className="bg-amber-50 border border-amber-200 rounded-2xl p-3.5 flex items-center justify-between">
              <div>
                <p className="font-bold text-sm text-amber-950">{item.payload?.type || 'Visit'}</p>
                <p className="text-xs text-amber-800">{t.waitingForNet}</p>
              </div>
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-200 text-amber-950 text-[11px] font-bold">
                <CloudOff className="w-3.5 h-3.5" /> {t.pendingSync}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* Server Visits */}
      {loading ? (
        <div className="space-y-2">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-24 rounded-2xl bg-slate-200/70 animate-pulse" />
          ))}
        </div>
      ) : visits.length === 0 ? (
        <div className="bg-white rounded-3xl p-8 text-center border border-slate-100 text-sm text-slate-500">
          {t.noVisitsMatching}
        </div>
      ) : (
        <div className="space-y-3">
          {visits.map((v) => (
            <article
              key={v._id}
              className={`bg-white rounded-2xl p-4 border shadow-sm space-y-2 ${
                v.riskFlag === 'high' ? 'border-red-300' : 'border-slate-100'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="font-extrabold text-slate-900">{v.beneficiary?.name || t.selectPatientPlaceholder}</h2>
                    <span className="px-2 py-0.5 rounded-lg bg-brand-50 text-brand-800 text-[11px] font-bold">
                      {v.type} {v.visitNumber ? `#${v.visitNumber}` : ''}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 flex items-center gap-1 mt-0.5">
                    <Calendar className="w-3.5 h-3.5" />
                    {new Date(v.date).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata' })}
                    {v.beneficiary?.village ? ` • ${v.beneficiary.village}` : ''}
                  </p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {v.riskFlag === 'high' && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-red-100 text-red-700 text-[11px] font-bold">
                      <AlertOctagon className="w-3.5 h-3.5" /> {t.highRiskTitle}
                    </span>
                  )}
                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold ${
                      v.status === 'synced'
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-brand-100 text-brand-800'
                    }`}
                  >
                    <CheckCircle2 className="w-3 h-3" /> {v.status}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap gap-2 text-xs text-slate-700">
                {(v.bp?.systolic || v.bp?.status) && (
                  <span className="px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200 font-semibold">
                    BP: {v.bp.systolic ? `${v.bp.systolic}/${v.bp.diastolic}` : v.bp.status}
                  </span>
                )}
                {(v.weightKg || v.babyWeightKg) && (
                  <span className="px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200 font-semibold">
                    {v.babyWeightKg ?? v.weightKg} kg
                  </span>
                )}
                {v.hemoglobin && (
                  <span className="px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200 font-semibold">
                    Hb: {v.hemoglobin} g/dL
                  </span>
                )}
                {v.medicines?.length > 0 && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-800 font-semibold">
                    <Pill className="w-3.5 h-3.5" />
                    {v.medicines
                      .filter((m) => m.given !== false)
                      .map((m) => (m.quantity ? `${m.name} (${m.quantity})` : m.name))
                      .join(', ')}
                  </span>
                )}
              </div>

              {v.riskReasons?.length > 0 && (
                <p className="text-xs text-red-700 font-medium bg-red-50 rounded-xl px-3 py-1.5">
                  {v.riskReasons.join(' • ')}
                </p>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
