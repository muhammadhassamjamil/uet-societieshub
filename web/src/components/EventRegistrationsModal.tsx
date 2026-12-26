import React, { useState, useEffect, useCallback } from 'react';
import {
  Users,
  User,
  Search,
  Download,
  RefreshCw,
  Mail,
  Hash,
  Calendar,
  StickyNote,
  AlertCircle,
} from 'lucide-react';
import { Event, EventRegistration } from '../types';
import { supabase } from '../lib/supabase';
import { useToast } from './Toast';
import { Modal } from './common/Modal';
import { formatPKTDate, formatPKTTime } from '../utils/date';

interface EventRegistrationsModalProps {
  isOpen: boolean;
  onClose: () => void;
  event: Event | null;
}

export const EventRegistrationsModal: React.FC<EventRegistrationsModalProps> = ({
  isOpen,
  onClose,
  event,
}) => {
  const { showToast } = useToast();
  const [registrations, setRegistrations] = useState<EventRegistration[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [filterType, setFilterType] = useState<'all' | 'individual' | 'team'>('all');

  const fetchRegistrations = useCallback(async () => {
    if (!event) return;
    setLoading(true);
    setError(null);
    try {
      const { data, error: fetchErr } = await supabase
        .from('event_registrations')
        .select('*, user:profiles(*)')
        .eq('event_id', event.id)
        .eq('status', 'registered')
        .order('created_at', { ascending: false });

      if (fetchErr) throw fetchErr;
      setRegistrations((data as EventRegistration[]) || []);
    } catch (err: any) {
      console.error('Failed to load event registrations:', err);
      const msg =
        err?.code === 'PGRST205'
          ? 'The event_registrations table has not been applied to Supabase yet. Run migration 20260101000013_event_registrations_and_fixes.sql.'
          : err?.message || 'Could not load event registrations.';
      setError(msg);
      showToast(msg, 'error');
    } finally {
      setLoading(false);
    }
  }, [event, showToast]);

  useEffect(() => {
    if (isOpen && event) {
      setSearch('');
      setFilterType('all');
      void fetchRegistrations();
    }
  }, [isOpen, event, fetchRegistrations]);

  if (!isOpen || !event) return null;

  const filtered = registrations.filter((reg) => {
    if (filterType !== 'all' && reg.participation_type !== filterType) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      (reg.user?.full_name || '').toLowerCase().includes(q) ||
      (reg.user?.roll_number || '').toLowerCase().includes(q) ||
      (reg.user?.email || '').toLowerCase().includes(q) ||
      (reg.user?.department || '').toLowerCase().includes(q) ||
      (reg.team_name || '').toLowerCase().includes(q)
    );
  });

  const individualCount = registrations.filter((r) => r.participation_type === 'individual').length;
  const teamCount = registrations.filter((r) => r.participation_type === 'team').length;

  const handleExportCsv = () => {
    if (registrations.length === 0) return;
    const escape = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const headers = [
      'Student Name',
      'Roll Number',
      'Email',
      'Department',
      'Semester',
      'Participation Type',
      'Team Name / Members',
      'Notes',
      'Registered At (PKT)',
    ];
    const rows = registrations.map((r) =>
      [
        r.user?.full_name || '',
        r.user?.roll_number || '',
        r.user?.email || '',
        r.user?.department || '',
        r.user?.semester ?? '',
        r.participation_type,
        r.team_name || '',
        r.notes || '',
        `${formatPKTDate(r.created_at)} ${formatPKTTime(r.created_at)}`,
      ]
        .map(escape)
        .join(',')
    );
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${event.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-registrations.csv`;
    link.click();
    URL.revokeObjectURL(url);
    showToast('Registrations exported as CSV!', 'success');
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Event Registrations"
      description={`${event.society?.name || 'UET Society'} • ${event.title}`}
      maxWidth="max-w-2xl"
    >
      <div className="p-6 space-y-4 text-xs max-h-[80vh] flex flex-col">
        {/* Stats Row */}
        <div className="grid grid-cols-3 gap-3">
          <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200/80 text-center">
            <p className="text-xl font-extrabold text-teal-800">{registrations.length}</p>
            <p className="text-[11px] font-semibold text-teal-700">Total Registered</p>
          </div>
          <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200/80 text-center">
            <p className="text-xl font-extrabold text-slate-900">{individualCount}</p>
            <p className="text-[11px] font-semibold text-slate-500">Individual</p>
          </div>
          <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200/80 text-center">
            <p className="text-xl font-extrabold text-slate-900">{teamCount}</p>
            <p className="text-[11px] font-semibold text-slate-500">Team Entries</p>
          </div>
        </div>

        {/* Search & Actions */}
        <div className="flex flex-col sm:flex-row gap-2 sm:items-center justify-between">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by name, roll number, email, or team..."
              className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-8 pr-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-teal-600"
            />
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            {(['all', 'individual', 'team'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setFilterType(t)}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold capitalize transition cursor-pointer ${
                  filterType === t
                    ? 'bg-teal-700 text-white'
                    : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                {t}
              </button>
            ))}

            <button
              type="button"
              onClick={() => void fetchRegistrations()}
              className="p-1.5 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-600 cursor-pointer"
              title="Refresh"
              aria-label="Refresh registrations"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>

            <button
              type="button"
              onClick={handleExportCsv}
              disabled={registrations.length === 0}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-teal-800 font-semibold disabled:opacity-40 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>CSV</span>
            </button>
          </div>
        </div>

        {/* List */}
        <div className="flex-1 overflow-y-auto space-y-2.5 pr-1 min-h-[200px]">
          {loading ? (
            <div className="py-10 text-center text-slate-400">Loading registrations...</div>
          ) : error ? (
            <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <p className="leading-relaxed">{error}</p>
            </div>
          ) : filtered.length === 0 ? (
            <div className="py-12 text-center text-slate-400">
              {registrations.length === 0
                ? 'No students have registered for this event yet.'
                : 'No registrations match your search/filter.'}
            </div>
          ) : (
            filtered.map((reg) => (
              <div
                key={reg.id}
                className="p-4 rounded-2xl bg-white border border-slate-200/90 hover:border-emerald-300 transition space-y-2"
              >
                <div className="flex items-start justify-between gap-3 flex-wrap">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-200 text-teal-800 font-extrabold flex items-center justify-center shrink-0">
                      {(reg.user?.full_name || 'S').charAt(0)}
                    </div>
                    <div>
                      <p className="font-bold text-slate-900 text-sm">
                        {reg.user?.full_name || 'UET Student'}
                      </p>
                      <div className="flex items-center gap-2 text-[11px] text-slate-500 flex-wrap">
                        <span className="font-mono font-semibold text-teal-700 flex items-center gap-0.5">
                          <Hash className="w-3 h-3" />
                          {reg.user?.roll_number || 'N/A'}
                        </span>
                        <span>&bull;</span>
                        <span>{reg.user?.department || 'Engineering'}</span>
                        {reg.user?.semester && (
                          <>
                            <span>&bull;</span>
                            <span>Sem {reg.user.semester}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase ${
                      reg.participation_type === 'team'
                        ? 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                        : 'bg-emerald-50 text-teal-800 border border-emerald-200'
                    }`}
                  >
                    {reg.participation_type === 'team' ? (
                      <Users className="w-3 h-3" />
                    ) : (
                      <User className="w-3 h-3" />
                    )}
                    {reg.participation_type}
                  </span>
                </div>

                <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-500 pt-1">
                  {reg.user?.email && (
                    <span className="flex items-center gap-1 font-mono">
                      <Mail className="w-3 h-3 text-slate-400" />
                      {reg.user.email}
                    </span>
                  )}
                  <span className="flex items-center gap-1">
                    <Calendar className="w-3 h-3 text-slate-400" />
                    {formatPKTDate(reg.created_at)} &bull; {formatPKTTime(reg.created_at)}
                  </span>
                </div>

                {reg.team_name && (
                  <div className="p-2.5 rounded-xl bg-indigo-50/70 border border-indigo-100 text-[11px] text-indigo-900">
                    <strong>Team:</strong> {reg.team_name}
                  </div>
                )}

                {reg.notes && (
                  <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/70 text-[11px] text-slate-600 flex items-start gap-1.5">
                    <StickyNote className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                    <span>{reg.notes}</span>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </Modal>
  );
};
