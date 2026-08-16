import React, { useState } from 'react';
import { useAuth } from '../../lib/auth-context.js';

import { Activity, ShieldCheck, Lock, Mail, User, KeyRound, Loader2, Sparkles, CheckSquare } from 'lucide-react';

export const AuthPage: React.FC = () => {
  const { login, verifyMfa, registerPatient, mfaToken, clearMfa } = useAuth();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Login Form
  const [credential, setCredential] = useState('');
  const [password, setPassword] = useState('');

  // MFA Form
  const [totp, setTotp] = useState('');

  // Register Form
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [dob, setDob] = useState('1995-01-01');
  const [gender, setGender] = useState<'MALE' | 'FEMALE' | 'OTHER'>('MALE');
  const [consents, setConsents] = useState<string[]>(['APPOINTMENTS', 'CLINICAL_RECORDS', 'REMINDERS']);

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      await login(credential, password);
    } catch (err: any) {
      setError(err.message || 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  const handleMfaSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mfaToken) return;
    setLoading(true);
    setError(null);
    try {
      await verifyMfa(mfaToken, totp);
    } catch (err: any) {
      setError(err.message || 'Invalid TOTP verification code');
    } finally {
      setLoading(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    const cleanEmail = email.trim() || undefined;
    const cleanPhone = phone.trim() || undefined;

    if (!cleanEmail && !cleanPhone) {
      setError('At least one of Email or Phone (+91...) is required');
      setLoading(false);
      return;
    }

    try {
      await registerPatient({
        name: name.trim(),
        email: cleanEmail,
        phone: cleanPhone,
        password: regPassword,
        dateOfBirth: dob,
        gender,
        consents,
        consentNoticeVersion: 'v1.0-2026',
      });
    } catch (err: any) {
      setError(err.message || 'Registration failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      {/* MFA Overlay */}
      {mfaToken ? (
        <div className="glass-panel max-w-md w-full p-8 rounded-3xl border border-white/10 space-y-6 shadow-2xl animate-in zoom-in-95 duration-200">
          <div className="text-center space-y-2">
            <div className="h-12 w-12 rounded-2xl bg-purple-500/20 border border-purple-500/30 flex items-center justify-center text-purple-300 mx-auto">
              <KeyRound className="h-6 w-6" />
            </div>
            <h2 className="font-display font-bold text-xl text-slate-100">Staff MFA Verification</h2>
            <p className="text-xs text-slate-400">Enter 6-digit TOTP code from your authenticator app.</p>
          </div>

          {error && <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs text-center">{error}</div>}

          <form onSubmit={handleMfaSubmit} className="space-y-4 text-xs">
            <div>
              <label className="block font-semibold text-slate-300 mb-1">6-Digit Code</label>
              <input
                type="text"
                required
                maxLength={6}
                value={totp}
                onChange={(e) => setTotp(e.target.value)}
                placeholder="123456"
                className="w-full text-center text-lg font-mono tracking-widest p-3 glass-input rounded-xl"
              />
            </div>

            <button type="submit" disabled={loading || totp.length < 6} className="w-full py-3 rounded-2xl btn-primary text-xs font-bold flex justify-center items-center gap-2">
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
              <span>Verify Staff Identity</span>
            </button>
            <button type="button" onClick={clearMfa} className="w-full py-2 text-xs text-slate-400 hover:text-white">
              Back to Login
            </button>
          </form>
        </div>
      ) : (
        /* Main Auth Box */
        <div className="glass-panel max-w-md w-full p-8 rounded-3xl border border-white/10 space-y-6 shadow-2xl">
          {/* Header */}
          <div className="text-center space-y-2">
            <div className="h-12 w-12 rounded-2xl bg-gradient-to-tr from-teal-500 to-indigo-600 flex items-center justify-center text-white mx-auto shadow-lg shadow-teal-500/20">
              <Activity className="h-6 w-6" />
            </div>
            <h1 className="font-display font-extrabold text-2xl tracking-tight gradient-text">CLINTRY</h1>
            <p className="text-xs text-slate-400">Doctor Appointment & Queue Management</p>
          </div>

          {/* Mode Tabs */}
          <div className="grid grid-cols-2 gap-2 bg-slate-900/60 p-1 rounded-2xl border border-white/5">
            <button
              onClick={() => setMode('login')}
              className={`py-2 text-xs font-semibold rounded-xl transition ${
                mode === 'login' ? 'bg-teal-500 text-slate-950 shadow-md' : 'text-slate-400 hover:text-white'
              }`}
            >
              Sign In
            </button>
            <button
              onClick={() => setMode('register')}
              className={`py-2 text-xs font-semibold rounded-xl transition ${
                mode === 'register' ? 'bg-teal-500 text-slate-950 shadow-md' : 'text-slate-400 hover:text-white'
              }`}
            >
              Patient Self-Register
            </button>
          </div>

          {error && <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs text-center">{error}</div>}

          {mode === 'login' ? (
            /* Login Form */
            <form onSubmit={handleLoginSubmit} className="space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-300 mb-1">Email or Phone Number</label>
                <div className="relative">
                  <Mail className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    required
                    value={credential}
                    onChange={(e) => setCredential(e.target.value)}
                    placeholder="email@example.com or +919876543210"
                    className="w-full pl-9 pr-3 py-2.5 glass-input rounded-xl"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-300 mb-1">Password</label>
                <div className="relative">
                  <Lock className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••••••"
                    className="w-full pl-9 pr-3 py-2.5 glass-input rounded-xl"
                  />
                </div>
              </div>

              <button type="submit" disabled={loading} className="w-full py-3 rounded-2xl btn-primary text-xs font-bold flex items-center justify-center gap-2 mt-4">
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
                <span>Sign In to Account</span>
              </button>
            </form>
          ) : (
            /* Patient Self-Register Form */
            <form onSubmit={handleRegisterSubmit} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-300 mb-1">Full Name *</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Your Full Name"
                  className="w-full p-2.5 glass-input rounded-xl"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">Email</label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="email@domain.com"
                    className="w-full p-2.5 glass-input rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">Phone</label>
                  <input
                    type="text"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+919876543210"
                    className="w-full p-2.5 glass-input rounded-xl"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-300 mb-1">Password * (Min 10 chars, 1 Upper, 1 Number)</label>
                <input
                  type="password"
                  required
                  minLength={10}
                  value={regPassword}
                  onChange={(e) => setRegPassword(e.target.value)}
                  placeholder="••••••••••••"
                  className="w-full p-2.5 glass-input rounded-xl"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">Date of Birth *</label>
                  <input
                    type="date"
                    required
                    value={dob}
                    onChange={(e) => setDob(e.target.value)}
                    className="w-full p-2.5 glass-input rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">Gender *</label>
                  <select
                    value={gender}
                    onChange={(e: any) => setGender(e.target.value)}
                    className="w-full p-2.5 glass-input rounded-xl"
                  >
                    <option value="MALE">Male</option>
                    <option value="FEMALE">Female</option>
                    <option value="OTHER">Other</option>
                  </select>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-slate-900/60 border border-white/5 space-y-1.5 text-slate-400 text-[11px]">
                <span className="font-semibold text-slate-200 block">DPDP Act 2023 Consent Notice</span>
                <p>I consent to Clintry processing my demographic and appointment data for healthcare scheduling purposes.</p>
              </div>

              <button type="submit" disabled={loading} className="w-full py-3 rounded-2xl btn-primary text-xs font-bold flex items-center justify-center gap-2 mt-2">
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                <span>Create Patient Profile</span>
              </button>
            </form>
          )}
        </div>
      )}
    </div>
  );
};
