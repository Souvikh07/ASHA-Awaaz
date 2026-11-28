import React, { useState, useEffect } from 'react';
import { CheckCircle2, XCircle } from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../store/AuthContext';

export function TapFallbackForm({ onCompleteToReview, onCancel }) {
  const { uiLang } = useAuth();
  const isHi = uiLang === 'hi';

  const [beneficiaries, setBeneficiaries] = useState([]);
  const [selectedBen, setSelectedBen] = useState(null);
  const [visitType, setVisitType] = useState('ANC');
  const [visitNumber, setVisitNumber] = useState(1);
  const [bpPreset, setBpPreset] = useState('normal');
  const [meds, setMeds] = useState(['IFA']);
  const [danger, setDanger] = useState([]);

  useEffect(() => {
    api
      .listBeneficiaries()
      .then((res) => setBeneficiaries((res.beneficiaries || []).slice(0, 6)))
      .catch(() => {});
  }, []);

  const toggleMed = (m) => {
    setMeds((prev) => (prev.includes(m) ? prev.filter((x) => x !== m) : [...prev, m]));
  };

  const toggleDanger = (d) => {
    setDanger((prev) => (prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d]));
  };

  const handleContinue = () => {
    const bp =
      bpPreset === 'normal'
        ? { systolic: 110, diastolic: 70, status: 'normal' }
        : bpPreset === 'high'
        ? { systolic: 146, diastolic: 94, status: 'high' }
        : { systolic: null, diastolic: null, status: null };

    onCompleteToReview({
      beneficiary: selectedBen,
      draft: {
        patientName: selectedBen?.name || null,
        visitType,
        visitNumber,
        bp,
        weightKg: null,
        hemoglobin: null,
        temperatureC: null,
        babyWeightKg: null,
        medicines: meds.map((m) => ({ name: m, quantity: 30, given: true })),
        dangerSigns: danger,
        dangerSignsChecked: danger.length === 0
      }
    });
  };

  return (
    <div className="bg-white rounded-3xl p-5 border-2 border-amber-300 shadow-sm space-y-5">
      <div className="text-center space-y-1">
        <h2 className="text-lg font-extrabold text-slate-900">
          {isHi ? 'बटन दबाकर विज़िट भरें' : 'Tap Buttons to Log Visit'}
        </h2>
        <p className="text-sm text-slate-600">
          {isHi ? 'आवाज़ साफ़ न होने पर नीचे दिए बड़े बटन चुनें' : 'Tap the big options below — no typing needed'}
        </p>
      </div>

      {/* Patient Quick Pick */}
      <div className="space-y-2">
        <p className="text-sm font-bold text-slate-700">{isHi ? '1. महिला चुनें:' : '1. Select Patient:'}</p>
        <div className="grid grid-cols-2 gap-2">
          {beneficiaries.map((b) => (
            <button
              key={b._id}
              type="button"
              onClick={() => setSelectedBen(b)}
              className={`min-h-[56px] px-3 py-2 rounded-2xl text-sm font-bold border text-left transition ${
                selectedBen?._id === b._id
                  ? 'bg-emerald-600 text-white border-emerald-700'
                  : 'bg-slate-50 text-slate-800 border-slate-200'
              }`}
            >
              <div className="truncate">{b.name}</div>
              <div className="text-[11px] opacity-80 truncate">{b.village}</div>
            </button>
          ))}
        </div>
      </div>

      {/* Visit Type */}
      <div className="space-y-2">
        <p className="text-sm font-bold text-slate-700">{isHi ? '2. जांच का प्रकार:' : '2. Visit Type:'}</p>
        <div className="grid grid-cols-3 gap-2">
          {[
            { val: 'ANC', hi: 'गर्भवती (ANC)', en: 'ANC' },
            { val: 'PNC', hi: 'प्रसूता (PNC)', en: 'PNC' },
            { val: 'HBNC', hi: 'नवजात (HBNC)', en: 'Newborn' }
          ].map((item) => (
            <button
              key={item.val}
              type="button"
              onClick={() => setVisitType(item.val)}
              className={`min-h-[56px] rounded-2xl text-sm font-extrabold border ${
                visitType === item.val
                  ? 'bg-emerald-600 text-white border-emerald-700'
                  : 'bg-slate-50 text-slate-800 border-slate-200'
              }`}
            >
              {isHi ? item.hi : item.en}
            </button>
          ))}
        </div>
      </div>

      {/* Visit Number */}
      <div className="space-y-2">
        <p className="text-sm font-bold text-slate-700">{isHi ? '3. कौन सी जांच:' : '3. Visit Number:'}</p>
        <div className="grid grid-cols-4 gap-2">
          {[1, 2, 3, 4].map((num) => (
            <button
              key={num}
              type="button"
              onClick={() => setVisitNumber(num)}
              className={`min-h-[56px] rounded-2xl text-lg font-extrabold border ${
                visitNumber === num
                  ? 'bg-emerald-600 text-white border-emerald-700'
                  : 'bg-slate-50 text-slate-800 border-slate-200'
              }`}
            >
              {num}
            </button>
          ))}
        </div>
      </div>

      {/* BP Preset */}
      <div className="space-y-2">
        <p className="text-sm font-bold text-slate-700">{isHi ? '4. बीपी (BP):' : '4. Blood Pressure:'}</p>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setBpPreset('normal')}
            className={`min-h-[56px] rounded-2xl text-base font-extrabold border ${
              bpPreset === 'normal'
                ? 'bg-emerald-600 text-white border-emerald-700'
                : 'bg-slate-50 text-slate-800 border-slate-200'
            }`}
          >
            {isHi ? 'सामान्य (110/70)' : 'Normal (110/70)'}
          </button>
          <button
            type="button"
            onClick={() => setBpPreset('high')}
            className={`min-h-[56px] rounded-2xl text-base font-extrabold border ${
              bpPreset === 'high'
                ? 'bg-red-600 text-white border-red-700'
                : 'bg-slate-50 text-slate-800 border-slate-200'
            }`}
          >
            {isHi ? 'ज़्यादा (146/94)' : 'High (146/94)'}
          </button>
        </div>
      </div>

      {/* Medicines */}
      <div className="space-y-2">
        <p className="text-sm font-bold text-slate-700">{isHi ? '5. दी गई दवाई:' : '5. Medicines:'}</p>
        <div className="grid grid-cols-2 gap-2">
          {[
            { val: 'IFA', hi: 'आयरन (IFA)', en: 'Iron (IFA)' },
            { val: 'Calcium', hi: 'कैल्शियम', en: 'Calcium' },
            { val: 'TT Injection', hi: 'TT इंजेक्शन', en: 'TT Injection' },
            { val: 'ORS', hi: 'ORS पैकेट', en: 'ORS' }
          ].map((m) => (
            <button
              key={m.val}
              type="button"
              onClick={() => toggleMed(m.val)}
              className={`min-h-[56px] rounded-2xl text-sm font-bold border ${
                meds.includes(m.val)
                  ? 'bg-emerald-600 text-white border-emerald-700'
                  : 'bg-slate-50 text-slate-800 border-slate-200'
              }`}
            >
              {isHi ? m.hi : m.en}
            </button>
          ))}
        </div>
      </div>

      {/* Danger Signs */}
      <div className="space-y-2">
        <p className="text-sm font-bold text-slate-700">{isHi ? '6. खतरे के लक्षण:' : '6. Danger Signs:'}</p>
        <div className="grid grid-cols-2 gap-2">
          {[
            { val: 'bleeding', hi: 'खून बहना', en: 'Bleeding' },
            { val: 'convulsions', hi: 'झटके आना', en: 'Convulsions' },
            { val: 'reduced_fetal_movement', hi: 'बच्चा कम हिलना', en: 'Low Fetal Move' },
            { val: 'fever', hi: 'तेज़ बुखार', en: 'High Fever' }
          ].map((d) => (
            <button
              key={d.val}
              type="button"
              onClick={() => toggleDanger(d.val)}
              className={`min-h-[56px] rounded-2xl text-sm font-bold border ${
                danger.includes(d.val)
                  ? 'bg-red-600 text-white border-red-700'
                  : 'bg-slate-50 text-slate-800 border-slate-200'
              }`}
            >
              {isHi ? d.hi : d.en}
            </button>
          ))}
        </div>
      </div>

      {/* Actions */}
      <div className="grid grid-cols-2 gap-3 pt-2">
        <button
          type="button"
          onClick={onCancel}
          className="min-h-[56px] rounded-2xl bg-slate-100 text-slate-800 font-bold text-base flex items-center justify-center gap-2"
        >
          <XCircle className="w-5 h-5" />
          {isHi ? 'वापस' : 'Back'}
        </button>
        <button
          type="button"
          onClick={handleContinue}
          className="min-h-[56px] rounded-2xl bg-emerald-600 text-white font-extrabold text-base flex items-center justify-center gap-2 shadow-lg"
        >
          <CheckCircle2 className="w-5 h-5" />
          {isHi ? 'फॉर्म देखें' : 'Review Form'}
        </button>
      </div>
    </div>
  );
}
