import React from 'react';
import { Link, NavLink } from 'react-router-dom';
import { Home, Users, History, BarChart3, LogOut, Globe, Sparkles } from 'lucide-react';
import { useAuth } from '../store/AuthContext';
import { OfflineBanner } from './OfflineBanner';

export function NavShell({ children, isOnline, pendingCount, isSyncing, onSyncNow }) {
  const { worker, t, uiLang, changeLang, demoMode, logout } = useAuth();

  const navItems = [
    { to: '/', label: t.navHome, icon: Home },
    { to: '/beneficiaries', label: t.navBeneficiaries, icon: Users },
    { to: '/history', label: t.navHistory, icon: History },
    { to: '/dashboard', label: t.navDashboard, icon: BarChart3 }
  ];

  return (
    <div className="min-h-screen flex flex-col bg-cream">
      {/* Top App Bar */}
      <header className="sticky top-0 z-30 glass-card border-b border-brand-100/80">
        <div className="max-w-3xl mx-auto px-4 h-16 flex items-center justify-between gap-2">
          <Link
            to="/"
            aria-label={t.navHome}
            className="flex items-center gap-2.5 min-w-0 cursor-pointer hover:opacity-85 transition"
          >
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-brand-700 to-emerald-600 text-white flex items-center justify-center font-extrabold shadow-sm shrink-0">
              {uiLang === 'hi' ? 'आ' : 'A'}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="font-extrabold text-base text-brand-900 truncate">{t.appName}</span>
                {demoMode && (
                  <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-saffron-100 text-saffron-600 text-[10px] font-bold">
                    <Sparkles className="w-3 h-3" /> Demo
                  </span>
                )}
              </div>
              {worker && (
                <p className="text-[11px] text-slate-500 truncate">
                  {worker.name} • {worker.village}, {worker.district}
                </p>
              )}
            </div>
          </Link>

          <div className="flex items-center gap-1.5 shrink-0">
            <div className="inline-flex items-center bg-slate-100 rounded-xl p-0.5">
              <Globe className="w-3.5 h-3.5 text-slate-500 ml-1.5 mr-1 hidden sm:block" />
              {[
                { code: 'hi', label: 'हिंदी' },
                { code: 'en', label: 'English' }
              ].map((l) => (
                <button
                  key={l.code}
                  type="button"
                  onClick={() => changeLang(l.code)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold min-h-0 transition ${
                    uiLang === l.code ? 'bg-white text-brand-800 shadow-sm' : 'text-slate-600'
                  }`}
                >
                  {l.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => logout()}
              aria-label="Logout"
              title="Logout"
              className="p-2 rounded-xl text-slate-500 hover:bg-slate-100 min-h-0"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
        <OfflineBanner
          isOnline={isOnline}
          pendingCount={pendingCount}
          isSyncing={isSyncing}
          onSyncNow={onSyncNow}
        />
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-3xl w-full mx-auto px-3 sm:px-4 pt-4 pb-24">
        {children}
      </main>

      {/* Mobile-first Bottom Nav */}
      <nav
        aria-label="Primary Navigation"
        className="fixed bottom-0 inset-x-0 z-30 glass-card border-t border-slate-200/80 shadow-[0_-4px_20px_rgba(0,0,0,0.05)]"
      >
        <div className="max-w-3xl mx-auto grid grid-cols-4 h-16">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) =>
                  `flex flex-col items-center justify-center gap-0.5 text-[11px] font-bold transition min-h-0 ${
                    isActive ? 'text-brand-700' : 'text-slate-500 hover:text-slate-800'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <div
                      className={`px-3 py-1 rounded-full transition ${
                        isActive ? 'bg-brand-100 text-brand-800' : ''
                      }`}
                    >
                      <Icon className="w-5 h-5" />
                    </div>
                    <span className="truncate max-w-full px-1">{item.label}</span>
                  </>
                )}
              </NavLink>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
