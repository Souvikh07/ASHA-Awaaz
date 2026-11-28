import React from 'react';
import { Mic, Square, ShieldCheck, AlertTriangle } from 'lucide-react';
import { useAuth } from '../store/AuthContext';

function confidenceStyle(score, isMissing) {
  // Prompt rule: Filled fields are green, missing required fields are amber
  if (isMissing) return 'border-amber-400 bg-amber-50/60';
  if (score === undefined || score === null) return 'border-emerald-200 bg-emerald-50/20';
  if (score >= 0.6) return 'border-emerald-400 bg-emerald-50/40';
  return 'border-amber-400 bg-amber-50/60';
}

function FieldShell({ label, missingLabel, confidence, missing, onMicClick, isMicActive, children, animateFill }) {
  return (
    <div
      className={`rounded-2xl border p-3 transition-colors ${confidenceStyle(confidence, missing)} ${
        isMicActive ? 'ring-2 ring-red-500 border-red-400' : ''
      } ${animateFill ? 'animate-field-flash' : ''}`}
    >
      <div className="flex items-center justify-between gap-2 mb-1.5 min-h-[36px]">
        <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5 min-w-0">
          <span className="truncate">{label}</span>
          {missing && (
            <span className="text-[11px] px-2 py-0.5 rounded bg-amber-200 text-amber-950 font-bold shrink-0">
              {missingLabel}
            </span>
          )}
        </label>
        {onMicClick && (
          <button
            type="button"
            onClick={onMicClick}
            title={isMicActive ? 'Stop listening' : `Re-dictate ${label}`}
            aria-label={isMicActive ? `Stop listening for ${label}` : `Re-dictate ${label}`}
            className={`w-9 h-9 min-h-0 rounded-full flex items-center justify-center shrink-0 transition-colors ${
              isMicActive
                ? 'bg-red-600 text-white shadow-md'
                : 'bg-brand-50 text-brand-700 hover:bg-brand-100'
            }`}
          >
            {isMicActive ? <Square className="w-3.5 h-3.5 fill-current" /> : <Mic className="w-4 h-4" />}
          </button>
        )}
      </div>
      {children}
    </div>
  );
}

