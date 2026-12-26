import React from 'react';
import { Clock, AlertCircle } from 'lucide-react';
import { formatPKTDate, isClosingSoon } from '../../utils/date';

export interface DeadlineBadgeProps {
  deadline?: string;
  deadlineIso?: string;
}

export const DeadlineBadge: React.FC<DeadlineBadgeProps> = ({ deadline, deadlineIso }) => {
  const targetDate = deadline || deadlineIso || '';
  const urgent = targetDate ? isClosingSoon(targetDate, 72) : false;
  const formatted = targetDate
    ? formatPKTDate(targetDate, { month: 'short', day: 'numeric', year: 'numeric' })
    : 'TBA';

  return (
    <div
      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold border whitespace-nowrap ${
        urgent
          ? 'bg-amber-50 text-amber-800 border-amber-200'
          : 'bg-slate-50 text-slate-600 border-slate-200'
      }`}
    >
      {urgent ? (
        <>
          <span className="relative flex h-2 w-2">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75"></span>
            <span className="relative inline-flex rounded-full h-2 w-2 bg-amber-500"></span>
          </span>
          <AlertCircle className="w-3.5 h-3.5 text-amber-600" />
          <span>Closing Soon: {formatted}</span>
        </>
      ) : (
        <>
          <Clock className="w-3.5 h-3.5 text-slate-400" />
          <span>Deadline: {formatted}</span>
        </>
      )}
    </div>
  );
};
