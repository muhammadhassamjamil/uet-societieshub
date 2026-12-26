import React, { useState, useEffect } from 'react';
import {
  X,
  LogIn,
  UserPlus,
  KeyRound,
  Mail,
  User,
  AlertCircle,
  Eye,
  EyeOff,
  ScanLine,
  ShieldCheck,
  RotateCw,
  ArrowLeft,
  CheckCircle2,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { StudentCardScannerModal } from './StudentCardScannerModal';
import { Profile } from '../types';
import { useToast } from './Toast';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAuthSuccess: (profile: Profile) => void;
  initialMode?: 'signin' | 'signup';
}

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  onClose,
  onAuthSuccess,
  initialMode = 'signin',
}) => {
  const { showToast } = useToast();
  const [mode, setMode] = useState<'signin' | 'signup' | 'verify_otp'>(initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [rollNumber, setRollNumber] = useState('');
  const [department, setDepartment] = useState('Computer Science');
  const [semester, setSemester] = useState(2);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [scannerOpen, setScannerOpen] = useState(false);

  const [otpCode, setOtpCode] = useState('');
  const [pendingVerificationEmail, setPendingVerificationEmail] = useState('');
  const [pendingPassword, setPendingPassword] = useState('');
  const [resendCountdown, setResendCountdown] = useState(0);

  useEffect(() => {
    if (isOpen) {
      setMode(initialMode);
      setErrorMsg(null);
    }
  }, [isOpen, initialMode]);

  useEffect(() => {
    if (resendCountdown <= 0) return;
    const timer = setInterval(() => {
      setResendCountdown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [resendCountdown]);

  if (!isOpen) return null;

  const fetchOrBuildProfile = async (user: {
    id: string;
    email?: string;
    user_metadata?: Record<string, any>;
  }, fallbackEmail: string): Promise<Profile> => {
    const { data: profileData } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', user.id)
      .maybeSingle();

    if (profileData) return profileData as Profile;

    return {
      id: user.id,
      email: user.email || fallbackEmail,
      full_name: user.user_metadata?.full_name || fullName.trim() || fallbackEmail.split('@')[0],
      roll_number: user.user_metadata?.roll_number || rollNumber.trim().toUpperCase() || 'N/A',
      department: user.user_metadata?.department || department || 'Engineering',
      semester: Number(user.user_metadata?.semester) || semester || 1,
      is_system_admin: false,
    };
  };

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg(null);
    try {
      const cleanEmail = email.trim().toLowerCase();
      const { data, error } = await supabase.auth.signInWithPassword({
        email: cleanEmail,
        password,
      });

      if (error) {
        if (
          error.message?.toLowerCase().includes('email not confirmed') ||
          error.message?.toLowerCase().includes('not verified')
        ) {
          const redirectUrl = window.location.origin + window.location.pathname;
          await supabase.auth.resend({
            type: 'signup',
            email: cleanEmail,
            options: { emailRedirectTo: redirectUrl },
          });

          setPendingVerificationEmail(cleanEmail);
          setPendingPassword(password);
          setOtpCode('');
          setMode('verify_otp');
          setResendCountdown(60);
          setErrorMsg(
            'Your email is not verified yet. We sent a fresh 6-digit verification code to your inbox.'
          );
          return;
        }
        throw error;
      }

      if (!data.user) throw new Error('Sign in failed');

      const profile = await fetchOrBuildProfile(data.user, cleanEmail);
      showToast(`Welcome back, ${profile.full_name}!`, 'success');
      onAuthSuccess(profile);
      onClose();
    } catch (err: any) {
      console.error('Sign in error:', err);
      setErrorMsg(err.message || 'Invalid email or password. Please verify credentials.');
    } finally {
      setLoading(false);
    }
  };

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg(null);

    const cleanEmail = email.trim().toLowerCase();
    const isValidDomain =
      cleanEmail.endsWith('@uet.edu.pk') || cleanEmail.endsWith('@student.uet.edu.pk');
    if (!isValidDomain) {
      setErrorMsg(
        'Please use an official UET student email address (@uet.edu.pk or @student.uet.edu.pk).'
      );
      setLoading(false);
      return;
    }

    try {
      const redirectUrl = window.location.origin + window.location.pathname;
      const { data, error } = await supabase.auth.signUp({
        email: cleanEmail,
        password,
        options: {
          emailRedirectTo: redirectUrl,
          data: {
            full_name: fullName.trim(),
            roll_number: rollNumber.trim().toUpperCase(),
            department,
            semester: Number(semester),
          },
        },
      });

      if (error) {
        if (error.message?.toLowerCase().includes('already registered')) {
          setErrorMsg('An account with this email already exists. Please Sign In.');
          return;
        }
        throw error;
      }

      // When email enumeration protection is enabled, Supabase returns a user with empty identities
      if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
        setErrorMsg('An account with this email already exists. Please Sign In.');
        return;
      }

      // If "Confirm email" is disabled in Supabase, session is returned immediately
      if (data.session && data.user) {
        const profile = await fetchOrBuildProfile(data.user, cleanEmail);
        showToast(`Account created! Welcome, ${profile.full_name}!`, 'success');
        onAuthSuccess(profile);
        onClose();
        return;
      }

      // Standard built-in OTP confirmation step
      setPendingVerificationEmail(cleanEmail);
      setPendingPassword(password);
      setOtpCode('');
      setResendCountdown(60);
      setMode('verify_otp');
      showToast('Verification code sent! Check your UET email inbox.', 'info');
    } catch (err: any) {
      console.error('Sign up error:', err);
      setErrorMsg(err.message || 'Failed to create student account.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async () => {
    const activeCode = otpCode.trim();
    if (!activeCode || activeCode.length !== 6) {
      setErrorMsg('Please enter a valid 6-digit verification code.');
      return;
    }

    setLoading(true);
    setErrorMsg(null);

    try {
      const { data: vData, error: vErr } = await supabase.auth.verifyOtp({
        email: pendingVerificationEmail,
        token: activeCode,
        type: 'signup',
      });

      if (vErr) throw vErr;

      if (vData.user) {
        const profile = await fetchOrBuildProfile(vData.user, pendingVerificationEmail);
        showToast(`Email verified! Welcome, ${profile.full_name}!`, 'success');
        onAuthSuccess(profile);
        onClose();
        return;
      }

      if (pendingPassword) {
        const { data: loginData, error: loginErr } = await supabase.auth.signInWithPassword({
          email: pendingVerificationEmail,
          password: pendingPassword,
        });

        if (!loginErr && loginData?.user) {
          const profile = await fetchOrBuildProfile(loginData.user, pendingVerificationEmail);
          showToast(`Email verified! Welcome, ${profile.full_name}!`, 'success');
          onAuthSuccess(profile);
          onClose();
          return;
        }
      }

      showToast('Email verified successfully! Please sign in.', 'success');
      setEmail(pendingVerificationEmail);
      setPassword('');
      setMode('signin');
    } catch (err: any) {
      console.error('OTP verification error:', err);
      setErrorMsg(err.message || 'Incorrect or expired verification code. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleResendOtp = async () => {
    if (resendCountdown > 0 || !pendingVerificationEmail) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const redirectUrl = window.location.origin + window.location.pathname;
      const { error } = await supabase.auth.resend({
        type: 'signup',
        email: pendingVerificationEmail,
        options: { emailRedirectTo: redirectUrl },
      });
      if (error) throw error;

      setResendCountdown(60);
      showToast('A fresh verification code has been sent to your email.', 'success');
    } catch (err: any) {
      setErrorMsg(err.message || 'Could not resend verification code. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleScannedCard = (data: {
    rollNumber: string;
    department: string;
    semester: number;
    email: string;
    fullName?: string;
  }) => {
    setRollNumber(data.rollNumber);
    setDepartment(data.department);
    setSemester(data.semester);
    setEmail(data.email);
    if (data.fullName) setFullName(data.fullName);
    setMode('signup');
    showToast(`Autofilled student card data for ${data.rollNumber}!`, 'success');
  };

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm animate-fadeIn">
        <div className="bg-white border border-slate-200 rounded-3xl w-full max-w-md shadow-2xl shadow-slate-900/15 overflow-hidden flex flex-col">
          <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50/70">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-emerald-100 text-teal-800 flex items-center justify-center font-extrabold text-xs">
                UET
              </div>
              <h3 className="font-extrabold text-slate-900 text-sm sm:text-base">
                {mode === 'verify_otp'
                  ? 'Verify Institutional Email'
                  : mode === 'signin'
                  ? 'Sign In to Student Portal'
                  : 'Create Student Account'}
              </h3>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="text-slate-400 hover:text-slate-700 p-1.5 rounded-lg hover:bg-slate-200/60 transition cursor-pointer"
              aria-label="Close authentication modal"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="p-6 space-y-4">
            {errorMsg && (
              <div className="flex items-start gap-2 p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-xl">
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-600 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            {mode !== 'verify_otp' && (
              <div className="grid grid-cols-2 p-1 bg-slate-100 rounded-xl border border-slate-200/80 text-xs font-bold">
                <button
                  type="button"
                  onClick={() => {
                    setMode('signin');
                    setErrorMsg(null);
                  }}
                  className={`py-2 rounded-lg transition cursor-pointer ${
                    mode === 'signin'
                      ? 'bg-white text-teal-800 shadow-sm'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('signup');
                    setErrorMsg(null);
                  }}
                  className={`py-2 rounded-lg transition cursor-pointer ${
                    mode === 'signup'
                      ? 'bg-white text-teal-800 shadow-sm'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  Student Sign Up
                </button>
              </div>
            )}

            {mode === 'verify_otp' ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleVerifyOtp();
                }}
                className="space-y-4"
              >
                <div className="text-center space-y-2">
                  <div className="w-12 h-12 bg-emerald-50 border border-emerald-200 text-teal-700 rounded-full flex items-center justify-center mx-auto mb-1">
                    <ShieldCheck className="w-6 h-6" />
                  </div>
                  <h4 className="text-sm font-bold text-slate-900">Check Your UET Email Inbox</h4>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    We sent a 6-digit verification code to{' '}
                    <span className="text-teal-700 font-mono font-semibold">
                      {pendingVerificationEmail}
                    </span>
                    . Enter it below to activate your account (also check Spam/Junk).
                  </p>
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-700 mb-1.5 block">
                    6-Digit Verification Code
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    required
                    maxLength={6}
                    autoFocus
                    placeholder="123456"
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ''))}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-center text-xl text-slate-900 tracking-[0.5em] font-mono placeholder-slate-400 focus:outline-none focus:border-teal-600"
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading || otpCode.length !== 6}
                  className="w-full py-2.5 bg-teal-700 hover:bg-teal-600 disabled:opacity-50 text-white text-xs font-semibold rounded-xl transition flex items-center justify-center gap-2 shadow-sm cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  {loading ? 'Verifying...' : 'Verify & Activate Account'}
                </button>

                <div className="flex items-center justify-between text-xs pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setMode('signin');
                      setErrorMsg(null);
                    }}
                    className="text-slate-500 hover:text-slate-900 flex items-center gap-1 transition cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" /> Back to Sign In
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleResendOtp()}
                    disabled={resendCountdown > 0 || loading}
                    className="text-teal-700 hover:text-teal-600 disabled:text-slate-400 flex items-center gap-1 transition font-semibold cursor-pointer"
                  >
                    <RotateCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                    {resendCountdown > 0 ? `Resend in ${resendCountdown}s` : 'Resend Code'}
                  </button>
                </div>
              </form>
            ) : mode === 'signin' ? (
              <form onSubmit={handleSignIn} className="space-y-4">
                <div>
                  <label className="text-xs font-semibold text-slate-700 mb-1 block">
                    Student Email (@uet.edu.pk or @student.uet.edu.pk)
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                    <input
                      type="email"
                      required
                      placeholder="student@student.uet.edu.pk"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-3 py-2.5 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-teal-600 font-mono"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-700 mb-1 block">
                    Password
                  </label>
                  <div className="relative">
                    <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      placeholder="••••••••••••"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-10 py-2.5 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-teal-600"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-3 text-slate-400 hover:text-slate-700 cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 bg-teal-700 hover:bg-teal-600 disabled:opacity-50 text-white text-xs font-semibold rounded-xl transition flex items-center justify-center gap-2 shadow-sm cursor-pointer"
                >
                  <LogIn className="w-4 h-4" /> {loading ? 'Verifying Credentials...' : 'Sign In'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleSignUp} className="space-y-3.5 max-h-[50vh] overflow-y-auto pr-1">
                <button
                  type="button"
                  onClick={() => setScannerOpen(true)}
                  className="w-full py-2.5 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-teal-800 text-xs font-bold rounded-xl transition flex items-center justify-center gap-2 cursor-pointer"
                >
                  <ScanLine className="w-4 h-4 text-teal-700" /> Autofill with Student ID Scanner
                </button>

                <div>
                  <label className="text-xs font-semibold text-slate-700 mb-1 block">Full Name</label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type="text"
                      required
                      placeholder="e.g. Ali Ahmed"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-3 py-2 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-teal-600"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-xs font-semibold text-slate-700 mb-1 block">Roll Number</label>
                    <input
                      type="text"
                      required
                      placeholder="2024-CS-45"
                      value={rollNumber}
                      onChange={(e) => setRollNumber(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-teal-600 font-mono uppercase"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-slate-700 mb-1 block">Semester</label>
                    <select
                      value={semester}
                      onChange={(e) => setSemester(parseInt(e.target.value, 10))}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-teal-600"
                    >
                      {[1, 2, 3, 4, 5, 6, 7, 8].map((s) => (
                        <option key={s} value={s}>
                          Semester {s}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-700 mb-1 block">Department</label>
                  <select
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-teal-600"
                  >
                    <option value="Computer Science">Computer Science (CS)</option>
                    <option value="Software Engineering">Software Engineering (SE)</option>
                    <option value="Electrical Engineering">Electrical Engineering (EE)</option>
                    <option value="Mechanical Engineering">Mechanical Engineering (ME)</option>
                    <option value="Civil Engineering">Civil Engineering (CE)</option>
                    <option value="Chemical Engineering">Chemical Engineering (CH)</option>
                    <option value="Mechatronics Engineering">Mechatronics Engineering</option>
                  </select>
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-700 mb-1 block">
                    Student Email (@uet.edu.pk or @student.uet.edu.pk)
                  </label>
                  <input
                    type="email"
                    required
                    placeholder="2024cs45@student.uet.edu.pk"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-teal-600 font-mono"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-700 mb-1 block">Create Password</label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      placeholder="At least 6 characters"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 pr-10 py-2 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-teal-600"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-700 cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full mt-2 py-2.5 bg-teal-700 hover:bg-teal-600 disabled:opacity-50 text-white text-xs font-semibold rounded-xl transition flex items-center justify-center gap-2 shadow-sm cursor-pointer"
                >
                  <UserPlus className="w-4 h-4" /> {loading ? 'Sending Code...' : 'Sign Up & Send Verification Code'}
                </button>
              </form>
            )}

            <div className="text-center pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={onClose}
                className="text-xs text-slate-500 hover:text-teal-700 font-medium transition cursor-pointer"
              >
                Continue browsing campus hub as Guest &rarr;
              </button>
            </div>
          </div>
        </div>
      </div>

      <StudentCardScannerModal
        isOpen={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onScanned={handleScannedCard}
      />
    </>
  );
};
