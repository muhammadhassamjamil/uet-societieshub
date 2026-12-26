import React, { useState, useEffect, useCallback } from 'react';
import {
  Calendar as CalendarIcon,
  Clock,
  MapPin,
  Ticket,
  PlusCircle,
  CheckCircle,
  History,
  Users,
  ExternalLink,
} from 'lucide-react';
import { supabase, isNetworkFetchError, emitBackendOffline } from '../lib/supabase';
import { FALLBACK_EVENTS } from '../lib/fallbackData';
import { Event, Profile, ManagedSociety } from '../types';
import { useToast } from './Toast';
import { formatPKTDate, formatPKTTime } from '../utils/date';
import { ErrorState } from './common/ErrorState';
import { Modal } from './common/Modal';
import { EventRegistrationsModal } from './EventRegistrationsModal';

interface CalendarSectionProps {
  currentUser: Profile | null;
  managedSocieties?: ManagedSociety[];
  eventsRefreshKey?: number;
  onRequireAuth: () => void;
  onRegisterEvent: (event: Event) => void;
  cachedEvents?: Event[];
  onCacheEvents?: (events: Event[]) => void;
}

export const CalendarSection: React.FC<CalendarSectionProps> = ({
  currentUser,
  managedSocieties = [],
  eventsRefreshKey = 0,
  onRequireAuth,
  onRegisterEvent,
  cachedEvents = [],
  onCacheEvents,
}) => {
  const { showToast } = useToast();
  const [events, setEvents] = useState<Event[]>(cachedEvents);
  const [loading, setLoading] = useState(cachedEvents.length === 0);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [interestedSet, setInterestedSet] = useState<Set<string>>(new Set());
  const [registeredSet, setRegisteredSet] = useState<Set<string>>(new Set());
  const [regCountsMap, setRegCountsMap] = useState<Record<string, number>>({});
  const [activeRegistrationsEvent, setActiveRegistrationsEvent] = useState<Event | null>(null);

  const [timeFilter, setTimeFilter] = useState<'upcoming' | 'past'>('upcoming');
  const [filterType, setFilterType] = useState('all');

  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [venue, setVenue] = useState('');
  const [description, setDescription] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [regLink, setRegLink] = useState('');
  const [isPublic, setIsPublic] = useState(true);
  const [selectedSocietyId, setSelectedSocietyId] = useState('');
  const [submittingEvent, setSubmittingEvent] = useState(false);

  const canScheduleEvents = managedSocieties.length > 0;
  const canManageEvent = (evt: Event) =>
    Boolean(currentUser?.is_system_admin) ||
    managedSocieties.some((s) => s.id === evt.society_id);

  useEffect(() => {
    if (managedSocieties.length > 0 && !managedSocieties.some((s) => s.id === selectedSocietyId)) {
      setSelectedSocietyId(managedSocieties[0].id);
    }
  }, [managedSocieties, selectedSocietyId]);

  const fetchEvents = useCallback(async () => {
    setFetchError(null);
    try {
      const { data, error } = await supabase
        .from('events')
        .select(`*, society:societies(*)`)
        .order('start_time', { ascending: true });

      if (error) throw error;
      const processed = data || [];
      setEvents(processed);
      emitBackendOffline(false);

      if (onCacheEvents) onCacheEvents(processed);

      if (currentUser) {
        const { data: intData } = await supabase
          .from('event_interests')
          .select('event_id')
          .eq('user_id', currentUser.id);
        setInterestedSet(new Set<string>((intData || []).map((i) => i.event_id)));

        const { data: regData, error: regErr } = await supabase
          .from('event_registrations')
          .select('event_id')
          .eq('user_id', currentUser.id)
          .eq('status', 'registered');
        if (!regErr) {
          setRegisteredSet(new Set<string>((regData || []).map((r: any) => r.event_id)));
        }
      } else {
        setInterestedSet(new Set());
        setRegisteredSet(new Set());
      }

      if (processed.length > 0) {
        const { data: countRows, error: countErr } = await supabase.rpc(
          'get_event_registration_counts',
          { p_event_ids: processed.map((e: any) => e.id) }
        );
        if (!countErr && Array.isArray(countRows)) {
          const map: Record<string, number> = {};
          countRows.forEach((row: any) => {
            map[row.event_id] = Number(row.registration_count) || 0;
          });
          setRegCountsMap(map);
        }
      }
    } catch (err: any) {
      if (isNetworkFetchError(err)) {
        emitBackendOffline(true);
        setEvents(FALLBACK_EVENTS);
        if (onCacheEvents) onCacheEvents(FALLBACK_EVENTS);
      } else {
        console.error('Error fetching calendar events:', err);
        setFetchError(err.message || 'Failed to load campus calendar.');
      }
    } finally {
      setLoading(false);
    }
  }, [currentUser, onCacheEvents]);

  useEffect(() => {
    void fetchEvents();
  }, [fetchEvents, eventsRefreshKey]);

  const handleToggleRSVP = async (event: Event) => {
    if (!currentUser) {
      onRequireAuth();
      return;
    }

    const isInterested = interestedSet.has(event.id);
    const nextSet = new Set(interestedSet);
    if (isInterested) {
      nextSet.delete(event.id);
      showToast(`Removed RSVP for ${event.title}`, 'info');
    } else {
      nextSet.add(event.id);
      showToast(`You're going to ${event.title}!`, 'success');
    }
    setInterestedSet(nextSet);

    try {
      if (isInterested) {
        const { error } = await supabase
          .from('event_interests')
          .delete()
          .eq('event_id', event.id)
          .eq('user_id', currentUser.id);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from('event_interests')
          .upsert(
            { event_id: event.id, user_id: currentUser.id, status: 'going' },
            { onConflict: 'event_id,user_id' }
          );
        if (error) throw error;
      }
    } catch (err: any) {
      if (!isNetworkFetchError(err)) {
        console.error('RSVP error:', err);
        showToast(err?.message || 'Could not update RSVP status.', 'error');
        void fetchEvents();
      }
    }
  };

  const getGoogleCalendarUrl = (event: Event) => {
    const start = new Date(event.start_time);
    const end = event.end_time
      ? new Date(event.end_time)
      : new Date(start.getTime() + 3 * 3600 * 1000);

    const startTime = start.toISOString().replace(/-|:|\.\d\d\d/g, '');
    const endTime = end.toISOString().replace(/-|:|\.\d\d\d/g, '');
    const text = encodeURIComponent(event.title);
    const details = encodeURIComponent(
      `${event.description}\n\nOrganized by: ${event.society?.name || 'UET Campus'}`
    );
    const location = encodeURIComponent(event.venue);
    return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${text}&dates=${startTime}/${endTime}&details=${details}&location=${location}`;
  };

  const handleCreateEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    if (!managedSocieties.some((s) => s.id === selectedSocietyId)) {
      showToast('Only society presidents, admins, or system admins can schedule events.', 'error');
      return;
    }

    const startObj = new Date(startDate);
    const endObj = endDate ? new Date(endDate) : new Date(startObj.getTime() + 4 * 3600 * 1000);
    if (endObj.getTime() < startObj.getTime()) {
      showToast('End time cannot be earlier than start time.', 'error');
      return;
    }

    setSubmittingEvent(true);
    try {
      const startIso = startObj.toISOString();
      const endIso = endObj.toISOString();

      const { data, error } = await supabase
        .from('events')
        .insert({
          society_id: selectedSocietyId,
          title: title.trim(),
          description: description.trim(),
          venue: venue.trim(),
          start_time: startIso,
          end_time: endIso,
          registration_link: regLink.trim() || null,
          is_public: isPublic,
        })
        .select(`*, society:societies(*)`)
        .single();

      if (error) throw error;
      setEvents((prev) => [...prev, data]);
      setCreateModalOpen(false);
      setTitle('');
      setVenue('');
      setDescription('');
      setStartDate('');
      setEndDate('');
      setRegLink('');
      setIsPublic(true);
      showToast('Event successfully added to campus calendar!', 'success');
    } catch (err: any) {
      console.error('Create event error:', err);
      showToast(err.message || 'Failed to create event. Society authorization needed.', 'error');
    } finally {
      setSubmittingEvent(false);
    }
  };

  const [nowTime] = useState(() => Date.now());
  const upcomingEvents = events.filter((e) => {
    const end = e.end_time ? new Date(e.end_time).getTime() : new Date(e.start_time).getTime() + 3 * 3600 * 1000;
    return end >= nowTime;
  });

  const pastEvents = events.filter((e) => {
    const end = e.end_time ? new Date(e.end_time).getTime() : new Date(e.start_time).getTime() + 3 * 3600 * 1000;
    return end < nowTime;
  });

  const baseEventsList = timeFilter === 'upcoming' ? upcomingEvents : pastEvents;

  const filteredEvents = baseEventsList.filter((e) => {
    if (filterType === 'all') return true;
    if (filterType === 'technical') return e.society?.category === 'Technical';
    if (filterType === 'literary') return e.society?.category === 'Literary';
    if (filterType === 'social') return e.society?.category === 'Social';
    return true;
  });

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Header */}
      <div className="bg-gradient-to-br from-white via-emerald-50/50 to-teal-50/70 border border-emerald-200/70 rounded-3xl p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-sm">
        <div>
          <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 flex items-center gap-2.5 tracking-tight">
            <div className="w-9 h-9 rounded-xl bg-emerald-100/80 text-teal-700 flex items-center justify-center">
              <CalendarIcon className="w-5 h-5" />
            </div>
            <span>Campus Schedule &amp; Flagship Hackathons</span>
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 mt-1.5">
            Verified schedules for competitions, guest lectures, annual dinners, and workshops (Asia/Karachi)
          </p>
        </div>

        {canScheduleEvents && (
          <button
            type="button"
            onClick={() => setCreateModalOpen(true)}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-600 text-xs font-semibold text-white transition cursor-pointer shadow-sm shrink-0"
          >
            <PlusCircle className="w-4 h-4" />
            <span>Schedule Event</span>
          </button>
        )}
      </div>

      {/* Time & Category Filters */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200/80 pb-4">
        <div className="inline-flex p-1 rounded-2xl bg-slate-200/60 border border-slate-200/80">
          <button
            type="button"
            onClick={() => setTimeFilter('upcoming')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 cursor-pointer ${
              timeFilter === 'upcoming'
                ? 'bg-white text-teal-800 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <CalendarIcon className="w-3.5 h-3.5" />
            <span>Upcoming ({upcomingEvents.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setTimeFilter('past')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 cursor-pointer ${
              timeFilter === 'past'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            <span>Past Archive ({pastEvents.length})</span>
          </button>
        </div>

        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {[
            { id: 'all', label: 'All Categories' },
            { id: 'technical', label: 'Tech & Hackathons' },
            { id: 'literary', label: 'Debates & Arts' },
            { id: 'social', label: 'Social & Environment' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilterType(tab.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition cursor-pointer ${
                filterType === tab.id
                  ? 'bg-emerald-50 text-teal-800 border border-emerald-200'
                  : 'bg-white hover:bg-slate-50 text-slate-600 border border-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {fetchError && events.length === 0 && (
        <ErrorState
          title="Failed to Load Calendar Events"
          message={fetchError}
          onRetry={() => void fetchEvents()}
        />
      )}

      {loading ? (
        <div className="space-y-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="bg-white border border-slate-200 rounded-3xl p-6 flex gap-4 animate-pulse">
              <div className="w-16 h-16 rounded-2xl bg-slate-200/80 shrink-0" />
              <div className="flex-1 space-y-2.5">
                <div className="h-4 w-40 bg-slate-200/80 rounded" />
                <div className="h-5 w-60 bg-slate-200/80 rounded" />
                <div className="h-3 w-full bg-slate-100 rounded" />
              </div>
            </div>
          ))}
        </div>
      ) : filteredEvents.length > 0 ? (
        <div className="space-y-4">
          {filteredEvents.map((evt) => {
            const isRSVPed = interestedSet.has(evt.id);
            const isRegistered = registeredSet.has(evt.id);
            const regCount = regCountsMap[evt.id] || 0;
            const isManager = canManageEvent(evt);
            const dateStr = formatPKTDate(evt.start_time);
            const timeStr = formatPKTTime(evt.start_time);
            const rawDate = new Date(evt.start_time);

            return (
              <div
                key={evt.id}
                className="tech-card bg-white border border-slate-200/90 hover:border-emerald-300 rounded-3xl p-5 sm:p-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-5 transition-all"
              >
                <div className="flex items-start gap-4">
                  <div className="w-16 h-16 rounded-2xl bg-emerald-50 border border-emerald-200/80 flex flex-col items-center justify-center shrink-0">
                    <span className="text-[10px] font-bold text-teal-700 uppercase tracking-wider">
                      {rawDate.toLocaleDateString('en-US', { month: 'short', timeZone: 'Asia/Karachi' })}
                    </span>
                    <span className="text-xl font-extrabold text-slate-900 leading-tight">
                      {rawDate.toLocaleDateString('en-US', { day: 'numeric', timeZone: 'Asia/Karachi' })}
                    </span>
                  </div>

                  <div>
                    <div className="flex items-center gap-2 mb-1 flex-wrap">
                      <span className="text-[11px] font-bold text-teal-700 uppercase tracking-wide">
                        {evt.society?.name || 'Campus Wide'}
                      </span>
                      <span className="text-slate-300">&bull;</span>
                      <span className="text-[11px] text-slate-500 flex items-center gap-1 font-medium">
                        <Clock className="w-3 h-3 text-slate-400" />
                        {timeStr} PKT
                      </span>
                      <span className="text-slate-300">&bull;</span>
                      <span className="text-[11px] text-slate-400 font-medium">{dateStr}</span>
                    </div>

                    <h3 className="text-base font-extrabold text-slate-900 mb-1 tracking-tight">{evt.title}</h3>
                    <p className="text-xs text-slate-600 max-w-xl line-clamp-2 leading-relaxed mb-2">
                      {evt.description}
                    </p>

                    <div className="flex items-center gap-1.5 text-xs text-slate-500 font-medium">
                      <MapPin className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                      <span>{evt.venue}</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0 w-full md:w-auto justify-end flex-wrap pt-3 md:pt-0 border-t md:border-t-0 border-slate-100">
                  {isManager && (
                    <button
                      type="button"
                      onClick={() => setActiveRegistrationsEvent(evt)}
                      className="px-3.5 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-xs font-semibold text-indigo-800 flex items-center gap-1.5 transition cursor-pointer"
                      title="View student registrations"
                    >
                      <Users className="w-3.5 h-3.5" />
                      <span>Registrations ({regCount})</span>
                    </button>
                  )}

                  <a
                    href={getGoogleCalendarUrl(evt)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="p-2.5 rounded-xl bg-slate-50 hover:bg-emerald-50 border border-slate-200 text-teal-700 transition cursor-pointer"
                    title="Add to Google Calendar"
                    aria-label="Add to Google Calendar"
                  >
                    <CalendarIcon className="w-4 h-4" />
                  </a>

                  {evt.registration_link && (
                    <a
                      href={evt.registration_link}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-2.5 rounded-xl bg-slate-50 hover:bg-emerald-50 border border-slate-200 text-slate-600 hover:text-teal-700 transition cursor-pointer"
                      title="Open external registration link"
                      aria-label="Open external registration link"
                    >
                      <ExternalLink className="w-4 h-4" />
                    </a>
                  )}

                  <button
                    type="button"
                    onClick={() => onRegisterEvent(evt)}
                    className={`px-3.5 py-2 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer ${
                      isRegistered
                        ? 'bg-emerald-50 border-emerald-300 text-teal-800'
                        : 'bg-white hover:bg-slate-50 border-slate-200 text-slate-700'
                    }`}
                  >
                    <Ticket className="w-3.5 h-3.5 text-teal-700" />
                    <span>{isRegistered ? 'Registered' : 'Register'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleToggleRSVP(evt)}
                    className={`px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer ${
                      isRSVPed
                        ? 'bg-emerald-50 text-teal-800 border border-emerald-200'
                        : 'bg-teal-700 hover:bg-teal-600 text-white shadow-sm'
                    }`}
                  >
                    <CheckCircle className="w-3.5 h-3.5" />
                    <span>{isRSVPed ? 'Going' : 'RSVP'}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      ) : !fetchError ? (
        <div className="bg-white border border-slate-200 rounded-3xl p-12 text-center shadow-sm">
          <p className="text-slate-500 text-sm">
            {timeFilter === 'upcoming'
              ? 'No upcoming events scheduled in this category.'
              : 'No past archived events in this category.'}
          </p>
        </div>
      ) : null}

      {/* Schedule Event Modal */}
      <Modal
        isOpen={createModalOpen}
        onClose={() => setCreateModalOpen(false)}
        title="Schedule Campus Event"
        description="Publish an official competition or session to the student calendar"
        maxWidth="max-w-md"
      >
        <form onSubmit={handleCreateEvent} className="p-6 space-y-4 text-xs">
          <div>
            <label htmlFor="create-event-society" className="text-slate-700 font-semibold block mb-1">
              Hosting Society
            </label>
            <select
              id="create-event-society"
              value={selectedSocietyId}
              onChange={(e) => setSelectedSocietyId(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-slate-900 focus:outline-none focus:border-teal-600 cursor-pointer"
            >
              {managedSocieties.map((soc) => (
                <option key={soc.id} value={soc.id}>
                  {soc.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="create-event-title" className="text-slate-700 font-semibold block mb-1">
              Event Title
            </label>
            <input
              id="create-event-title"
              type="text"
              required
              placeholder="e.g. AI Prompt Engineering Workshop"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-slate-900 focus:outline-none focus:border-teal-600"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="create-event-datetime" className="text-slate-700 font-semibold block mb-1">
                Start Date &amp; Time
              </label>
              <input
                id="create-event-datetime"
                type="datetime-local"
                required
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-slate-900 focus:outline-none focus:border-teal-600"
              />
            </div>
            <div>
              <label htmlFor="create-event-end-datetime" className="text-slate-700 font-semibold block mb-1">
                End Date &amp; Time (Optional)
              </label>
              <input
                id="create-event-end-datetime"
                type="datetime-local"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-slate-900 focus:outline-none focus:border-teal-600"
              />
            </div>
          </div>

          <div>
            <label htmlFor="create-event-venue" className="text-slate-700 font-semibold block mb-1">
              Venue / Hall
            </label>
            <input
              id="create-event-venue"
              type="text"
              required
              placeholder="e.g. Chemical Seminar Hall or CS Lab 4"
              value={venue}
              onChange={(e) => setVenue(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-slate-900 focus:outline-none focus:border-teal-600"
            />
          </div>

          <div>
            <label htmlFor="create-event-desc" className="text-slate-700 font-semibold block mb-1">
              Description
            </label>
            <textarea
              id="create-event-desc"
              required
              rows={3}
              placeholder="Brief details about session, speakers, or competition..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-slate-900 focus:outline-none focus:border-teal-600 resize-none"
            />
          </div>

          <div>
            <label htmlFor="create-event-reglink" className="text-slate-700 font-semibold block mb-1">
              External Registration Link (Optional)
            </label>
            <input
              id="create-event-reglink"
              type="url"
              placeholder="https://forms.gle/..."
              value={regLink}
              onChange={(e) => setRegLink(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-slate-900 focus:outline-none focus:border-teal-600 font-mono"
            />
          </div>

          <div>
            <label htmlFor="create-event-visibility" className="text-slate-700 font-semibold block mb-1">
              Event Visibility
            </label>
            <select
              id="create-event-visibility"
              value={isPublic ? 'public' : 'members'}
              onChange={(e) => setIsPublic(e.target.value === 'public')}
              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-slate-900 focus:outline-none focus:border-teal-600 cursor-pointer"
            >
              <option value="public">Public (Open to all students &amp; guests)</option>
              <option value="members">Members Only (Society members &amp; execs)</option>
            </select>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setCreateModalOpen(false)}
              className="px-4 py-2 rounded-xl text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition cursor-pointer font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submittingEvent}
              className="px-5 py-2 bg-teal-700 hover:bg-teal-600 text-white font-semibold rounded-xl shadow-sm transition cursor-pointer"
            >
              {submittingEvent ? 'Publishing...' : 'Schedule Event'}
            </button>
          </div>
        </form>
      </Modal>

      <EventRegistrationsModal
        isOpen={!!activeRegistrationsEvent}
        onClose={() => setActiveRegistrationsEvent(null)}
        event={activeRegistrationsEvent}
      />
    </div>
  );
};
