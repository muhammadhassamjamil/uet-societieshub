import React, { useState, useEffect, Suspense, lazy } from 'react';
import { supabase, BACKEND_STATUS_EVENT } from './lib/supabase';
import { Profile, ManagedSociety, Hiring, Event, Post, Society, Group } from './types';
import { Navbar, NavTab } from './components/Navbar';
import { AuthModal } from './components/AuthModal';
import { ProfileModal } from './components/ProfileModal';
import { DownloadApkModal } from './components/DownloadApkModal';
import { EventRegistrationModal } from './components/EventRegistrationModal';
import { ToastProvider, useToast } from './components/Toast';
import { getAppUrlState, syncAppUrl } from './utils/urlState';
import {
  Download,
  GraduationCap,
  Globe,
  Loader2,
  CloudOff,
  RefreshCw,
} from 'lucide-react';

// Code-splitting sections for fast initial paint
const FeedSection = lazy(() =>
  import('./components/FeedSection').then((m) => ({ default: m.FeedSection }))
);
const SocietiesSection = lazy(() =>
  import('./components/SocietiesSection').then((m) => ({ default: m.SocietiesSection }))
);
const HiringSection = lazy(() =>
  import('./components/HiringSection').then((m) => ({ default: m.HiringSection }))
);
const CalendarSection = lazy(() =>
  import('./components/CalendarSection').then((m) => ({ default: m.CalendarSection }))
);
const GroupsSection = lazy(() =>
  import('./components/GroupsSection').then((m) => ({ default: m.GroupsSection }))
);
const AdminSection = lazy(() =>
  import('./components/AdminSection').then((m) => ({ default: m.AdminSection }))
);

function SectionFallback() {
  return (
    <div className="py-24 flex flex-col items-center justify-center gap-3 text-slate-500 animate-fadeIn">
      <Loader2 className="w-7 h-7 text-teal-600 animate-spin" />
      <span className="text-xs font-medium">Loading campus module...</span>
    </div>
  );
}