export function GovVisitForm({
  draft,
  confidences = {},
  selectedBeneficiary,
  onChangeDraft,
  onOpenBeneficiaryPicker,
  onFieldMic,
  activeFieldMic = null,
  animateFill = false,
  extractionMode = 'ai',
  warnings = []
}) {
  const { t, uiLang } = useAuth();
  const bp = draft.bp || { systolic: '', diastolic: '', status: '' };
  const isNewborn = draft.visitType === 'HBNC' || draft.visitType === 'HBYC';

  const updateField = (key, val) => {
    onChangeDraft({ ...draft, [key]: val });
  };

  const updateMedicineQty = (idx, qtyVal) => {
    const meds = [...(draft.medicines || [])];
    meds[idx] = { ...meds[idx], quantity: qtyVal === '' ? null : Number(qtyVal) };
    updateField('medicines', meds);
  };

  const toggleMedicineGiven = (idx) => {
    const meds = [...(draft.medicines || [])];
    meds[idx] = { ...meds[idx], given: meds[idx].given === false };
    updateField('medicines', meds);
  };

  const addMedicine = (name) => {
    const existing = draft.medicines || [];
    if (existing.some((m) => m.name === name)) return;
    updateField('medicines', [...existing, { name, quantity: 30, given: true }]);
  };

  return (
    <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
      {/* Government-portal-style header */}
      <div className="bg-gradient-to-r from-brand-800 to-brand-700 text-white px-4 py-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <ShieldCheck className="w-5 h-5 text-saffron-400 shrink-0" />
            <span className="text-xs font-bold leading-tight">{t.formHeader}</span>
          </div>
          <span
            className={`px-2.5 py-1 rounded-full text-[10px] font-bold shrink-0 ${
              extractionMode === 'basic'
                ? 'bg-amber-400 text-slate-950'
                : 'bg-emerald-400/20 text-emerald-100 border border-emerald-300/30'
            }`}
          >
            {extractionMode === 'basic' ? t.basicModeBadge : t.aiModeBadge}
          </span>
        </div>
      </div>

      {warnings.length > 0 && (
        <div className="bg-amber-50 border-b border-amber-200 px-4 py-2.5 space-y-1">
          {warnings.map((w, i) => (
            <div key={i} className="flex items-start gap-2 text-xs font-medium text-amber-900">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <span>{w.message}</span>
            </div>
          ))}
        </div>
      )}

      <div className="p-4 space-y-3">
        {/* Confidence legend */}
        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600 pb-1">
          <span className="inline-flex items-center gap-1.5 font-semibold">
            <span className="w-3 h-3 rounded-full bg-emerald-500" /> {t.confident}
          </span>
          <span className="inline-flex items-center gap-1.5 font-semibold">
            <span className="w-3 h-3 rounded-full bg-amber-500" /> {t.missing}
          </span>
        </div>

        {/* Beneficiary / Patient */}
        <FieldShell
          label={t.patientNameLabel}
          missingLabel={t.missing}
          confidence={selectedBeneficiary ? 1 : confidences.patientName}
          missing={!selectedBeneficiary}
          onMicClick={() => onFieldMic('patientName')}
          isMicActive={activeFieldMic === 'patientName'}
          animateFill={animateFill}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="font-bold text-slate-900 truncate">
                {selectedBeneficiary ? selectedBeneficiary.name : draft.patientName || t.selectPatientPlaceholder}
              </p>
              {selectedBeneficiary ? (
                <p className="text-xs text-slate-500 truncate">
                  {selectedBeneficiary.husbandOrFatherName} • {selectedBeneficiary.village}
                </p>
              ) : (
                <p className="text-xs text-red-600">{t.pickBeneficiaryHint}</p>
              )}
            </div>
            <button
              type="button"
              onClick={onOpenBeneficiaryPicker}
              className="px-3 py-2 rounded-xl bg-brand-700 text-white text-xs font-bold shrink-0"
            >
              {selectedBeneficiary ? t.changeBtn : t.pickBtn}
            </button>
          </div>
        </FieldShell>

        {/* Visit Type & Number */}
        <div className="grid grid-cols-2 gap-3">
          <FieldShell
            label={t.visitTypeLabel}
            missingLabel={t.missing}
            confidence={confidences.visitType}
            missing={!draft.visitType}
            animateFill={animateFill}
          >
            <select
              value={draft.visitType || 'ANC'}
              onChange={(e) => updateField('visitType', e.target.value)}
              className="w-full bg-transparent font-bold text-slate-900 text-sm focus:outline-none"
            >
              <option value="ANC">{uiLang === 'hi' ? 'ANC (गर्भवती)' : 'ANC (Pregnant)'}</option>
              <option value="PNC">{uiLang === 'hi' ? 'PNC (प्रसूता)' : 'PNC (Postnatal)'}</option>
              <option value="HBNC">{uiLang === 'hi' ? 'HBNC (नवजात)' : 'HBNC (Newborn)'}</option>
              <option value="HBYC">{uiLang === 'hi' ? 'HBYC (शिशु)' : 'HBYC (Infant)'}</option>
            </select>
          </FieldShell>

          <FieldShell
            label={t.visitNumberLabel}
            missingLabel={t.missing}
            confidence={confidences.visitNumber}
            missing={!draft.visitNumber}
            onMicClick={() => onFieldMic('visitNumber')}
            isMicActive={activeFieldMic === 'visitNumber'}
            animateFill={animateFill}
          >
            <input
              type="number"
              min="1"
              max="60"
              value={draft.visitNumber ?? ''}
              onChange={(e) => updateField('visitNumber', e.target.value === '' ? null : Number(e.target.value))}
              placeholder="1 - 4"
              className="w-full bg-transparent font-bold text-slate-900 text-sm focus:outline-none"
            />
          </FieldShell>
        </div>

        {/* BP & Weight */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <FieldShell
            label={t.bpLabel}
            missingLabel={t.missing}
            confidence={confidences.bp}
            missing={!isNewborn && !bp.systolic && !bp.status}
            onMicClick={() => onFieldMic('bp')}
            isMicActive={activeFieldMic === 'bp'}
            animateFill={animateFill}
          >
            <div className="flex items-center gap-1.5">
              <input
                type="number"
                placeholder="120"
                value={bp.systolic ?? ''}
                onChange={(e) =>
                  updateField('bp', {
                    ...bp,
                    systolic: e.target.value === '' ? null : Number(e.target.value)
                  })
                }
                className="w-20 px-2 py-1 rounded-lg border border-slate-200 text-sm font-bold"
              />
              <span className="font-bold text-slate-400">/</span>
              <input
                type="number"
                placeholder="80"
                value={bp.diastolic ?? ''}
                onChange={(e) =>
                  updateField('bp', {
                    ...bp,
                    diastolic: e.target.value === '' ? null : Number(e.target.value)
                  })
                }
                className="w-20 px-2 py-1 rounded-lg border border-slate-200 text-sm font-bold"
              />
              <select
                value={bp.status || ''}
                onChange={(e) => updateField('bp', { ...bp, status: e.target.value || null })}
                className="flex-1 min-w-0 px-2 py-1 rounded-lg border border-slate-200 text-xs font-semibold bg-white"
              >
                <option value="">{t.bpStatusOpt}</option>
                <option value="normal">{t.bpNormal}</option>
                <option value="high">{t.bpHigh}</option>
                <option value="low">{t.bpLow}</option>
                <option value="critical">{t.bpCritical}</option>
              </select>
            </div>
          </FieldShell>

          <FieldShell
            label={isNewborn ? t.babyWeightLabel : t.weightLabel}
            missingLabel={t.missing}
            confidence={isNewborn ? confidences.babyWeightKg : confidences.weightKg}
            missing={isNewborn ? draft.babyWeightKg == null : draft.weightKg == null}
            onMicClick={() => onFieldMic('weight')}
            isMicActive={activeFieldMic === 'weight'}
            animateFill={animateFill}
          >
            <input
              type="number"
              step="0.1"
              placeholder={isNewborn ? '2.8' : '52'}
              value={(isNewborn ? draft.babyWeightKg : draft.weightKg) ?? ''}
              onChange={(e) =>
                updateField(
                  isNewborn ? 'babyWeightKg' : 'weightKg',
                  e.target.value === '' ? null : Number(e.target.value)
                )
              }
              className="w-full bg-transparent font-bold text-slate-900 text-sm focus:outline-none"
            />
          </FieldShell>
        </div>

        {/* Hb & Temperature */}
        <div className="grid grid-cols-2 gap-3">
          <FieldShell
            label={t.hbLabel}
            missingLabel={t.missing}
            confidence={confidences.hemoglobin}
            missing={!isNewborn && draft.hemoglobin == null}
            onMicClick={() => onFieldMic('hemoglobin')}
            isMicActive={activeFieldMic === 'hemoglobin'}
            animateFill={animateFill}
          >
            <input
              type="number"
              step="0.1"
              placeholder="10.5"
              value={draft.hemoglobin ?? ''}
              onChange={(e) => updateField('hemoglobin', e.target.value === '' ? null : Number(e.target.value))}
              className="w-full bg-transparent font-bold text-slate-900 text-sm focus:outline-none"
            />
          </FieldShell>

          <FieldShell
            label={t.tempLabel}
            missingLabel={t.missing}
            confidence={confidences.temperatureC}
            onMicClick={() => onFieldMic('temperature')}
            isMicActive={activeFieldMic === 'temperature'}
            animateFill={animateFill}
          >
            <input
              type="number"
              step="0.1"
              placeholder="37.0"
              value={draft.temperatureC ?? ''}
              onChange={(e) => updateField('temperatureC', e.target.value === '' ? null : Number(e.target.value))}
              className="w-full bg-transparent font-bold text-slate-900 text-sm focus:outline-none"
            />
          </FieldShell>
        </div>

        {/* Newborn specific fields */}
        {isNewborn && (
          <div className="grid grid-cols-2 gap-3">
            <FieldShell label={t.breastfeedingLabel} missingLabel={t.missing} animateFill={animateFill}>
              <select
                value={draft.breastfeedingStatus || ''}
                onChange={(e) => updateField('breastfeedingStatus', e.target.value || null)}
                className="w-full bg-transparent text-sm font-bold text-slate-900 focus:outline-none"
              >
                <option value="">{t.selectOpt}</option>
                <option value="exclusive">{t.bfExclusive}</option>
                <option value="mixed">{t.bfMixed}</option>
                <option value="not_feeding">{t.bfNotFeeding}</option>
                <option value="difficulty">{t.bfDifficulty}</option>
              </select>
            </FieldShell>
            <FieldShell label={t.cordCareLabel} missingLabel={t.missing} animateFill={animateFill}>
              <select
                value={draft.cordCare || ''}
                onChange={(e) => updateField('cordCare', e.target.value || null)}
                className="w-full bg-transparent text-sm font-bold text-slate-900 focus:outline-none"
              >
                <option value="">{t.selectOpt}</option>
                <option value="clean_dry">{t.cordClean}</option>
                <option value="infected">{t.cordInfected}</option>
                <option value="redness_discharge">{t.cordDischarge}</option>
              </select>
            </FieldShell>
          </div>
        )}

        {/* Medicines */}
        <FieldShell
          label={t.medicinesLabel}
          missingLabel={t.missing}
          confidence={confidences.medicines}
          onMicClick={() => onFieldMic('medicines')}
          isMicActive={activeFieldMic === 'medicines'}
          animateFill={animateFill}
        >
          <div className="space-y-2">
            {(draft.medicines || []).map((med, idx) => (
              <div key={`${med.name}-${idx}`} className="flex items-center justify-between gap-2 bg-slate-50 px-2.5 py-1.5 rounded-xl">
                <button
                  type="button"
                  onClick={() => toggleMedicineGiven(idx)}
                  className={`text-xs font-bold px-2 py-1 rounded-lg min-h-0 ${
                    med.given !== false ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-700 line-through'
                  }`}
                >
                  {med.name} {med.given === false ? `(${t.notGiven})` : ''}
                </button>
                {med.given !== false && (
                  <div className="flex items-center gap-1">
                    <span className="text-[11px] text-slate-500">{t.qtyLabel}</span>
                    <input
                      type="number"
                      min="0"
                      value={med.quantity ?? ''}
                      onChange={(e) => updateMedicineQty(idx, e.target.value)}
                      placeholder="--"
                      className="w-16 px-2 py-1 rounded-lg border border-slate-200 text-xs font-bold bg-white min-h-0"
                    />
                  </div>
                )}
              </div>
            ))}
            <div className="flex flex-wrap gap-1.5 pt-1">
              {['IFA', 'Calcium', 'TT Injection', 'ORS'].map((mName) => (
                <button
                  key={mName}
                  type="button"
                  onClick={() => addMedicine(mName)}
                  className="px-2.5 py-1 rounded-full bg-slate-100 hover:bg-brand-100 text-slate-700 text-xs font-semibold min-h-0"
                >
                  + {mName}
                </button>
              ))}
            </div>
          </div>
        </FieldShell>

        {/* Next Visit Date */}
        <FieldShell
          label={t.nextVisitDateLabel}
          missingLabel={t.missing}
          confidence={confidences.nextVisitDate}
          onMicClick={() => onFieldMic('nextVisitDate')}
          isMicActive={activeFieldMic === 'nextVisitDate'}
          animateFill={animateFill}
        >
          <input
            type="date"
            value={draft.nextVisitDate || ''}
            onChange={(e) => updateField('nextVisitDate', e.target.value || null)}
            className="w-full bg-transparent text-sm font-bold text-slate-900 focus:outline-none"
          />
        </FieldShell>
      </div>
    </div>
  );
}
