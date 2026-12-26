import React, { useEffect, useState } from 'react';

export interface StatCounterProps {
  end?: number;
  target?: number;
  value?: number;
  label: string;
  suffix?: string;
  duration?: number;
  icon?: React.ReactNode;
}

export const StatCounter: React.FC<StatCounterProps> = ({
  end,
  target,
  value,
  label,
  suffix = '',
  duration = 900,
  icon,
}) => {
  const targetNumber = end ?? target ?? value ?? 0;
  const [count, setCount] = useState(0);

  useEffect(() => {
    let startTimestamp: number | null = null;
    const step = (timestamp: number) => {
      if (!startTimestamp) startTimestamp = timestamp;
      const progress = Math.min((timestamp - startTimestamp) / duration, 1);
      const current = Math.floor(targetNumber * (1 - (1 - progress) * (1 - progress)));
      setCount(current);

      if (progress < 1) {
        window.requestAnimationFrame(step);
      } else {
        setCount(targetNumber);
      }
    };

    window.requestAnimationFrame(step);
  }, [targetNumber, duration]);

  return (
    <div className="flex items-center gap-3 p-3.5 sm:p-4 rounded-2xl bg-white/95 border border-slate-200/80 shadow-sm">
      {icon && (
        <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200/70 text-teal-700 flex items-center justify-center shrink-0">
          {icon}
        </div>
      )}
      <div className="min-w-0">
        <div className="text-lg sm:text-xl font-extrabold text-slate-900 tracking-tight leading-none">
          {count}
          {suffix}
        </div>
        <div className="text-[11px] text-slate-500 font-medium mt-1 truncate">{label}</div>
      </div>
    </div>
  );
};
