import React, { useState, useEffect, useCallback } from 'react';
import { Search, UserPlus, Baby, HeartHandshake, User } from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../store/AuthContext';
import { useToast } from '../store/ToastContext';
import { cacheBeneficiaries, getCachedBeneficiaries } from '../services/offlineDb';

export function BeneficiariesPage() {
  const { t, uiLang } = useAuth();
  const { pushToast } = useToast();
  const [list, setList] = useState([]);
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);

  const [form, setForm] = useState({
    name: '',
    husbandOrFatherName: '',
    age: '24',
    village: 'Rampurwa',
    phone: '',
    type: 'pregnant'
  });

  const loadList = useCallback(async () => {
    setLoading(true);
    try {
      const res = query.trim()
        ? await api.searchBeneficiaries(query.trim())
        : await api.listBeneficiaries(typeFilter);
      const items = res.beneficiaries || [];
      setList(items);
      if (!query.trim() && !typeFilter) {
        cacheBeneficiaries(items);
      }
    } catch {
      const cached = await getCachedBeneficiaries();
      setList(cached);
    } finally {
      setLoading(false);
    }
  }, [query, typeFilter]);

  useEffect(() => {
    const timer = setTimeout(loadList, 200);
    return () => clearTimeout(timer);
  }, [loadList]);

  const handleAdd = async (e) => {
    e.preventDefault();
    try {
      await api.createBeneficiary({
        name: form.name.trim(),
        husbandOrFatherName: form.husbandOrFatherName.trim(),
        age: Number(form.age) || 0,
        village: form.village.trim(),
        phone: form.phone.trim(),
        type: form.type
      });
      pushToast(uiLang === 'hi' ? 'लाभार्थी जोड़ा गया' : 'Beneficiary added', 'success');
      setShowAdd(false);
      setForm({ name: '', husbandOrFatherName: '', age: '24', village: 'Rampurwa', phone: '', type: 'pregnant' });
      loadList();
    } catch (err) {
      pushToast(err.message || 'Could not add beneficiary', 'error');
    }
  };

  const typeLabel = (tp) =>
    tp === 'newborn' ? t.typeNewborn : tp === 'postnatal' ? t.typePostnatal : t.typePregnant;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-xl font-extrabold text-slate-900">{t.beneficiariesTitle}</h1>
        <button
          type="button"
          onClick={() => setShowAdd((v) => !v)}
          className="px-3.5 py-2 rounded-2xl bg-brand-700 text-white text-xs font-bold flex items-center gap-1.5"
        >
          <UserPlus className="w-4 h-4" />
          {t.addBtn}
        </button>
      </div>

      {showAdd && (
        <form onSubmit={handleAdd} className="bg-white rounded-3xl p-4 border border-brand-100 shadow-sm space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              required
              placeholder={t.fullName}
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
            />
            <input
              required
              placeholder={t.husbandOrFatherLabel}
              value={form.husbandOrFatherName}
              onChange={(e) => setForm({ ...form, husbandOrFatherName: e.target.value })}
              className="px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
            />
            <input
              required
              type="number"
              min="0"
              max="100"
              placeholder={t.ageLabel}
              value={form.age}
              onChange={(e) => setForm({ ...form, age: e.target.value })}
              className="px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
            />
            <input
              required
              placeholder={t.village}
              value={form.village}
              onChange={(e) => setForm({ ...form, village: e.target.value })}
              className="px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
            />
            <input
              placeholder={t.phoneOptional}
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              className="px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
            />
            <select
              value={form.type}
              onChange={(e) => setForm({ ...form, type: e.target.value })}
              className="px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-white"
            >
              <option value="pregnant">{t.typePregnant}</option>
              <option value="newborn">{t.typeNewborn}</option>
              <option value="postnatal">{t.typePostnatal}</option>
            </select>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowAdd(false)} className="px-4 py-2 rounded-xl bg-slate-100 text-xs font-bold">
              {t.cancelBtn}
            </button>
            <button type="submit" className="px-5 py-2 rounded-xl bg-brand-700 text-white text-xs font-bold">
              {t.saveBeneficiaryBtn}
            </button>
          </div>
        </form>
      )}

      {/* Search + Filters */}
      <div className="space-y-2">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.searchPlaceholder}
            className="w-full pl-10 pr-4 py-3 rounded-2xl border border-slate-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
          />
        </div>
        <div className="flex gap-2 overflow-x-auto pb-1">
          {[
            { val: '', label: t.allFilter },
            { val: 'pregnant', label: t.typePregnant },
            { val: 'newborn', label: t.typeNewborn },
            { val: 'postnatal', label: t.typePostnatal }
          ].map((f) => (
            <button
              key={f.val}
              type="button"
              onClick={() => setTypeFilter(f.val)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold min-h-0 shrink-0 ${
                typeFilter === f.val ? 'bg-brand-700 text-white' : 'bg-white border border-slate-200 text-slate-600'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* List */}
      {loading ? (
        <div className="space-y-2">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-20 rounded-2xl bg-slate-200/70 animate-pulse" />
          ))}
        </div>
      ) : list.length === 0 ? (
        <div className="bg-white rounded-3xl p-8 text-center border border-slate-100 text-sm text-slate-500">
          {t.noBeneficiaries}
        </div>
      ) : (
        <div className="space-y-2.5">
          {list.map((b) => (
            <div
              key={b._id}
              className="bg-white rounded-2xl p-4 border border-slate-100 shadow-sm flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${
                    b.type === 'newborn'
                      ? 'bg-saffron-100 text-saffron-600'
                      : b.type === 'postnatal'
                      ? 'bg-purple-100 text-purple-700'
                      : 'bg-brand-100 text-brand-800'
                  }`}
                >
                  {b.type === 'newborn' ? (
                    <Baby className="w-5 h-5" />
                  ) : b.type === 'postnatal' ? (
                    <HeartHandshake className="w-5 h-5" />
                  ) : (
                    <User className="w-5 h-5" />
                  )}
                </div>
                <div className="min-w-0">
                  <h2 className="font-bold text-slate-900 truncate">{b.name}</h2>
                  <p className="text-xs text-slate-500 truncate">
                    {b.husbandOrFatherName} • {t.village}: {b.village} • {b.age}
                  </p>
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 text-[11px] font-bold shrink-0">
                {typeLabel(b.type)}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
