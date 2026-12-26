import React, { useState, useEffect, useCallback } from 'react';
import {
  Briefcase,
  CheckCircle,
  Send,
  FileCheck,
  Link as LinkIcon,
  AlertCircle,
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { supabase, isNetworkFetchError, emitBackendOffline } from '../lib/supabase';
import { FALLBACK_HIRINGS } from '../lib/fallbackData';
import { Hiring, Profile, Application } from '../types';
import { useToast } from './Toast';
import { isValidUrl } from '../utils/validation';
import { ErrorState } from './common/ErrorState';
import { Modal } from './common/Modal';
import { DeadlineBadge } from './common/DeadlineBadge';

interface HiringSectionProps {
  currentUser: Profile | null;
  onRequireAuth: () => void;
  selectedHiringForApply?: Hiring | null;
  onClearSelectedHiring?: () => void;
  cachedHirings?: Hiring[];
  onCacheHirings?: (hirings: Hiring[]) => void;
}

export const HiringSection: React.FC<HiringSectionProps> = ({
  currentUser,
  onRequireAuth,
  selectedHiringForApply,
  onClearSelectedHiring,
  cachedHirings = [],
  onCacheHirings,
}) => {
  const { showToast } = useToast();
  const [hirings, setHirings] = useState<Hiring[]>(cachedHirings);
  const [loading, setLoading] = useState(cachedHirings.length === 0);
  const [fetchError, setFetchError] = useState<string | null>(null);

  const [activeHiring, setActiveHiring] = useState<Hiring | null>(null);
  const [selectedPosition, setSelectedPosition] = useState('');
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [resumeLink, setResumeLink] = useState('');
  const [portfolioLink, setPortfolioLink] = useState('');
  const [urlErrors, setUrlErrors] = useState<{ resume?: string; portfolio?: string }>({});
  const [submittingApp, setSubmittingApp] = useState(false);
  const [appliedSuccess, setAppliedSuccess] = useState(false);
  const [confirmedSocietyName, setConfirmedSocietyName] = useState('');

  const [myApplications, setMyApplications] = useState<Application[]>([]);

  const fetchHirings = useCallback(async () => {
    setFetchError(null);
    try {
      const { data, error } = await supabase
        .from('hirings')
        .select(`*, society:societies(*)`)
        .eq('status', 'open')
        .order('deadline', { ascending: true });

      if (error) throw error;
      const processed = data || [];
      setHirings(processed);
      emitBackendOffline(false);

      if (onCacheHirings) onCacheHirings(processed);

      if (currentUser) {
        const { data: appData } = await supabase
          .from('applications')
          .select('*, hiring:hirings(*)')
          .eq('user_id', currentUser.id);
        setMyApplications(appData || []);
      }
    } catch (err: any) {
      if (isNetworkFetchError(err)) {
        emitBackendOffline(true);
        setHirings(FALLBACK_HIRINGS);
        if (onCacheHirings) onCacheHirings(FALLBACK_HIRINGS);
      } else {
        console.error('Error fetching hirings:', err);
        setFetchError(err.message || 'Failed to load recruitment listings.');
      }
    } finally {
      setLoading(false);
    }
  }, [currentUser, onCacheHirings]);

  useEffect(() => {
    void fetchHirings();
  }, [fetchHirings]);

  const handleOpenApply = useCallback((hiring: Hiring) => {
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    setActiveHiring(hiring);
    setSelectedPosition(hiring.positions[0] || 'General Member');
    setAnswers({});
    setResumeLink('');
    setPortfolioLink('');
    setUrlErrors({});
    setAppliedSuccess(false);
    setConfirmedSocietyName(hiring.society?.name || 'the Society Executive Council');
  }, [currentUser, onRequireAuth]);

  useEffect(() => {
    if (selectedHiringForApply) {
      handleOpenApply(selectedHiringForApply);
    }
  }, [selectedHiringForApply, handleOpenApply]);

  const handleCloseModal = () => {
    setActiveHiring(null);
    setAppliedSuccess(false);
    setUrlErrors({});
    if (onClearSelectedHiring) onClearSelectedHiring();
  };

  const handleSubmitApplication = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeHiring || !currentUser) return;

    const errors: { resume?: string; portfolio?: string } = {};
    const trimmedResume = resumeLink.trim();
    const trimmedPortfolio = portfolioLink.trim();

    if (!trimmedResume) {
      errors.resume = 'Resume / CV link is required.';
    } else if (!isValidUrl(trimmedResume)) {
      errors.resume = 'Please enter a valid URL beginning with http:// or https:// (e.g. Google Drive link).';
    }

    if (trimmedPortfolio && !isValidUrl(trimmedPortfolio)) {
      errors.portfolio = 'Please enter a valid URL beginning with http:// or https:// (e.g. GitHub profile).';
    }

    if (Object.keys(errors).length > 0) {
      setUrlErrors(errors);
      showToast('Please fix URL format errors before submitting.', 'error');
      return;
    }

    setUrlErrors({});
    setSubmittingApp(true);
    const targetSociety = activeHiring.society?.name || confirmedSocietyName || 'the Society Directorate';
    setConfirmedSocietyName(targetSociety);

    try {
      const payload = {
        hiring_id: activeHiring.id,
        user_id: currentUser.id,
        position: selectedPosition,
        status: 'submitted',
        answers: {
          ...answers,
          resume_url: trimmedResume,
          portfolio_url: trimmedPortfolio || undefined,
          applicant_name: currentUser.full_name,
          roll_number: currentUser.roll_number,
          department: currentUser.department,
        },
        resume_url: trimmedResume || null,
      };

      const { error } = await supabase.from('applications').insert(payload);
      if (error) throw error;

      setAppliedSuccess(true);
      confetti({
        particleCount: 80,
        spread: 70,
        origin: { y: 0.6 },
        colors: ['#00796b', '#10b981', '#14b8a6', '#38bdf8'],
      });
      showToast(`Application for ${selectedPosition} submitted to ${targetSociety}!`, 'success');
      void fetchHirings();
    } catch (err: any) {
      console.error('Application submit error:', err);
      showToast(err.message || 'Failed to submit application.', 'error');
    } finally {
      setSubmittingApp(false);
    }
  };

  const relevantCustomQuestions = (activeHiring?.custom_questions || []).filter((q) => {
    const qLower = q.question.toLowerCase();
    return !(
      qLower.includes('github') ||
      qLower.includes('portfolio') ||
      qLower.includes('resume') ||
      qLower.includes('cv') ||
      qLower.includes('behance')
    );
  });

  return (
    <div className="space-y-7 animate-fadeIn">
      {/* Light Editorial Recruitment Hero */}
      <div className="relative overflow-hidden bg-gradient-to-br from-white via-emerald-50/60 to-teal-50/90 border border-emerald-200/70 rounded-3xl p-6 sm:p-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6 shadow-sm">
        <div className="absolute top-0 right-0 w-96 h-96 bg-emerald-300/15 rounded-full blur-3xl pointer-events-none" />
        <div className="relative space-y-2.5 max-w-2xl">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white border border-emerald-200 text-teal-800 text-xs font-semibold shadow-sm">
            <Briefcase className="w-3.5 h-3.5 text-emerald-600" /> Official UET Recruitment Portal
          </div>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
            Lead, Build &amp; Innovate in Student Councils
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
            Apply directly to executive bodies, technical developer wings, media directorates, and event operations teams across official university societies.
          </p>
        </div>

        {currentUser && (
          <div className="relative bg-white border border-emerald-200/80 rounded-2xl p-4 shrink-0 text-xs space-y-1 shadow-sm">
            <span className="text-slate-500 font-medium">Your Active Submissions:</span>
            <p className="text-2xl font-extrabold text-teal-700">{myApplications.length}</p>
            <span className="text-[10px] text-slate-400 font-mono">
              Roll: {currentUser.roll_number}
            </span>
          </div>
        )}
      </div>

      {fetchError && hirings.length === 0 && (
        <ErrorState
          title="Failed to Load Recruitment Opportunities"
          message={fetchError}
          onRetry={() => void fetchHirings()}
        />
      )}

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="bg-white border border-slate-200 rounded-3xl p-6 space-y-4 animate-pulse">
              <div className="flex justify-between items-start">
                <div className="w-10 h-10 rounded-2xl bg-slate-200/80" />
                <div className="w-24 h-6 rounded-full bg-slate-100" />
              </div>
              <div className="h-5 w-48 bg-slate-200/80 rounded" />
              <div className="space-y-2">
                <div className="h-3 w-full bg-slate-100 rounded" />
                <div className="h-3 w-3/4 bg-slate-100 rounded" />
              </div>
            </div>
          ))}
        </div>
      ) : hirings.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {hirings.map((hiring) => {
            const hasApplied = myApplications.some((a) => a.hiring_id === hiring.id);

            return (
              <div
                key={hiring.id}
                className="tech-card bg-white border border-slate-200/90 hover:border-emerald-300 rounded-3xl p-6 flex flex-col justify-between transition-all"
              >
                <div>
                  <div className="flex items-start justify-between gap-3 mb-4 flex-wrap">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-center font-extrabold text-teal-800 text-sm">
                        {hiring.society?.name?.charAt(0) || 'U'}
                      </div>
                      <div>
                        <h4 className="text-xs font-bold text-teal-700 uppercase tracking-wide">
                          {hiring.society?.name || 'Campus Society'}
                        </h4>
                        <span className="text-[11px] text-slate-400 font-medium">
                          {hiring.society?.category}
                        </span>
                      </div>
                    </div>

                    <DeadlineBadge deadlineIso={hiring.deadline} />
                  </div>

                  <h3 className="text-base font-extrabold text-slate-900 mb-2 tracking-tight">
                    {hiring.title}
                  </h3>
                  <p className="text-xs text-slate-600 line-clamp-3 leading-relaxed mb-4">
                    {hiring.description}
                  </p>

                  <div className="mb-4">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1.5">
                      Available Roles:
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {(hiring.positions || []).map((pos, idx) => (
                        <span
                          key={idx}
                          className="px-2.5 py-1 rounded-lg bg-emerald-50/70 border border-emerald-200/70 text-[11px] font-semibold text-teal-900"
                        >
                          {pos}
                        </span>
                      ))}
                    </div>
                  </div>

                  {hiring.requirements && (
                    <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200/80 text-[11px] text-slate-600 mb-4">
                      <span className="font-bold text-slate-800">Eligibility:</span> {hiring.requirements}
                    </div>
                  )}
                </div>

                <div className="pt-4 border-t border-slate-100 flex items-center justify-between">
                  <div className="text-xs text-slate-500">
                    <span className="text-slate-900 font-bold">{hiring.total_seats || 12}</span> Open Seats
                  </div>

                  {hasApplied ? (
                    <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-teal-800 text-xs font-bold">
                      <CheckCircle className="w-3.5 h-3.5" /> Applied
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleOpenApply(hiring)}
                      className="px-4 py-2 bg-teal-700 hover:bg-teal-600 text-white text-xs font-semibold rounded-xl shadow-sm transition cursor-pointer"
                    >
                      Apply Now &rarr;
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : !fetchError ? (
        <div className="bg-white border border-slate-200 rounded-3xl p-12 text-center shadow-sm">
          <p className="text-slate-500 text-sm">No open recruitment cycles right now.</p>
        </div>
      ) : null}

      {/* Application Modal */}
      <Modal
        isOpen={!!activeHiring}
        onClose={handleCloseModal}
        title={appliedSuccess ? 'Application Complete' : 'Society Council Application'}
        description={
          activeHiring
            ? `${confirmedSocietyName || activeHiring.society?.name || 'Campus Society'} • ${activeHiring.title}`
            : undefined
        }
        maxWidth="max-w-lg"
      >
        {appliedSuccess ? (
          <div className="p-6 text-center space-y-4">
            <div className="w-16 h-16 rounded-2xl bg-emerald-50 text-teal-700 border border-emerald-200 flex items-center justify-center mx-auto shadow-sm">
              <CheckCircle className="w-9 h-9" />
            </div>
            <h4 className="text-lg font-extrabold text-slate-900">Application Successfully Submitted!</h4>
            <p className="text-xs text-slate-600 max-w-sm mx-auto leading-relaxed">
              Your application for <span className="text-teal-700 font-bold">{selectedPosition}</span> has been submitted to{' '}
              <strong className="text-slate-900">{confirmedSocietyName || activeHiring?.society?.name || 'the Society Executive Council'}</strong>.
            </p>
            <div className="pt-2">
              <button
                type="button"
                onClick={handleCloseModal}
                className="px-6 py-2.5 bg-teal-700 hover:bg-teal-600 text-white text-xs font-semibold rounded-xl shadow-sm transition cursor-pointer"
              >
                Close &amp; Return
              </button>
            </div>
          </div>
        ) : activeHiring ? (
          <form onSubmit={handleSubmitApplication} className="p-6 space-y-4 text-xs">
            <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200/80 grid grid-cols-2 gap-2 text-[11px]">
              <div>
                <span className="text-slate-400">Applicant:</span>
                <p className="font-bold text-slate-900">{currentUser?.full_name}</p>
              </div>
              <div>
                <span className="text-slate-400">Roll Number:</span>
                <p className="font-mono font-bold text-teal-700">{currentUser?.roll_number}</p>
              </div>
              <div>
                <span className="text-slate-400">Department:</span>
                <p className="text-slate-700 font-medium">{currentUser?.department}</p>
              </div>
              <div>
                <span className="text-slate-400">Semester:</span>
                <p className="text-slate-700 font-medium">Semester {currentUser?.semester}</p>
              </div>
            </div>

            <div>
              <label htmlFor="hiring-position-select" className="text-slate-700 font-semibold block mb-1">
                Select Role / Position
              </label>
              <select
                id="hiring-position-select"
                value={selectedPosition}
                onChange={(e) => setSelectedPosition(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-slate-900 focus:outline-none focus:border-teal-600 cursor-pointer"
              >
                {(activeHiring.positions || []).map((pos, idx) => (
                  <option key={idx} value={pos}>
                    {pos}
                  </option>
                ))}
              </select>
            </div>

            {relevantCustomQuestions.map((q) => (
              <div key={q.id}>
                <label className="text-slate-700 font-semibold block mb-1">
                  {q.question} {q.required && <span className="text-rose-500">*</span>}
                </label>
                {q.type === 'textarea' ? (
                  <textarea
                    required={q.required}
                    rows={3}
                    value={answers[q.id] || ''}
                    onChange={(e) => setAnswers({ ...answers, [q.id]: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-slate-900 focus:outline-none focus:border-teal-600 resize-none"
                  />
                ) : (
                  <input
                    type="text"
                    required={q.required}
                    value={answers[q.id] || ''}
                    onChange={(e) => setAnswers({ ...answers, [q.id]: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-slate-900 focus:outline-none focus:border-teal-600"
                  />
                )}
              </div>
            ))}

            <div>
              <label htmlFor="resume-link-input" className="text-slate-700 font-semibold mb-1 flex items-center justify-between">
                <span className="flex items-center gap-1">
                  <FileCheck className="w-3.5 h-3.5 text-teal-700" />
                  <span>Resume / CV Link (Google Drive / PDF)</span>
                </span>
                <span className="text-teal-700 text-[10px] font-bold">Required</span>
              </label>
              <input
                id="resume-link-input"
                type="url"
                required
                placeholder="https://drive.google.com/file/d/..."
                value={resumeLink}
                onChange={(e) => {
                  setResumeLink(e.target.value);
                  if (urlErrors.resume) setUrlErrors({ ...urlErrors, resume: undefined });
                }}
                className={`w-full bg-slate-50 border ${
                  urlErrors.resume ? 'border-rose-400 focus:border-rose-500' : 'border-slate-200 focus:border-teal-600'
                } rounded-xl px-3 py-2.5 text-slate-900 focus:outline-none font-mono`}
              />
              {urlErrors.resume ? (
                <p className="text-[11px] text-rose-600 mt-1 flex items-center gap-1">
                  <AlertCircle className="w-3 h-3 shrink-0" />
                  {urlErrors.resume}
                </p>
              ) : (
                <p className="text-[10px] text-slate-400 mt-1">
                  Ensure Google Drive permissions are set to &quot;Anyone with the link can view&quot;.
                </p>
              )}
            </div>

            <div>
              <label htmlFor="portfolio-link-input" className="text-slate-700 font-semibold mb-1 flex items-center justify-between">
                <span className="flex items-center gap-1">
                  <LinkIcon className="w-3.5 h-3.5 text-slate-400" />
                  <span>Portfolio / GitHub / Behance Profile Link</span>
                </span>
                <span className="text-slate-400 text-[10px]">Optional</span>
              </label>
              <input
                id="portfolio-link-input"
                type="url"
                placeholder="https://github.com/..."
                value={portfolioLink}
                onChange={(e) => {
                  setPortfolioLink(e.target.value);
                  if (urlErrors.portfolio) setUrlErrors({ ...urlErrors, portfolio: undefined });
                }}
                className={`w-full bg-slate-50 border ${
                  urlErrors.portfolio ? 'border-rose-400 focus:border-rose-500' : 'border-slate-200 focus:border-teal-600'
                } rounded-xl px-3 py-2.5 text-slate-900 focus:outline-none font-mono`}
              />
              {urlErrors.portfolio && (
                <p className="text-[11px] text-rose-600 mt-1 flex items-center gap-1">
                  <AlertCircle className="w-3 h-3 shrink-0" />
                  {urlErrors.portfolio}
                </p>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={handleCloseModal}
                className="px-4 py-2 rounded-xl text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition cursor-pointer font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submittingApp}
                className="px-5 py-2 bg-teal-700 hover:bg-teal-600 disabled:opacity-50 text-white font-semibold rounded-xl flex items-center gap-1.5 shadow-sm transition cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{submittingApp ? 'Submitting...' : 'Submit Application'}</span>
              </button>
            </div>
          </form>
        ) : null}
      </Modal>
    </div>
  );
};
