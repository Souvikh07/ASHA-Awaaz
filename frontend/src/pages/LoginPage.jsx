import React, { useState } from 'react';
import { Mic, Clock, Zap, Sparkles, ShieldCheck, ArrowRight } from 'lucide-react';
import { useAuth } from '../store/AuthContext';
import { useToast } from '../store/ToastContext';

export function LoginPage() {
  const { t, uiLang, changeLang, login, register, sessionExpiredMsg, clearSessionExpiredMsg } = useAuth();
  const { pushToast } = useToast();

  const [mode, setMode] = useState('login');
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState({
    name: '',
    phone: '',
    password: '',
    village: '',
    block: '',
    district: '',
    state: uiLang === 'hi' ? 'बिहार' : 'Bihar'
  });

  const handleDemoLogin = async () => {
    setLoading(true);
    try {
      await login('9876543210', 'asha1234', true);
      pushToast(
        uiLang === 'hi'
          ? 'डेमो मोड शुरू! किरण कुमारी (बिहार) के रूप में लॉगिन।'
          : 'Demo mode active! Logged in as Kiran Kumari (Bihar)',
        'success'
      );
    } catch (err) {
      pushToast(err.message || 'Demo login failed.', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      if (mode === 'login') {
        await login(form.phone.trim(), form.password, false);
      } else {
        await register({
          name: form.name.trim(),
          phone: form.phone.trim(),
          password: form.password,
          village: form.village.trim(),
          block: form.block.trim(),
          district: form.district.trim(),
          state: form.state.trim() || 'Bihar',
          preferredLanguage: uiLang === 'en' ? 'en' : 'hi'
        });
      }
    } catch (err) {
      pushToast(err.message || 'Authentication failed', 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-brand-900 via-brand-800 to-cream flex flex-col">
      {/* Top Language Toggle (2 options: हिंदी / English) */}
      <div className="max-w-4xl w-full mx-auto px-4 pt-4 flex items-center justify-between text-white">
        <div className="flex items-center gap-2">
          <div className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center font-extrabold">
            {uiLang === 'hi' ? 'आ' : 'A'}
          </div>
          <span className="font-extrabold tracking-tight">{t.appName}</span>
        </div>
        <div className="inline-flex bg-white/15 rounded-xl p-0.5">
          {[
            { code: 'hi', label: 'हिंदी' },
            { code: 'en', label: 'English' }
          ].map((l) => (
            <button
              key={l.code}
              type="button"
              onClick={() => changeLang(l.code)}
              className={`px-3 py-1 rounded-lg text-xs font-bold min-h-0 transition ${
                uiLang === l.code ? 'bg-white text-brand-900' : 'text-brand-100'
              }`}
            >
              {l.label}
            </button>
          ))}
        </div>
      </div>

      <div className="max-w-4xl w-full mx-auto px-4 py-6 sm:py-10 grid grid-cols-1 md:grid-cols-2 gap-6 items-center flex-1">
        {/* Hero Value Proposition */}
        <div className="text-white space-y-5">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-saffron-400/20 border border-saffron-300/30 text-saffron-100 text-xs font-bold">
            <Mic className="w-3.5 h-3.5 text-saffron-400" />
            {t.heroBadge}
          </div>
          <h1 className="text-3xl sm:text-4xl font-extrabold leading-tight">
            {t.tagline}
          </h1>
          <p className="text-brand-100 text-sm sm:text-base leading-relaxed">
            {t.heroDesc}
          </p>

          <div className="grid grid-cols-2 gap-3 pt-1">
            <div className="rounded-2xl bg-white/10 border border-white/15 p-3.5">
              <Clock className="w-5 h-5 text-saffron-400 mb-1" />
              <div className="text-lg font-extrabold">{t.heroStat1}</div>
              <div className="text-xs text-brand-100">{t.heroStat1Sub}</div>
            </div>
            <div className="rounded-2xl bg-white/10 border border-white/15 p-3.5">
              <Zap className="w-5 h-5 text-emerald-300 mb-1" />
              <div className="text-lg font-extrabold">{t.heroStat2}</div>
              <div className="text-xs text-brand-100">{t.heroStat2Sub}</div>
            </div>
          </div>

          <button
            type="button"
            onClick={handleDemoLogin}
            disabled={loading}
            className="w-full py-4 px-5 rounded-2xl bg-saffron-400 hover:bg-saffron-500 text-slate-950 font-extrabold text-sm sm:text-base shadow-xl flex items-center justify-center gap-2 transition"
          >
            <Sparkles className="w-5 h-5" />
            {t.demoModeBtn}
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        {/* Auth Card */}
        <div className="bg-white rounded-3xl p-6 shadow-2xl border border-brand-100 space-y-4">
          {sessionExpiredMsg && (
            <div className="bg-amber-50 border border-amber-200 text-amber-900 rounded-2xl p-3 text-xs font-medium flex items-center justify-between gap-2">
              <span>{sessionExpiredMsg}</span>
              <button type="button" onClick={clearSessionExpiredMsg} className="underline min-h-0">OK</button>
            </div>
          )}

          <div className="flex gap-2 bg-slate-100 p-1 rounded-2xl">
            <button
              type="button"
              onClick={() => setMode('login')}
              className={`flex-1 py-2 rounded-xl text-sm font-bold transition ${
                mode === 'login' ? 'bg-white text-brand-800 shadow-sm' : 'text-slate-600'
              }`}
            >
              {t.loginTitle}
            </button>
            <button
              type="button"
              onClick={() => setMode('register')}
              className={`flex-1 py-2 rounded-xl text-sm font-bold transition ${
                mode === 'register' ? 'bg-white text-brand-800 shadow-sm' : 'text-slate-600'
              }`}
            >
              {t.registerTitle}
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3">
            {mode === 'register' && (
              <div>
                <label className="text-xs font-bold text-slate-600">{t.fullName}</label>
                <input
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder={uiLang === 'hi' ? 'किरण कुमारी' : 'Kiran Kumari'}
                  className="w-full mt-1 px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
                />
              </div>
            )}

            <div>
              <label className="text-xs font-bold text-slate-600">{t.phone}</label>
              <input
                required
                type="tel"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="9876543210"
                className="w-full mt-1 px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
              />
            </div>

            <div>
              <label className="text-xs font-bold text-slate-600">{t.password}</label>
              <input
                required
                type="password"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                placeholder="••••••"
                className="w-full mt-1 px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
              />
            </div>

            {mode === 'register' && (
              <div className="grid grid-cols-2 gap-2.5">
                <input
                  required
                  placeholder={t.village}
                  value={form.village}
                  onChange={(e) => setForm({ ...form, village: e.target.value })}
                  className="px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
                />
                <input
                  required
                  placeholder={t.block}
                  value={form.block}
                  onChange={(e) => setForm({ ...form, block: e.target.value })}
                  className="px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
                />
                <input
                  required
                  placeholder={t.district}
                  value={form.district}
                  onChange={(e) => setForm({ ...form, district: e.target.value })}
                  className="px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
                />
                <input
                  required
                  placeholder={t.state}
                  value={form.state}
                  onChange={(e) => setForm({ ...form, state: e.target.value })}
                  className="px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3.5 rounded-2xl bg-brand-700 hover:bg-brand-800 text-white font-extrabold text-sm shadow-md disabled:opacity-60"
            >
              {loading ? t.pleaseWait : mode === 'login' ? t.loginBtn : t.registerBtn}
            </button>
          </form>

          <div className="pt-2 border-t border-slate-100 flex items-center gap-2 text-[11px] text-slate-500">
            <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{t.privacyNote}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
