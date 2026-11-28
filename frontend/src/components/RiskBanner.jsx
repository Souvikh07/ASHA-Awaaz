import React from 'react';
import { AlertOctagon, ShieldAlert, PhoneCall } from 'lucide-react';
import { useAuth } from '../store/AuthContext';

export function RiskBanner({ risk }) {
  const { t } = useAuth();
  if (!risk || risk.riskFlag === 'none') return null;

  const isHigh = risk.riskFlag === 'high';

  return (
    <div
      role="alert"
      className={`rounded-2xl p-4 border-2 space-y-2 ${
        isHigh
          ? 'bg-red-50 border-red-400 text-red-950'
          : 'bg-amber-50 border-amber-300 text-amber-950'
      }`}
    >
      <div className="flex items-start gap-3">
        {isHigh ? (
          <AlertOctagon className="w-6 h-6 text-red-600 shrink-0 mt-0.5" />
        ) : (
          <ShieldAlert className="w-6 h-6 text-amber-600 shrink-0 mt-0.5" />
        )}
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`font-extrabold text-sm uppercase tracking-wide ${isHigh ? 'text-red-700' : 'text-amber-800'}`}>
              {isHigh ? t.highRiskTitle : t.watchTitle}
            </span>
            {isHigh && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-red-600 text-white text-xs font-bold">
                <PhoneCall className="w-3 h-3" />
                {t.referPHC}
              </span>
            )}
          </div>
          <ul className="mt-1.5 space-y-0.5 text-sm font-medium list-disc list-inside">
            {(risk.riskReasons || []).map((r, i) => (
              <li key={i}>{r}</li>
            ))}
          </ul>
          <p className="mt-2 text-[11px] opacity-80 leading-snug">
            {t.disclaimer}
          </p>
        </div>
      </div>
    </div>
  );
}
