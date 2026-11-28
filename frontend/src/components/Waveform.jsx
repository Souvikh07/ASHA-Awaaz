import React from 'react';

export function Waveform({ bars = [], active = false }) {
  const safeBars = bars.length ? bars : new Array(24).fill(12);
  return (
    <div className="flex items-center justify-center gap-1 h-16 px-3" aria-hidden="true">
      {safeBars.map((val, idx) => (
        <div
          key={idx}
          className={`w-1.5 rounded-full transition-all duration-100 ${
            active ? 'bg-gradient-to-t from-brand-700 to-saffron-400' : 'bg-brand-200'
          }`}
          style={{ height: `${Math.max(12, Math.min(100, val))}%` }}
        />
      ))}
    </div>
  );
}
