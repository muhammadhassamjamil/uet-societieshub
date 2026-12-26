import React from 'react';
import { Terminal, Code, Cpu, Globe2, BookOpen, HeartHandshake, ShieldCheck } from 'lucide-react';

interface SocietyTickerItem {
  name: string;
  category: string;
  icon: React.ReactNode;
}

const FEATURED_TICKER: SocietyTickerItem[] = [
  { name: 'ACM UET Lahore', category: 'Computing & Hackathons', icon: <Terminal className="w-4 h-4 text-teal-700" /> },
  { name: 'IEEE UET Student Branch', category: 'Robotics & Hardware', icon: <Cpu className="w-4 h-4 text-sky-600" /> },
  { name: 'UET Debating Society', category: 'Parliamentary & Bilingual', icon: <BookOpen className="w-4 h-4 text-amber-600" /> },
  { name: 'Environmental Protection Society', category: 'Green Initiatives', icon: <Globe2 className="w-4 h-4 text-emerald-600" /> },
  { name: 'UET Blood Donor Society', category: 'Health & Welfare', icon: <HeartHandshake className="w-4 h-4 text-rose-600" /> },
  { name: 'UET AI & Robotics Club', category: 'Autonomous Systems', icon: <Code className="w-4 h-4 text-indigo-600" /> },
];

export const MarqueeTicker: React.FC = () => {
  return (
    <div className="relative w-full overflow-hidden rounded-2xl border border-slate-200/80 bg-white/80 py-3">
      {/* Soft edge fade masks */}
      <div className="pointer-events-none absolute left-0 top-0 bottom-0 w-14 sm:w-24 bg-gradient-to-r from-white to-transparent z-10" />
      <div className="pointer-events-none absolute right-0 top-0 bottom-0 w-14 sm:w-24 bg-gradient-to-l from-white to-transparent z-10" />

      <div className="flex w-max gap-4 animate-marquee hover:[animation-play-state:paused]">
        {[...FEATURED_TICKER, ...FEATURED_TICKER, ...FEATURED_TICKER].map((item, idx) => (
          <div
            key={idx}
            className="flex items-center gap-2.5 px-3.5 py-1.5 rounded-xl bg-slate-50/90 border border-slate-200/80 text-xs text-slate-600 shrink-0 hover:border-teal-300 hover:bg-emerald-50/50 transition group cursor-default"
          >
            <div className="p-1 rounded-lg bg-white border border-slate-200/70 group-hover:scale-105 transition">
              {item.icon}
            </div>
            <span className="font-bold text-slate-800 group-hover:text-teal-800 transition">
              {item.name}
            </span>
            <span className="text-[10px] text-slate-400 uppercase tracking-wider font-semibold">
              &bull; {item.category}
            </span>
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 opacity-80" />
          </div>
        ))}
      </div>
    </div>
  );
};
