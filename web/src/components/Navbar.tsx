import React, { useState, useEffect } from 'react';
import {
  GraduationCap,
  Download,
  User,
  LogOut,
  Shield,
  Menu,
  X,
  Calendar,
  Briefcase,
  Users,
  Compass,
  Home,
} from 'lucide-react';
import { Profile } from '../types';

export type NavTab = 'feed' | 'societies' | 'hirings' | 'calendar' | 'groups' | 'admin';

interface NavbarProps {
  activeTab: NavTab;
  onTabChange: (tab: NavTab) => void;
  currentUser: Profile | null;
  onOpenAuth: (mode?: 'signin' | 'signup') => void;
  onOpenProfile: () => void;
  onLogout: () => void;
  onOpenDownloadApk: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  activeTab,
  onTabChange,
  currentUser,
  onOpenAuth,
  onOpenProfile,
  onLogout,
  onOpenDownloadApk,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [userDropdownOpen, setUserDropdownOpen] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 20);
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const navItems: { id: NavTab; label: string; icon: React.ReactNode; adminOnly?: boolean }[] = [
    { id: 'feed', label: 'Announcements', icon: <Home className="w-4 h-4" /> },
    { id: 'societies', label: 'Societies', icon: <Compass className="w-4 h-4" /> },
    { id: 'hirings', label: 'Hirings', icon: <Briefcase className="w-4 h-4" /> },
    { id: 'calendar', label: 'Events', icon: <Calendar className="w-4 h-4" /> },
    { id: 'groups', label: 'Groups', icon: <Users className="w-4 h-4" /> },
    {
      id: 'admin',
      label: 'Admin',
      icon: <Shield className="w-4 h-4" />,
      adminOnly: true,
    },
  ];

  return (
    <header
      className={`sticky top-0 z-40 bg-white/85 backdrop-blur-md border-b border-slate-200/80 transition-all duration-200 ${
        isScrolled ? 'py-1 shadow-sm shadow-slate-900/5' : 'py-1.5'
      }`}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div
          className={`flex items-center justify-between transition-all duration-200 ${
            isScrolled ? 'h-13' : 'h-15 sm:h-16'
          }`}
        >
          {/* Brand Logo */}
          <button
            type="button"
            onClick={() => onTabChange('feed')}
            className="flex items-center gap-2.5 text-left group cursor-pointer"
            aria-label="UET Societies Hub Home"
          >
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-gradient-to-br from-teal-700 to-emerald-500 p-0.5 shadow-md shadow-teal-900/15 flex items-center justify-center">
              <div className="w-full h-full bg-white rounded-[10px] flex items-center justify-center">
                <GraduationCap className="w-5 h-5 text-teal-700 group-hover:scale-110 transition duration-200" />
              </div>
            </div>
            <div>
              <span className="flex items-center gap-1.5 text-sm sm:text-base leading-none">
                <span className="font-extrabold text-slate-900 tracking-tight">UET</span>
                <span className="font-semibold text-teal-700">Societies Hub</span>
              </span>
              <p className="text-[10px] text-slate-500 font-semibold tracking-wider uppercase mt-0.5">
                Univ. of Engineering &amp; Tech, Lahore
              </p>
            </div>
          </button>

          {/* Desktop Nav Tabs */}
          <nav
            aria-label="Main Navigation"
            className="hidden md:flex items-center gap-1 bg-slate-100/90 p-1 rounded-2xl border border-slate-200/80"
          >
            {navItems.map((item) => {
              if (item.adminOnly && (!currentUser || !currentUser.is_system_admin)) {
                return null;
              }
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onTabChange(item.id)}
                  className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs lg:text-sm font-semibold transition duration-150 cursor-pointer ${
                    isActive
                      ? 'bg-white text-teal-700 shadow-sm shadow-slate-900/5 border border-slate-200/80'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                  }`}
                >
                  {item.icon}
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Right actions */}
          <div className="flex items-center gap-2 sm:gap-2.5">
            <button
              type="button"
              onClick={onOpenDownloadApk}
              aria-label="Download official Android APK v1.0.0"
              className="hidden lg:flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100/80 border border-emerald-200/80 text-xs font-semibold text-teal-800 transition cursor-pointer"
              title="Download Android APK (v1.0.0)"
            >
              <Download className="w-3.5 h-3.5 text-teal-700" />
              <span>Android App</span>
            </button>

            {currentUser ? (
              <div className="relative">
                {userDropdownOpen && (
                  <div
                    className="fixed inset-0 z-40"
                    onClick={() => setUserDropdownOpen(false)}
                  />
                )}

                <button
                  type="button"
                  onClick={() => setUserDropdownOpen(!userDropdownOpen)}
                  aria-label={`Signed in as ${currentUser.full_name}. Open student account menu.`}
                  className="flex items-center gap-2 p-1.5 rounded-2xl bg-slate-50 hover:bg-slate-100 border border-slate-200 transition relative z-40 cursor-pointer"
                >
                  <div className="w-7 h-7 rounded-xl bg-teal-700 text-white flex items-center justify-center font-bold text-xs uppercase">
                    {currentUser.full_name?.charAt(0) || 'U'}
                  </div>
                  <div className="hidden sm:block text-left pr-1.5">
                    <p className="text-xs font-bold text-slate-900 leading-tight">
                      {currentUser.full_name}
                    </p>
                    <p className="text-[10px] text-teal-700 font-mono font-semibold leading-tight">
                      {currentUser.roll_number}
                    </p>
                  </div>
                </button>

                {userDropdownOpen && (
                  <div className="absolute right-0 mt-2 w-60 rounded-2xl bg-white border border-slate-200 shadow-xl shadow-slate-900/10 py-2 z-50 animate-fadeIn">
                    <div className="px-4 py-2.5 border-b border-slate-100">
                      <p className="text-xs font-bold text-slate-900 truncate">
                        {currentUser.full_name}
                      </p>
                      <p className="text-[11px] font-mono text-teal-700 truncate">
                        {currentUser.email}
                      </p>
                      {currentUser.is_system_admin && (
                        <div className="inline-flex items-center gap-1 mt-1 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-[10px] font-semibold text-teal-800">
                          <Shield className="w-3 h-3" /> System Admin
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setUserDropdownOpen(false);
                        onOpenProfile();
                      }}
                      className="w-full flex items-center gap-2.5 px-4 py-2 text-xs text-slate-700 hover:text-slate-900 hover:bg-slate-50 text-left transition cursor-pointer"
                    >
                      <User className="w-4 h-4 text-slate-400" />
                      <span>Student Profile</span>
                    </button>

                    {currentUser.is_system_admin && (
                      <button
                        type="button"
                        onClick={() => {
                          setUserDropdownOpen(false);
                          onTabChange('admin');
                        }}
                        className="w-full flex items-center gap-2.5 px-4 py-2 text-xs text-teal-700 hover:bg-emerald-50 text-left transition cursor-pointer"
                      >
                        <Shield className="w-4 h-4" />
                        <span>Admin Dashboard</span>
                      </button>
                    )}

                    <div className="border-t border-slate-100 mt-1 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          setUserDropdownOpen(false);
                          onLogout();
                        }}
                        className="w-full flex items-center gap-2.5 px-4 py-2 text-xs text-rose-600 hover:bg-rose-50 text-left transition cursor-pointer"
                      >
                        <LogOut className="w-4 h-4" />
                        <span>Sign Out</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onOpenAuth('signin')}
                  className="px-3.5 py-2 rounded-xl bg-teal-700 hover:bg-teal-600 text-white text-xs font-semibold shadow-sm shadow-teal-900/20 transition cursor-pointer"
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => onOpenAuth('signup')}
                  className="hidden sm:inline-flex px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 text-slate-700 hover:text-slate-900 border border-slate-200 text-xs font-semibold transition cursor-pointer"
                >
                  Register
                </button>
              </div>
            )}

            {/* Mobile Menu Toggle */}
            <button
              type="button"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              className="md:hidden p-2 rounded-xl text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition cursor-pointer"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="md:hidden border-t border-slate-200 bg-white px-4 pt-3 pb-5 space-y-1.5 shadow-lg animate-fadeIn">
          {navItems.map((item) => {
            if (item.adminOnly && (!currentUser || !currentUser.is_system_admin)) {
              return null;
            }
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onTabChange(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition cursor-pointer ${
                  isActive
                    ? 'bg-emerald-50 text-teal-800 border border-emerald-200'
                    : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}

          <div className="pt-3 border-t border-slate-100 flex flex-col gap-2">
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onOpenDownloadApk();
              }}
              className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-teal-800 cursor-pointer"
            >
              <Download className="w-4 h-4 text-teal-700" />
              <span>Download Android APK</span>
            </button>

            {!currentUser && (
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onOpenAuth('signin');
                }}
                className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl bg-teal-700 text-white text-xs font-semibold cursor-pointer"
              >
                <span>Student Sign In</span>
              </button>
            )}
          </div>
        </div>
      )}
    </header>
  );
};
