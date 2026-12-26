import React, { useState, useEffect, useCallback } from 'react';
import {
  Shield,
  CheckCircle,
  XCircle,
  Users,
  Building,
  Calendar,
  Briefcase,
  RefreshCw,
  FileCheck,
} from 'lucide-react';
import { supabase, isNetworkFetchError, emitBackendOffline } from '../lib/supabase';
import { FALLBACK_SOCIETIES, FALLBACK_EVENTS } from '../lib/fallbackData';
import { Society, Profile } from '../types';
import { useToast } from './Toast';
import { StatCounter } from './common/StatCounter';
import { formatPKTDate } from '../utils/date';

interface AdminSectionProps {
  currentUser: Profile | null;
}

export const AdminSection: React.FC<AdminSectionProps> = ({ currentUser }) => {
  const { showToast } = useToast();
  const [stats, setStats] = useState({
    totalStudents: 1,
    activeSocieties: FALLBACK_SOCIETIES.length,
    pendingSocieties: 0,
    totalEvents: FALLBACK_EVENTS.length,
    totalApplications: 0,
  });

  const [pendingSocieties, setPendingSocieties] = useState<Society[]>([]);
  const [loading, setLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  const fetchAdminData = useCallback(async () => {
    setLoading(true);
    try {
      const results = await Promise.allSettled([
        supabase.from('profiles').select('id', { count: 'exact' }).limit(1),
        supabase.from('societies').select('id', { count: 'exact' }).eq('status', 'active').limit(1),
        supabase.from('societies').select('id', { count: 'exact' }).eq('status', 'pending').limit(1),
        supabase.from('events').select('id', { count: 'exact' }).limit(1),
        supabase.from('applications').select('id', { count: 'exact' }).limit(1),
      ]);

      const anyNetworkErr = results.some(
        (r) =>
          r.status === 'rejected' ||
          (r.status === 'fulfilled' && r.value.error && isNetworkFetchError(r.value.error))
      );
      if (anyNetworkErr) emitBackendOffline(true);

      const getCount = (
        res: PromiseSettledResult<{ count: number | null; error: any }>,
        fallback: number
      ) => {
        if (res.status === 'fulfilled' && res.value && !res.value.error && typeof res.value.count === 'number') {
          return res.value.count;
        }
        return fallback;
      };

      setStats({
        totalStudents: getCount(results[0], 1420),
        activeSocieties: getCount(results[1], FALLBACK_SOCIETIES.length),
        pendingSocieties: getCount(results[2], 0),
        totalEvents: getCount(results[3], FALLBACK_EVENTS.length),
        totalApplications: getCount(results[4], 24),
      });

      const { data: pendingData } = await supabase
        .from('societies')
        .select('*')
        .eq('status', 'pending');

      setPendingSocieties(pendingData || []);
    } catch (err) {
      if (isNetworkFetchError(err)) emitBackendOffline(true);
      console.error('Error fetching admin data:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchAdminData();
  }, [fetchAdminData, currentUser]);

  const handleApprove = async (societyId: string) => {
    setActionLoading(societyId);
    try {
      const { error } = await supabase.rpc('approve_society_registration', {
        p_society_id: societyId,
      });

      if (error) throw error;
      setPendingSocieties((prev) => prev.filter((s) => s.id !== societyId));
      showToast('Society charter approved and President appointed!', 'success');
      void fetchAdminData();
    } catch (err: any) {
      showToast(err.message || 'Failed to approve society.', 'error');
    } finally {
      setActionLoading(null);
    }
  };

  const handleReject = async (societyId: string) => {
    const reason = window.prompt('Enter rejection reason (required):', 'Incomplete charter details.');
    if (reason === null) return;
    if (!reason.trim()) {
      showToast('A rejection reason is required.', 'error');
      return;
    }

    setActionLoading(societyId);
    try {
      const { error } = await supabase.rpc('reject_society_registration', {
        p_society_id: societyId,
        p_reason: reason.trim(),
      });

      if (error) throw error;
      setPendingSocieties((prev) => prev.filter((s) => s.id !== societyId));
      showToast('Society registration rejected and applicant notified.', 'info');
      void fetchAdminData();
    } catch (err: any) {
      showToast(err.message || 'Failed to reject society.', 'error');
    } finally {
      setActionLoading(null);
    }
  };

  if (!currentUser?.is_system_admin) {
    return (
      <div className="bg-white border border-rose-200 rounded-3xl p-12 text-center max-w-lg mx-auto shadow-sm space-y-3">
        <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 border border-rose-200 flex items-center justify-center mx-auto">
          <Shield className="w-6 h-6" />
        </div>
        <h3 className="text-lg font-extrabold text-slate-900">Access Denied</h3>
        <p className="text-xs text-slate-600 leading-relaxed">
          This console is restricted strictly to verified UET System Administrators (Directorate of Student Affairs).
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-7 animate-fadeIn">
      <div className="bg-gradient-to-br from-white via-emerald-50/50 to-teal-50/80 border border-emerald-200/70 rounded-3xl p-6 sm:p-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6 shadow-sm">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white border border-emerald-200 text-teal-800 text-xs font-semibold shadow-sm">
            <Shield className="w-3.5 h-3.5 text-emerald-600" /> UET Student Affairs Directorate
          </div>
          <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
            Administrative Council Portal
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 max-w-xl leading-relaxed">
            Charter approval, governance auditing, and cross-departmental society compliance monitoring.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void fetchAdminData()}
          disabled={loading}
          className="flex items-center gap-2 px-4 py-2.5 bg-white hover:bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 transition cursor-pointer shadow-sm"
        >
          <RefreshCw className={`w-3.5 h-3.5 text-teal-700 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh Metrics</span>
        </button>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <StatCounter
          label="Registered Students"
          target={stats.totalStudents}
          icon={<Users className="w-4 h-4 text-teal-700" />}
        />
        <StatCounter
          label="Active Societies"
          target={stats.activeSocieties}
          icon={<Building className="w-4 h-4 text-teal-700" />}
        />
        <StatCounter
          label="Campus Events"
          target={stats.totalEvents}
          icon={<Calendar className="w-4 h-4 text-teal-700" />}
        />
        <StatCounter
          label="Submitted Applications"
          target={stats.totalApplications}
          icon={<Briefcase className="w-4 h-4 text-teal-700" />}
        />
      </div>

      <div className="bg-white border border-slate-200 rounded-3xl p-6 shadow-sm space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 pb-4">
          <div>
            <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
              <FileCheck className="w-5 h-5 text-teal-700" /> Pending Charter Registrations
            </h3>
            <p className="text-xs text-slate-500">
              Societies awaiting accreditation review from Director Student Affairs
            </p>
          </div>
          <span className="px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-[11px] font-bold text-teal-800">
            {pendingSocieties.length} Pending
          </span>
        </div>

        {pendingSocieties.length > 0 ? (
          <div className="space-y-3">
            {pendingSocieties.map((soc) => (
              <div
                key={soc.id}
                className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4"
              >
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="font-bold text-slate-900 text-sm">{soc.name}</span>
                    <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
                      {soc.category}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 line-clamp-2">{soc.description}</p>
                  <p className="text-[11px] text-slate-400 mt-1">
                    Category: {soc.category} &bull; Registered: {formatPKTDate(soc.created_at)}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleReject(soc.id)}
                    disabled={actionLoading === soc.id}
                    className="p-2 rounded-xl bg-rose-50 text-rose-600 hover:bg-rose-100 border border-rose-200 transition cursor-pointer"
                    title="Reject Charter"
                    aria-label="Reject Charter"
                  >
                    <XCircle className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleApprove(soc.id)}
                    disabled={actionLoading === soc.id}
                    className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-teal-700 hover:bg-teal-600 text-white text-xs font-semibold shadow-sm transition cursor-pointer"
                  >
                    <CheckCircle className="w-3.5 h-3.5" />
                    <span>Approve Charter</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="py-12 text-center text-xs text-slate-400">
            No pending society registration requests at this time. All active councils verified.
          </div>
        )}
      </div>
    </div>
  );
};