function AppContent() {
  const { showToast } = useToast();
  const [currentUser, setCurrentUser] = useState<Profile | null>(null);
  const [activeTab, setActiveTab] = useState<NavTab>(() => getAppUrlState().tab);
  const [backendOffline, setBackendOffline] = useState(false);

  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signin');
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [downloadApkOpen, setDownloadApkOpen] = useState(false);
  const [selectedHiringForApply, setSelectedHiringForApply] = useState<Hiring | null>(null);
  const [selectedEventForRegister, setSelectedEventForRegister] = useState<Event | null>(null);
  const [managedSocieties, setManagedSocieties] = useState<ManagedSociety[]>([]);
  const [eventsRefreshKey, setEventsRefreshKey] = useState(0);

  // In-memory cache for seamless, instant tab switching
  const [cachedPosts, setCachedPosts] = useState<Post[]>([]);
  const [cachedEvents, setCachedEvents] = useState<Event[]>([]);
  const [cachedSocieties, setCachedSocieties] = useState<Society[]>([]);
  const [cachedHirings, setCachedHirings] = useState<Hiring[]>([]);
  const [cachedGroups, setCachedGroups] = useState<Group[]>([]);

  useEffect(() => {
    const onStatus = (e: globalThis.Event) => {
      const detail = (e as CustomEvent<{ offline: boolean }>).detail;
      setBackendOffline(Boolean(detail?.offline));
    };
    window.addEventListener(BACKEND_STATUS_EVENT, onStatus);
    return () => window.removeEventListener(BACKEND_STATUS_EVENT, onStatus);
  }, []);

  // Initialize Auth & Profile
  useEffect(() => {
    const initAuth = async () => {
      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();

        if (session?.user) {
          const { data: profile } = await supabase
            .from('profiles')
            .select('*')
            .eq('id', session.user.id)
            .single();

          if (profile) {
            setCurrentUser(profile);
          } else {
            setCurrentUser({
              id: session.user.id,
              email: session.user.email || '',
              full_name: session.user.user_metadata?.full_name || 'Student',
              roll_number: session.user.user_metadata?.roll_number || 'N/A',
              department: session.user.user_metadata?.department || 'Engineering',
              semester: session.user.user_metadata?.semester || 1,
              is_system_admin: false,
            });
          }
        }
      } catch (err) {
        console.warn('Session restoration skipped (backend unreachable):', err);
      }
    };

    initAuth();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (_event, session) => {
      if (session?.user) {
        try {
          const { data: profile } = await supabase
            .from('profiles')
            .select('*')
            .eq('id', session.user.id)
            .single();
          if (profile) setCurrentUser(profile);
        } catch (err) {
          console.warn('Profile fetch skipped:', err);
        }
      } else {
        setCurrentUser(null);
      }
    });

    return () => {
      subscription.unsubscribe();
    };
  }, []);

  const handleTabChange = (tab: NavTab) => {
    setActiveTab(tab);
    syncAppUrl({ tab });
  };

  useEffect(() => {
    const handlePopState = () => {
      const state = getAppUrlState();
      setActiveTab(state.tab);
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  useEffect(() => {
    if (currentUser) {
      setAuthModalOpen(false);
    }
  }, [currentUser]);

  const handleOpenAuth = (mode: 'signin' | 'signup' = 'signin') => {
    setAuthMode(mode);
    setAuthModalOpen(true);
  };

  const handleLogout = async () => {
    try {
      await supabase.auth.signOut();
    } catch (_) {
      // Ignore network signout failure
    }
    setCurrentUser(null);
    setManagedSocieties([]);
    showToast('Signed out of student session.', 'info');
  };

  // Load societies managed by the signed-in user (strict RBAC for UI gating)
  useEffect(() => {
    if (!currentUser) {
      setManagedSocieties([]);
      return;
    }

    let cancelled = false;
    const loadManaged = async () => {
      try {
        if (currentUser.is_system_admin) {
          const { data } = await supabase
            .from('societies')
            .select('id, name')
            .eq('status', 'active')
            .order('name', { ascending: true });
          if (!cancelled) {
            setManagedSocieties(
              (data || []).map((s: any) => ({
                id: s.id,
                name: s.name,
                role: 'system_admin',
              }))
            );
          }
          return;
        }

        const { data, error } = await supabase
          .from('society_admins')
          .select('society_id, role, societies(id, name)')
          .eq('user_id', currentUser.id);

        if (error) throw error;
        if (!cancelled) {
          setManagedSocieties(
            (data || []).map((row: any) => {
              const soc = row.societies || {};
              return {
                id: soc.id || row.society_id,
                name: soc.name || 'Society',
                role: row.role || 'admin',
              };
            })
          );
        }
      } catch (err) {
        console.warn('Could not load managed societies:', err);
        if (!cancelled) setManagedSocieties([]);
      }
    };

    void loadManaged();
    return () => {
      cancelled = true;
    };
  }, [currentUser]);

  const handleOpenEventRegister = (evt: Event) => {
    if (!currentUser) {
      handleOpenAuth('signin');
      return;
    }
    setSelectedEventForRegister(evt);
  };

  const handleApplyHiring = (hiring: Hiring) => {
    setSelectedHiringForApply(hiring);
    handleTabChange('hirings');
  };

  return (
    <div className="min-h-screen bg-[#f5f8f7] text-slate-900 flex flex-col">
      {/* Main Navigation */}
      <Navbar
        activeTab={activeTab}
        onTabChange={handleTabChange}
        currentUser={currentUser}
        onOpenAuth={handleOpenAuth}
        onOpenProfile={() => setProfileModalOpen(true)}
        onLogout={handleLogout}
        onOpenDownloadApk={() => setDownloadApkOpen(true)}
      />

      {/* Non-intrusive Preview / Offline Banner */}
      {backendOffline && (
        <div className="bg-amber-50 border-b border-amber-200/90 text-amber-900">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2">
              <CloudOff className="w-4 h-4 text-amber-600 shrink-0" />
              <span>
                <strong>Preview Mode:</strong> Unable to reach the cloud database right now, so sample UET campus data is displayed. Check your connection or Supabase project status.
              </span>
            </div>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white hover:bg-amber-100/70 border border-amber-300/80 text-amber-800 font-semibold transition cursor-pointer"
            >
              <RefreshCw className="w-3 h-3" />
              <span>Retry</span>
            </button>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-7 sm:py-8">
        <Suspense fallback={<SectionFallback />}>
          {activeTab === 'feed' && (
            <FeedSection
              currentUser={currentUser}
              managedSocieties={managedSocieties}
              eventsRefreshKey={eventsRefreshKey}
              onRequireAuth={() => handleOpenAuth('signin')}
              onNavigateToCalendar={() => handleTabChange('calendar')}
              onNavigateToSocieties={() => handleTabChange('societies')}
              onRegisterEvent={handleOpenEventRegister}
              cachedPosts={cachedPosts}
              cachedEvents={cachedEvents}
              onCacheData={(posts, events) => {
                setCachedPosts(posts);
                setCachedEvents(events);
              }}
            />
          )}

          {activeTab === 'societies' && (
            <SocietiesSection
              currentUser={currentUser}
              onRequireAuth={() => handleOpenAuth('signin')}
              onApplyHiring={handleApplyHiring}
              cachedSocieties={cachedSocieties}
              onCacheSocieties={(socs) => setCachedSocieties(socs)}
            />
          )}

          {activeTab === 'hirings' && (
            <HiringSection
              currentUser={currentUser}
              onRequireAuth={() => handleOpenAuth('signin')}
              selectedHiringForApply={selectedHiringForApply}
              onClearSelectedHiring={() => setSelectedHiringForApply(null)}
              cachedHirings={cachedHirings}
              onCacheHirings={(hires) => setCachedHirings(hires)}
            />
          )}

          {activeTab === 'calendar' && (
            <CalendarSection
              currentUser={currentUser}
              managedSocieties={managedSocieties}
              eventsRefreshKey={eventsRefreshKey}
              onRequireAuth={() => handleOpenAuth('signin')}
              onRegisterEvent={handleOpenEventRegister}
              cachedEvents={cachedEvents}
              onCacheEvents={(events) => setCachedEvents(events)}
            />
          )}

          {activeTab === 'groups' && (
            <GroupsSection
              currentUser={currentUser}
              onRequireAuth={() => handleOpenAuth('signin')}
              cachedGroups={cachedGroups}
              onCacheGroups={(grps) => setCachedGroups(grps)}
            />
          )}

          {activeTab === 'admin' && <AdminSection currentUser={currentUser} />}
        </Suspense>
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-200/80 bg-white py-7 mt-12 text-xs text-slate-500">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-emerald-50 border border-emerald-200/70 flex items-center justify-center">
              <GraduationCap className="w-4 h-4 text-teal-700" />
            </div>
            <span className="font-bold text-slate-800">UET Societies Hub</span>
            <span className="text-slate-400">&bull; University of Engineering and Technology, Lahore</span>
          </div>

          <div className="flex items-center gap-5">
            <button
              type="button"
              onClick={() => setDownloadApkOpen(true)}
              className="hover:text-teal-700 font-medium flex items-center gap-1.5 transition cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download Android APK (v1.0.0)</span>
            </button>
            <a
              href="https://github.com/muhammadhassamjamil/uet-societieshub"
              target="_blank"
              rel="noreferrer"
              className="hover:text-teal-700 font-medium flex items-center gap-1.5 transition cursor-pointer"
            >
              <Globe className="w-3.5 h-3.5" />
              <span>GitHub Repository</span>
            </a>
          </div>
        </div>
      </footer>

      {/* Modals */}
      <AuthModal
        isOpen={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        initialMode={authMode}
        onAuthSuccess={(profile) => setCurrentUser(profile)}
      />

      <ProfileModal
        isOpen={profileModalOpen}
        onClose={() => setProfileModalOpen(false)}
        currentUser={currentUser}
        onProfileUpdated={(updated) => setCurrentUser(updated)}
      />

      <DownloadApkModal
        isOpen={downloadApkOpen}
        onClose={() => setDownloadApkOpen(false)}
        onDownloadStarted={() => {
          showToast('Starting Android APK download (36.7 MB)...', 'info');
          setDownloadApkOpen(false);
        }}
      />

      <EventRegistrationModal
        isOpen={!!selectedEventForRegister}
        onClose={() => setSelectedEventForRegister(null)}
        event={selectedEventForRegister}
        currentUser={currentUser}
        onRequireAuth={() => {
          setSelectedEventForRegister(null);
          handleOpenAuth('signin');
        }}
        onRegisteredSuccess={() => setEventsRefreshKey((k) => k + 1)}
      />
    </div>
  );
}

export function App() {
  return (
    <ToastProvider>
      <AppContent />
    </ToastProvider>
  );
}

export default App;
