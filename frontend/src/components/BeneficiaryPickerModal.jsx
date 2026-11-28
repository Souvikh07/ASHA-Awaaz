import React, { useState, useEffect } from 'react';
import { UserCheck, UserPlus, Search, X } from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../store/AuthContext';

export function BeneficiaryPickerModal({
  open,
  onClose,
  initialName = '',
  initialVillage = '',
  initialTypeHint = 'pregnant',
  candidates = [],
  onSelectBeneficiary
}) {
  const { t, uiLang } = useAuth();
  const [tab, setTab] = useState(candidates.length > 0 ? 'pick' : 'search');
  const [query, setQuery] = useState(initialName || '');
  const [results, setResults] = useState(candidates);
  const [loading, setLoading] = useState(false);

  const [newForm, setNewForm] = useState({
    name: initialName || '',
    husbandOrFatherName: '',
    age: '24',
    village: initialVillage || '',
    phone: '',
    type: initialTypeHint || 'pregnant'
  });
  const [error, setError] = useState('');

  useEffect(() => {
    setNewForm((f) => ({
      ...f,
      name: initialName || f.name,
      village: initialVillage || f.village,
      type: initialTypeHint || f.type
    }));
    if (candidates.length > 0) {
      setResults(candidates);
      setTab('pick');
    } else if (open) {
      setTab('search');
      handleSearch(initialName || '');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialName]);

  async function handleSearch(qText) {
    setLoading(true);
    try {
      const res = await api.searchBeneficiaries(qText);
      setResults(res.beneficiaries || []);
    } catch {
      setResults([]);
    } finally {
      setLoading(false);
    }
  }

  async function handleCreateNew(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const payload = {
        name: newForm.name.trim(),
        husbandOrFatherName: newForm.husbandOrFatherName.trim(),
        age: Number(newForm.age) || 0,
        village: newForm.village.trim(),
        phone: newForm.phone.trim(),
        type: newForm.type
      };
      const res = await api.createBeneficiary(payload);
      onSelectBeneficiary(res.beneficiary);
    } catch (err) {
      setError(err.message || 'Could not create beneficiary');
    } finally {
      setLoading(false);
    }
  }

  if (!open) return null;

  const typeLabel = (tp) =>
    tp === 'newborn' ? t.typeNewborn : tp === 'postnatal' ? t.typePostnatal : t.typePregnant;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="bg-white w-full max-w-lg rounded-t-3xl sm:rounded-3xl shadow-2xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
          <div>
            <h2 className="font-bold text-lg text-slate-900">{t.pickerTitle}</h2>
            <p className="text-xs text-slate-500">
              {candidates.length > 1 ? t.pickerSubAmbiguous : t.pickerSubDefault}
            </p>
          </div>
          <button type="button" onClick={onClose} className="p-2 rounded-xl hover:bg-slate-100" aria-label="Close">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex gap-2 px-5 pt-3">
          <button
            type="button"
            onClick={() => setTab('search')}
            className={`flex-1 py-2 rounded-xl text-sm font-semibold flex items-center justify-center gap-1.5 ${
              tab !== 'create' ? 'bg-brand-700 text-white' : 'bg-slate-100 text-slate-700'
            }`}
          >
            <UserCheck className="w-4 h-4" />
            {t.searchInRegister} ({results.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('create')}
            className={`flex-1 py-2 rounded-xl text-sm font-semibold flex items-center justify-center gap-1.5 ${
              tab === 'create' ? 'bg-brand-700 text-white' : 'bg-slate-100 text-slate-700'
            }`}
          >
            <UserPlus className="w-4 h-4" />
            {t.addNewTab}
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-3">
          {tab !== 'create' ? (
            <>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => {
                      setQuery(e.target.value);
                      handleSearch(e.target.value);
                    }}
                    placeholder={t.searchPlaceholder}
                    className="w-full pl-10 pr-3 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
                  />
                </div>
              </div>

              {loading ? (
                <p className="text-sm text-slate-500 py-4 text-center">{t.searching}</p>
              ) : results.length === 0 ? (
                <div className="text-center py-6 space-y-2">
                  <p className="text-sm text-slate-600">{t.noMatchFound}</p>
                  <button
                    type="button"
                    onClick={() => setTab('create')}
                    className="px-4 py-2 rounded-xl bg-saffron-500 text-white text-sm font-semibold"
                  >
                    {t.addNamedPatient.replace('{name}', query || initialName || (uiLang === 'hi' ? 'नया' : 'New'))}
                  </button>
                </div>
              ) : (
                <div className="space-y-2">
                  {results.map((b) => (
                    <button
                      key={b._id}
                      type="button"
                      onClick={() => onSelectBeneficiary(b)}
                      className="w-full text-left p-3.5 rounded-2xl border border-slate-200 hover:border-brand-600 hover:bg-brand-50/60 transition flex items-center justify-between gap-3"
                    >
                      <div>
                        <div className="font-bold text-slate-900">{b.name}</div>
                        <div className="text-xs text-slate-600">
                          <span className="font-semibold">{b.husbandOrFatherName}</span> • {t.village}: {b.village}
                        </div>
                      </div>
                      <span className="px-2.5 py-1 rounded-full bg-brand-100 text-brand-800 text-xs font-bold shrink-0">
                        {typeLabel(b.type)}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </>
          ) : (
            <form onSubmit={handleCreateNew} className="space-y-3">
              {error && <p className="text-xs text-red-600 bg-red-50 p-2.5 rounded-xl">{error}</p>}
              <div>
                <label className="text-xs font-semibold text-slate-600">{t.fullName} *</label>
                <input
                  required
                  value={newForm.name}
                  onChange={(e) => setNewForm({ ...newForm, name: e.target.value })}
                  className="w-full mt-1 px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600">{t.husbandOrFatherLabel}</label>
                <input
                  required
                  value={newForm.husbandOrFatherName}
                  onChange={(e) => setNewForm({ ...newForm, husbandOrFatherName: e.target.value })}
                  className="w-full mt-1 px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-slate-600">{t.ageLabel}</label>
                  <input
                    required
                    type="number"
                    min="0"
                    max="100"
                    value={newForm.age}
                    onChange={(e) => setNewForm({ ...newForm, age: e.target.value })}
                    className="w-full mt-1 px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-600">{t.categoryLabel}</label>
                  <select
                    value={newForm.type}
                    onChange={(e) => setNewForm({ ...newForm, type: e.target.value })}
                    className="w-full mt-1 px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-white"
                  >
                    <option value="pregnant">{t.typePregnant}</option>
                    <option value="newborn">{t.typeNewborn}</option>
                    <option value="postnatal">{t.typePostnatal}</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-slate-600">{t.village} *</label>
                  <input
                    required
                    value={newForm.village}
                    onChange={(e) => setNewForm({ ...newForm, village: e.target.value })}
                    className="w-full mt-1 px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-600">{t.phoneOptional}</label>
                  <input
                    value={newForm.phone}
                    onChange={(e) => setNewForm({ ...newForm, phone: e.target.value })}
                    placeholder="9876543210"
                    className="w-full mt-1 px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 rounded-2xl bg-brand-700 text-white font-bold text-sm"
              >
                {loading ? t.pleaseWait : t.saveAndPickBtn}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
