import { useEffect, useState, type FormEvent } from 'react';
import { ArrowLeft, ArrowRight, CheckCircle2, Eye, EyeOff, KeyRound, Loader2, Mail, ShieldCheck, UserRound } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';

type Screen = 'login' | 'signup' | 'verify' | 'forgot' | 'reset';

const messageFromError = (message: string) => {
  if (message.toLowerCase().includes('invalid login credentials')) return 'Email or password is incorrect.';
  if (message.toLowerCase().includes('email not confirmed')) return 'Please verify your email with the OTP before logging in.';
  if (message.toLowerCase().includes('rate limit')) return 'Too many requests. Please wait a little and try again.';
  return message;
};

export function AuthPage() {
  const { recoveryMode, setRecoveryMode } = useAuth();
  const [screen, setScreen] = useState<Screen>(recoveryMode ? 'reset' : 'login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [otp, setOtp] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (recoveryMode) setScreen('reset');
  }, [recoveryMode]);

  const clearMessages = () => { setNotice(''); setError(''); };
  const changeScreen = (next: Screen) => { clearMessages(); setScreen(next); };

  const handleSignup = async (e: FormEvent) => {
    e.preventDefault(); clearMessages();
    if (password.length < 8) return setError('Use a password with at least 8 characters.');
    if (password !== confirmPassword) return setError('Passwords do not match.');
    setBusy(true);
    const { data, error: signupError } = await supabase.auth.signUp({
      email: email.trim().toLowerCase(),
      password,
      options: { data: { full_name: name.trim() } },
    });
    setBusy(false);
    if (signupError) return setError(messageFromError(signupError.message));
    if (data.session) {
      setNotice('Your account is verified. Opening your dashboard…');
    } else {
      setNotice('We sent a 6-digit verification code to your email.');
      setScreen('verify');
    }
  };

  const handleVerify = async (e: FormEvent) => {
    e.preventDefault(); clearMessages();
    if (!/^\d{6}$/.test(otp)) return setError('Enter the 6-digit code from your email.');
    setBusy(true);
    const { error: verifyError } = await supabase.auth.verifyOtp({
      email: email.trim().toLowerCase(), token: otp, type: 'signup',
    });
    setBusy(false);
    if (verifyError) return setError(messageFromError(verifyError.message));
    setNotice('Email verified successfully. Your dashboard is opening…');
  };

  const handleResend = async () => {
    clearMessages(); setBusy(true);
    const { error: resendError } = await supabase.auth.resend({ email: email.trim().toLowerCase(), type: 'signup' });
    setBusy(false);
    if (resendError) setError(messageFromError(resendError.message));
    else setNotice('A new verification code has been sent. Check your inbox and spam folder.');
  };

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault(); clearMessages(); setBusy(true);
    const { error: loginError } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
    setBusy(false);
    if (loginError) setError(messageFromError(loginError.message));
  };

  const handleForgot = async (e: FormEvent) => {
    e.preventDefault(); clearMessages(); setBusy(true);
    const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
      redirectTo: window.location.origin,
    });
    setBusy(false);
    if (resetError) setError(messageFromError(resetError.message));
    else setNotice('If an account exists for this email, a password reset email has been sent. Check your inbox and spam folder.');
  };

  const handleReset = async (e: FormEvent) => {
    e.preventDefault(); clearMessages();
    if (password.length < 8) return setError('Use a password with at least 8 characters.');
    if (password !== confirmPassword) return setError('Passwords do not match.');
    setBusy(true);
    const { error: updateError } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (updateError) return setError(messageFromError(updateError.message));
    setRecoveryMode(false);
    setNotice('Password updated successfully.');
    setPassword(''); setConfirmPassword(''); setScreen('login');
  };

  const submit = screen === 'signup' ? handleSignup : screen === 'verify' ? handleVerify : screen === 'forgot' ? handleForgot : screen === 'reset' ? handleReset : handleLogin;
  const title = screen === 'signup' ? 'CREATE ACCOUNT' : screen === 'verify' ? 'VERIFY EMAIL' : screen === 'forgot' ? 'RESET PASSWORD' : screen === 'reset' ? 'NEW PASSWORD' : 'WELCOME BACK';
  const subtitle = screen === 'signup' ? 'Create your student account to continue' : screen === 'verify' ? `Enter the 6-digit code sent to ${email}` : screen === 'forgot' ? 'We will send you a password reset email' : screen === 'reset' ? 'Choose a new password for your account' : 'Log in to access your learning dashboard';

  const inputClass = 'w-full rounded-xl border border-orange-900/70 bg-[var(--leo-input)]/80 px-4 py-3 text-sm text-orange-50 placeholder:text-orange-100/35 outline-none transition focus:border-amber-400 focus:ring-2 focus:ring-amber-400/15';
  const labelClass = 'mb-2 block text-[11px] font-mono font-semibold tracking-widest text-orange-100/70';
  const primaryClass = 'flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 px-5 py-3.5 text-sm font-bold tracking-wide text-[var(--leo-on-accent)] shadow-lg shadow-orange-950/30 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60';

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden px-4 py-10">
      <div className="pointer-events-none absolute inset-0 bg-grid-cyber opacity-40" />
      <div className="pointer-events-none absolute left-1/2 top-0 h-80 w-80 -translate-x-1/2 rounded-full bg-orange-500/10 blur-3xl" />
      <section className="page-in relative z-10 grid w-full max-w-5xl overflow-hidden rounded-3xl border border-orange-900/70 bg-[var(--leo-surface-alt)]/90 shadow-2xl shadow-black/50 backdrop-blur-xl md:grid-cols-2">
        <div className="relative hidden min-h-[620px] flex-col justify-between overflow-hidden p-10 md:flex">
          <div className="absolute inset-0 hero-photo opacity-80" />
          <div className="absolute inset-0 bg-gradient-to-br from-[var(--leo-overlay)]/30 via-[var(--leo-overlay)]/35 to-[var(--leo-overlay)]/95" />
          <div className="relative z-10 flex items-center gap-3">
            <img src="/logo.jpg" alt="LEO logo" className="h-12 w-12 rounded-xl border border-amber-400/30 object-cover" />
            <div><p className="font-cinzel text-lg font-black tracking-wider text-white">LEO</p><p className="font-mono text-[9px] tracking-[.25em] text-amber-300/80">LEARN • GROW • ACHIEVE</p></div>
          </div>
          <div className="relative z-10 space-y-5">
            <div className="inline-flex items-center gap-2 rounded-full border border-amber-400/30 bg-black/25 px-3 py-1.5 text-[10px] font-mono tracking-widest text-amber-200"><ShieldCheck size={13}/> STUDENT ACCESS PORTAL</div>
            <h1 className="font-cinzel text-4xl font-black leading-tight text-white">YOUR JOURNEY.<br/><span className="sunset-text">YOUR ERA.</span></h1>
            <p className="max-w-sm text-sm leading-7 text-orange-50/70">One place for your batches, lectures, notes and learning progress.</p>
          </div>
          <p className="relative z-10 font-mono text-[10px] tracking-widest text-orange-100/40">LEO • LEARNING PORTAL</p>
        </div>

        <div className="flex items-center justify-center p-6 sm:p-10 md:p-12">
          <div className="w-full max-w-md space-y-7">
            <div className="flex items-center gap-3 md:hidden"><img src="/logo.jpg" alt="LEO logo" className="h-11 w-11 rounded-xl object-cover"/><span className="font-cinzel text-lg font-black text-white">LEO</span></div>
            <div className="space-y-2">
              <p className="font-mono text-[10px] font-semibold tracking-[.28em] text-amber-400">DEFENCE EXAM PREP</p>
              <h2 className="font-cinzel text-2xl font-black tracking-wide text-white sm:text-3xl">{title}</h2>
              <p className="text-sm leading-6 text-orange-100/55">{subtitle}</p>
            </div>

            {screen !== 'verify' && screen !== 'forgot' && screen !== 'reset' && (
              <div className="grid grid-cols-2 rounded-xl border border-orange-900/70 bg-black/20 p-1">
                <button type="button" onClick={() => changeScreen('login')} className={`rounded-lg py-2.5 text-xs font-semibold transition ${screen === 'login' ? 'bg-orange-500/20 text-amber-300 shadow-inner' : 'text-orange-100/50 hover:text-white'}`}>LOG IN</button>
                <button type="button" onClick={() => changeScreen('signup')} className={`rounded-lg py-2.5 text-xs font-semibold transition ${screen === 'signup' ? 'bg-orange-500/20 text-amber-300 shadow-inner' : 'text-orange-100/50 hover:text-white'}`}>SIGN UP</button>
              </div>
            )}

            <form onSubmit={submit} className="space-y-4">
              {screen === 'signup' && <div><label className={labelClass}>FULL NAME</label><div className="relative"><UserRound className="absolute left-3.5 top-1/2 -translate-y-1/2 text-orange-200/40" size={17}/><input className={`${inputClass} pl-11`} value={name} onChange={e=>setName(e.target.value)} placeholder="Enter your full name" autoComplete="name" required maxLength={80}/></div></div>}
              {(screen === 'login' || screen === 'signup' || screen === 'verify' || screen === 'forgot') && <div><label className={labelClass}>EMAIL ADDRESS</label><div className="relative"><Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 text-orange-200/40" size={17}/><input className={`${inputClass} pl-11`} type="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@example.com" autoComplete="email" required disabled={screen==='verify'}/></div></div>}
              {(screen === 'login' || screen === 'signup' || screen === 'reset') && <div><label className={labelClass}>{screen === 'reset' ? 'NEW PASSWORD' : 'PASSWORD'}</label><div className="relative"><KeyRound className="absolute left-3.5 top-1/2 -translate-y-1/2 text-orange-200/40" size={17}/><input className={`${inputClass} pl-11 pr-12`} type={showPassword?'text':'password'} value={password} onChange={e=>setPassword(e.target.value)} placeholder="At least 8 characters" autoComplete={screen==='login'?'current-password':'new-password'} required minLength={8}/><button type="button" onClick={()=>setShowPassword(v=>!v)} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-orange-100/45 hover:text-amber-300" aria-label={showPassword?'Hide password':'Show password'}>{showPassword?<EyeOff size={17}/>:<Eye size={17}/>}</button></div></div>}
              {(screen === 'signup' || screen === 'reset') && <div><label className={labelClass}>CONFIRM PASSWORD</label><input className={inputClass} type="password" value={confirmPassword} onChange={e=>setConfirmPassword(e.target.value)} placeholder="Enter password again" autoComplete="new-password" required minLength={8}/></div>}
              {screen === 'verify' && <div><label className={labelClass}>6-DIGIT OTP</label><input className={`${inputClass} text-center font-mono text-2xl tracking-[.5em]`} inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={otp} onChange={e=>setOtp(e.target.value.replace(/\D/g,'').slice(0,6))} placeholder="000000" required/></div>}
              {error && <p role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2.5 text-xs leading-5 text-red-200">{error}</p>}
              {notice && <p role="status" className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2.5 text-xs leading-5 text-emerald-200">{notice}</p>}
              <button className={primaryClass} disabled={busy} type="submit">{busy?<Loader2 className="animate-spin" size={17}/>:screen==='verify'?<ShieldCheck size={17}/>:<ArrowRight size={17}/>} {busy?'PLEASE WAIT':screen==='signup'?'CREATE ACCOUNT':screen==='verify'?'VERIFY EMAIL':screen==='forgot'?'SEND RESET EMAIL':screen==='reset'?'UPDATE PASSWORD':'LOG IN'}</button>
            </form>

            {screen === 'login' && <button type="button" onClick={()=>changeScreen('forgot')} className="w-full text-center text-xs text-amber-300/80 hover:text-amber-200">Forgot password?</button>}
            {screen === 'verify' && <div className="space-y-3 text-center"><button type="button" onClick={handleResend} disabled={busy} className="text-xs font-semibold text-amber-300 hover:text-amber-200 disabled:opacity-50">Resend verification code</button><button type="button" onClick={()=>changeScreen('signup')} className="flex w-full items-center justify-center gap-2 text-xs text-orange-100/50 hover:text-white"><ArrowLeft size={13}/> Back to signup</button></div>}
            {(screen === 'forgot' || screen === 'reset') && <button type="button" onClick={()=>{setRecoveryMode(false);changeScreen('login');}} className="flex w-full items-center justify-center gap-2 text-xs text-orange-100/55 hover:text-white"><ArrowLeft size={13}/> Back to login</button>}
            <div className="border-t border-orange-900/50 pt-5 text-center"><p className="text-[10px] leading-5 text-orange-100/35">Your account is protected with Supabase authentication.<br/>Never share your password or verification code.</p></div>
          </div>
        </div>
      </section>
    </main>
  );
}
