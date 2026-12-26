import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Search,
  Users,
  Mail,
  Globe,
  Calendar,
  Briefcase,
  X,
  PlusCircle,
  ShieldCheck,
  Compass,
  FileText,
} from 'lucide-react';
import { supabase, isNetworkFetchError, emitBackendOffline } from '../lib/supabase';
import { FALLBACK_SOCIETIES, FALLBACK_EVENTS, FALLBACK_HIRINGS } from '../lib/fallbackData';
import { Society, Profile, Event, Hiring } from '../types';
import { useToast } from './Toast';
import { filterSocieties } from '../utils/search';
import { formatPKTDate } from '../utils/date';
import { syncAppUrl } from '../utils/urlState';
import { Modal } from './common/Modal';
import { ErrorState } from './common/ErrorState';

interface SocietiesSectionProps {
  currentUser: Profile | null;
  onRequireAuth: () => void;
  onApplyHiring: (hiring: Hiring) => void;
  cachedSocieties?: Society[];
  onCacheSocieties?: (societies: Society[]) => void;
  initialQuery?: string;
  initialCategory?: string;
}

export const SocietiesSection: React.FC<SocietiesSectionProps> = ({
  currentUser,
  onRequireAuth,
  onApplyHiring,
  cachedSocieties = [],
  onCacheSocieties,
  initialQuery = '',
  initialCategory = 'All',
}) => {
  const { showToast } = useToast();
  const searchInputRef = useRef<HTMLInputElement>(null);

  const [societies, setSocieties] = useState<Society[]>(cachedSocieties);
  const [allEvents, setAllEvents] = useState<Event[]>([]);
  const [followedSet, setFollowedSet] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(cachedSocieties.length === 0);
  const [error, setError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState(initialQuery);
  const [selectedCategory, setSelectedCategory] = useState(initialCategory);

  const [activeSociety, setActiveSociety] = useState<Society | null>(null);
  const [societyEvents, setSocietyEvents] = useState<Event[]>([]);
  const [societyHirings, setSocietyHirings] = useState<Hiring[]>([]);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const [proposeModalOpen, setProposeModalOpen] = useState(false);
  const [propName, setPropName] = useState('');
  const [propCategory, setPropCategory] = useState('Technical');
  const [propDesc, setPropDesc] = useState('');
  const [propEmail, setPropEmail] = useState('');
  const [submittingProp, setSubmittingProp] = useState(false);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === '/' && document.activeElement !== searchInputRef.current) {
        if (!['INPUT', 'TEXTAREA'].includes((document.activeElement as HTMLElement)?.tagName)) {
          e.preventDefault();
          searchInputRef.current?.focus();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const fetchSocieties = useCallback(async () => {
    setError(null);
    try {
      const { data, error: socErr } = await supabase
        .from('societies')
        .select('*')
        .eq('status', 'active')
        .order('name', { ascending: true });

      if (socErr) throw socErr;

      const { data: eventsData } = await supabase
        .from('events')
        .select('*, society:societies(*)')
        .order('start_time', { ascending: true });

      if (eventsData) setAllEvents(eventsData);

      const { data: followsData } = await supabase.from('follows').select('society_id, user_id');
      const counts: Record<string, number> = {};
      const userFollows = new Set<string>();

      (followsData || []).forEach((f) => {
        counts[f.society_id] = (counts[f.society_id] || 0) + 1;
        if (currentUser && f.user_id === currentUser.id) {
          userFollows.add(f.society_id);
        }
      });

      const processed = (data || []).map((s) => ({
        ...s,
        follower_count: counts[s.id] || 0,
      }));

      setSocieties(processed);
      setFollowedSet(userFollows);
      emitBackendOffline(false);

      if (onCacheSocieties) onCacheSocieties(processed);
    } catch (err: any) {
      if (isNetworkFetchError(err)) {
        emitBackendOffline(true);
        setSocieties(FALLBACK_SOCIETIES);
        setAllEvents(FALLBACK_EVENTS);
        if (onCacheSocieties) onCacheSocieties(FALLBACK_SOCIETIES);
      } else {
        console.error('Error fetching societies:', err);
        setError(err?.message || 'Could not load official student societies.');
      }
    } finally {
      setLoading(false);
    }
  }, [currentUser, onCacheSocieties]);

  useEffect(() => {
    void fetchSocieties();
  }, [fetchSocieties]);

  const handleSearchChange = (val: string) => {
    setSearchQuery(val);
    syncAppUrl({ tab: 'societies', query: val, category: selectedCategory }, true);
  };

  const handleCategoryChange = (cat: string) => {
    setSelectedCategory(cat);
    syncAppUrl({ tab: 'societies', query: searchQuery, category: cat }, true);
  };

  const handleToggleFollow = async (society: Society, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!currentUser) {
      onRequireAuth();
      return;
    }

    const isFollowing = followedSet.has(society.id);
    const nextSet = new Set(followedSet);

    if (isFollowing) {
      nextSet.delete(society.id);
      showToast(`Unfollowed ${society.name}`, 'info');
    } else {
      nextSet.add(society.id);
      showToast(`Now following ${society.name}!`, 'success');
    }
    setFollowedSet(nextSet);

    setSocieties((prev) =>
      prev.map((s) =>
        s.id === society.id
          ? { ...s, follower_count: Math.max(0, (s.follower_count || 0) + (isFollowing ? -1 : 1)) }
          : s
      )
    );

    try {
      if (isFollowing) {
        const { error: delErr } = await supabase
          .from('follows')
          .delete()
          .eq('society_id', society.id)
          .eq('user_id', currentUser.id);
        if (delErr) throw delErr;
      } else {
        const { error: insErr } = await supabase
          .from('follows')
          .insert({ society_id: society.id, user_id: currentUser.id });
        if (insErr) throw insErr;
      }
    } catch (err: any) {
      if (!isNetworkFetchError(err)) {
        console.error('Follow toggle error:', err);
        showToast(err?.message || 'Could not update follow status.', 'error');
        void fetchSocieties();
      }
    }
  };

  const handleOpenDetail = async (society: Society) => {
    setActiveSociety(society);
    syncAppUrl({ tab: 'societies', societyId: society.slug }, true);

    const preFiltered = allEvents.filter((e) => e.society_id === society.id);
    setSocietyEvents(preFiltered);

    setLoadingDetail(true);
    try {
      const { data: hiringsData, error: hErr } = await supabase
        .from('hirings')
        .select('*')
        .eq('society_id', society.id)
        .eq('status', 'open');

      if (hErr) throw hErr;
      setSocietyHirings(hiringsData || []);
    } catch (err) {
      if (isNetworkFetchError(err)) {
        setSocietyHirings(FALLBACK_HIRINGS.filter((h) => h.society_id === society.id));
      } else {
        console.error('Error fetching society detail:', err);
      }
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleProposeSociety = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      onRequireAuth();
      return;
    }

    setSubmittingProp(true);
    try {
      const slug = propName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      const { error: insErr } = await supabase.from('societies').insert({
        name: propName.trim(),
        slug: slug || `soc-${Date.now()}`,
        category: propCategory,
        description: propDesc.trim(),
        email: propEmail.trim() || null,
        status: 'pending',
        created_by: currentUser.id,
        social_links: {},
      });

      if (insErr) throw insErr;
      showToast('Society charter submitted to Admin Directorate for approval!', 'success');
      setProposeModalOpen(false);
      setPropName('');
      setPropDesc('');
      setPropEmail('');
    } catch (err: any) {
      console.error('Charter proposal error:', err);
      showToast(err.message || 'Failed to submit proposal.', 'error');
    } finally {
      setSubmittingProp(false);
    }
  };

  const categories = ['All', 'Technical', 'Cultural', 'Literary', 'Sports', 'Social', 'Academic', 'Arts'];
  const filtered = filterSocieties(societies, searchQuery, selectedCategory);

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Header */}
      <div className="bg-gradient-to-br from-white via-emerald-50/50 to-teal-50/70 border border-emerald-200/70 rounded-3xl p-6 shadow-sm">
        <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-emerald-100/80 text-teal-700 flex items-center justify-center">
            <Compass className="w-5 h-5" />
          </div>
          <span>Official Societies Directory</span>
        </h2>
        <p className="text-xs sm:text-sm text-slate-600 mt-1.5 max-w-2xl">
          Discover chartered technical chapters, debating unions, environmental clubs, and welfare societies across UET Lahore.
        </p>
      </div>

      {/* Search and Filter Bar */}
      <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
        <div className="relative flex-1 max-w-md">
          <label htmlFor="society-search" className="sr-only">
            Search societies
          </label>
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" aria-hidden="true" />
          <input
            id="society-search"
            ref={searchInputRef}
            type="text"
            placeholder="Search societies, branches, clubs... (Press / to focus)"
            value={searchQuery}
            onChange={(e) => handleSearchChange(e.target.value)}
            className="w-full bg-white border border-slate-200 rounded-2xl pl-10 pr-9 py-2.5 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-teal-600 transition shadow-sm"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => handleSearchChange('')}
              aria-label="Clear search input"
              className="absolute right-3 top-2.5 p-0.5 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 overflow-x-auto pb-1" role="toolbar" aria-label="Society Filters">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => handleCategoryChange(cat)}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition cursor-pointer ${
                selectedCategory === cat
                  ? 'bg-teal-700 text-white shadow-sm shadow-teal-900/20'
                  : 'bg-white hover:bg-slate-50 text-slate-600 border border-slate-200'
              }`}
            >
              {cat}
            </button>
          ))}

          <button
            type="button"
            onClick={() => {
              if (!currentUser) onRequireAuth();
              else setProposeModalOpen(true);
            }}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-xs font-bold text-teal-800 whitespace-nowrap transition ml-auto cursor-pointer"
          >
            <PlusCircle className="w-3.5 h-3.5" />
            <span>Charter Society</span>
          </button>
        </div>
      </div>

      {error && <ErrorState message={error} onRetry={() => void fetchSocieties()} retrying={loading} />}

      {/* Grid of Society Cards */}
      {loading && !error ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div
              key={i}
              className="bg-white border border-slate-200 rounded-3xl p-6 h-60 space-y-4 animate-pulse"
            >
              <div className="flex justify-between items-start">
                <div className="w-12 h-12 rounded-2xl bg-slate-200/80" />
                <div className="w-16 h-5 rounded-full bg-slate-100" />
              </div>
              <div className="h-5 w-40 bg-slate-200/80 rounded" />
              <div className="space-y-2">
                <div className="h-3 w-full bg-slate-100 rounded" />
                <div className="h-3 w-4/5 bg-slate-100 rounded" />
              </div>
            </div>
          ))}
        </div>
      ) : filtered.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filtered.map((soc) => {
            const isFollowing = followedSet.has(soc.id);
            return (
              <div
                key={soc.id}
                onClick={() => void handleOpenDetail(soc)}
                className="tech-card bg-white border border-slate-200/90 hover:border-emerald-300 rounded-3xl p-6 flex flex-col justify-between cursor-pointer group"
              >
                <div>
                  <div className="flex items-start justify-between gap-3 mb-4">
                    <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-emerald-50 to-teal-100/80 border border-emerald-200/80 flex items-center justify-center font-extrabold text-teal-800 text-lg group-hover:scale-105 transition">
                      {soc.name.charAt(0)}
                    </div>
                    <span className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full bg-slate-50 border border-slate-200 text-slate-600">
                      {soc.category}
                    </span>
                  </div>

                  <h3 className="text-base font-extrabold text-slate-900 group-hover:text-teal-800 transition line-clamp-1 tracking-tight">
                    {soc.name}
                  </h3>
                  <p className="text-xs text-slate-500 mt-2 line-clamp-3 leading-relaxed">
                    {soc.description}
                  </p>
                </div>

                <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-xs text-slate-500 font-medium">
                    <Users className="w-3.5 h-3.5 text-teal-600" />
                    <span>{soc.follower_count || 0} Followers</span>
                  </div>

                  <button
                    type="button"
                    onClick={(e) => void handleToggleFollow(soc, e)}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                      isFollowing
                        ? 'bg-emerald-50 text-teal-800 border border-emerald-200'
                        : 'bg-teal-700 hover:bg-teal-600 text-white shadow-sm'
                    }`}
                  >
                    {isFollowing ? 'Following' : '+ Follow'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-3xl p-12 text-center max-w-lg mx-auto shadow-sm">
          <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto mb-3">
            <Compass className="w-6 h-6" />
          </div>
          <h4 className="text-base font-bold text-slate-900 mb-1">No Societies Found</h4>
          <p className="text-slate-500 text-xs mb-5">
            We couldn&apos;t find any student societies matching{' '}
            <span className="text-teal-700 font-semibold">&quot;{searchQuery}&quot;</span> in the {selectedCategory} category.
          </p>
          <button
            type="button"
            onClick={() => {
              handleSearchChange('');
              handleCategoryChange('All');
            }}
            className="px-4 py-2 bg-teal-700 hover:bg-teal-600 text-white text-xs font-semibold rounded-xl transition cursor-pointer"
          >
            Reset All Filters
          </button>
        </div>
      )}

      {/* Society Detail Modal */}
      {activeSociety && (
        <Modal
          isOpen={!!activeSociety}
          onClose={() => {
            setActiveSociety(null);
            syncAppUrl({ tab: 'societies', societyId: null }, true);
          }}
          title={activeSociety.name}
          subtitle={`${activeSociety.category} • Official UET Directorate Chartered`}
          icon={<ShieldCheck className="w-5 h-5 text-teal-700" />}
          maxWidth="2xl"
        >
          <div className="p-6 space-y-6">
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">
                About Society
              </h4>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                {activeSociety.description}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 bg-slate-50 rounded-2xl border border-slate-200/80 text-xs">
              <div className="flex items-center gap-2 text-slate-700 font-medium">
                <Mail className="w-4 h-4 text-teal-700 shrink-0" />
                <span className="truncate">{activeSociety.email || 'info@uet.edu.pk'}</span>
              </div>
              <div className="flex items-center gap-2 text-slate-700 font-medium">
                <Globe className="w-4 h-4 text-teal-700 shrink-0" />
                <span className="truncate">{activeSociety.website || 'uet.edu.pk/societies'}</span>
              </div>
            </div>

            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3 flex items-center gap-1.5">
                <Briefcase className="w-3.5 h-3.5 text-teal-700" /> Open Recruitments ({societyHirings.length})
              </h4>
              {societyHirings.length > 0 ? (
                <div className="space-y-2.5">
                  {societyHirings.map((h) => (
                    <div
                      key={h.id}
                      className="p-3.5 rounded-2xl bg-emerald-50/50 border border-emerald-200/80 flex items-center justify-between gap-3"
                    >
                      <div>
                        <p className="text-xs font-bold text-slate-900">{h.title}</p>
                        <p className="text-[11px] text-slate-500">
                          Deadline: {formatPKTDate(h.deadline)} &bull; {h.total_seats || 10} Seats
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setActiveSociety(null);
                          onApplyHiring({ ...h, society: activeSociety });
                        }}
                        className="px-3 py-1.5 rounded-xl bg-teal-700 hover:bg-teal-600 text-white text-xs font-semibold cursor-pointer shrink-0"
                      >
                        Apply Now
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-400 italic">No active recruitment cycles at this time.</p>
              )}
            </div>

            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3 flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-teal-700" /> Upcoming Events ({loadingDetail && societyEvents.length === 0 ? '...' : societyEvents.length})
              </h4>
              {societyEvents.length > 0 ? (
                <div className="space-y-2">
                  {societyEvents.map((e) => (
                    <div
                      key={e.id}
                      className="p-3 rounded-2xl bg-slate-50 border border-slate-200/80 flex items-center justify-between text-xs"
                    >
                      <div>
                        <p className="font-bold text-slate-900">{e.title}</p>
                        <p className="text-[11px] text-slate-500">{e.venue}</p>
                      </div>
                      <span className="text-[11px] font-semibold text-teal-700">
                        {formatPKTDate(e.start_time, { month: 'short', day: 'numeric' })}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-400 italic">No upcoming events scheduled currently.</p>
              )}
            </div>
          </div>
        </Modal>
      )}

      {/* Propose Society Modal */}
      {proposeModalOpen && (
        <Modal
          isOpen={proposeModalOpen}
          onClose={() => setProposeModalOpen(false)}
          title="Charter a Student Society"
          subtitle="Submit formal charter proposal to UET Directorate of Student Affairs"
          icon={<FileText className="w-5 h-5 text-teal-700" />}
          maxWidth="md"
        >
          <form onSubmit={handleProposeSociety} className="p-6 space-y-4 text-xs">
            <div>
              <label htmlFor="prop-name" className="text-slate-700 font-semibold block mb-1">
                Society Name
              </label>
              <input
                id="prop-name"
                type="text"
                required
                placeholder="e.g. UET Artificial Intelligence Society"
                value={propName}
                onChange={(e) => setPropName(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-slate-900 focus:outline-none focus:border-teal-600"
              />
            </div>

            <div>
              <label htmlFor="prop-category" className="text-slate-700 font-semibold block mb-1">
                Category
              </label>
              <select
                id="prop-category"
                value={propCategory}
                onChange={(e) => setPropCategory(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-slate-900 focus:outline-none focus:border-teal-600"
              >
                <option value="Technical">Technical</option>
                <option value="Cultural">Cultural</option>
                <option value="Literary">Literary</option>
                <option value="Sports">Sports</option>
                <option value="Social">Social</option>
                <option value="Academic">Academic</option>
                <option value="Arts">Arts</option>
              </select>
            </div>

            <div>
              <label htmlFor="prop-email" className="text-slate-700 font-semibold block mb-1">
                Official Society Email
              </label>
              <input
                id="prop-email"
                type="email"
                placeholder="society@uet.edu.pk"
                value={propEmail}
                onChange={(e) => setPropEmail(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-slate-900 focus:outline-none focus:border-teal-600 font-mono"
              />
            </div>

            <div>
              <label htmlFor="prop-desc" className="text-slate-700 font-semibold block mb-1">
                Charter Objective &amp; Mission
              </label>
              <textarea
                id="prop-desc"
                required
                rows={3}
                placeholder="Explain purpose, faculty advisor, target student community..."
                value={propDesc}
                onChange={(e) => setPropDesc(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-slate-900 focus:outline-none focus:border-teal-600 resize-none"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setProposeModalOpen(false)}
                className="px-4 py-2 rounded-xl text-slate-500 hover:text-slate-800 hover:bg-slate-100 cursor-pointer font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submittingProp}
                className="px-5 py-2 bg-teal-700 hover:bg-teal-600 text-white font-semibold rounded-xl transition cursor-pointer disabled:opacity-50"
              >
                {submittingProp ? 'Submitting...' : 'Submit Charter'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
};
