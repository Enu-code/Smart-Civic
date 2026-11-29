import { type FormEvent, useState } from 'react';
import { Eye, EyeOff, LockKeyhole, ShieldCheck, Smartphone, UserRound } from 'lucide-react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { logoutFromBackend, staffLogin } from '../api';
import { loginUser, registerUser } from '../services/authService';
import '../styles/AuthPortal.css';
import '../styles/AuthPortalEnhancements.css';

type UserView = 'signin' | 'signup';
type SubmitMode = 'signin' | 'signup' | 'admin';
const countryCodes = ['+91', '+1', '+44', '+971'];

function formatPhone(value: string) {
  return value.replace(/\D/g, '').slice(0, 10).replace(/(\d{5})(?=\d)/, '$1 ');
}

export default function AuthPortal() {
  const navigate = useNavigate();
  const { state, dispatch } = useApp();
  const [userView, setUserView] = useState<UserView>('signin');
  const [isAdmin, setIsAdmin] = useState(false);
  const [countryCode, setCountryCode] = useState('+91');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState<SubmitMode | null>(null);
  const passwordStrength = password.length < 6 ? 'weak' : password.length < 10 ? 'medium' : 'strong';
  const activeView = isAdmin ? 'admin' : userView;
  if (state.authReady && state.authenticated) return <Navigate to={state.role === 'admin' ? '/admin' : state.role === 'worker' ? '/worker' : '/dashboard'} replace />;

  function selectUserView(nextView: UserView) { setIsAdmin(false); setUserView(nextView); setError(''); }
  function selectAdmin() { setIsAdmin(true); setError(''); }
  function fillTemporaryDemoCredentials() {
    setCountryCode('+91');
    setPhone('9876543210');
    setPassword('demo1234');
    setError('');
  }
  function fillTemporaryAdminCredentials() {
    setCountryCode('+91');
    setPhone('9876543213');
    setPassword('CivicAdmin!2026');
    setError('');
  }
  function fillTemporaryWorkerCredentials() {
    setCountryCode('+91');
    setPhone('9876543221');
    setPassword('WorkerDemo!2026');
    setError('');
  }
  async function handleSubmit(event: FormEvent<HTMLFormElement>, submitMode: SubmitMode) {
    event.preventDefault();
    const digits = phone.replace(/\D/g, '');
    if (submitMode === 'signup' && name.trim().length < 2) return setError('Enter your full name to continue.');
    if (submitMode === 'signup' && !email.trim()) return setError('Enter your email address to create an account.');
    if (digits.length !== 10) return setError('Enter a valid 10-digit phone number.');
    if (password.length < 8) return setError('Password must be at least 8 characters.');
    setError(''); setSubmitting(submitMode);
    const fullPhone = `${countryCode}${digits}`;
    try {
      if (submitMode === 'signup') {
        const [firstName, ...lastName] = name.trim().split(/\s+/);
        await registerUser({ email: email.trim(), firstName, lastName: lastName.join(' ') || firstName, phone: fullPhone, password });
        setUserView('signin');
        setCountryCode(countryCode);
        setPhone(formatPhone(digits));
        setPassword('');
        setError('Account created. Sign in with your phone number and password.');
        setSubmitting(null);
        return;
      }
      if (submitMode === 'admin') {
        const staffUser = await staffLogin(fullPhone, password);
        dispatch({ type: 'SET_AUTH', payload: staffUser });
        navigate(staffUser.role === 'WORKER' ? '/worker' : '/admin', { replace: true });
        return;
      }
      const authenticatedUser = await loginUser(fullPhone, password);
      if (authenticatedUser.role !== 'CITIZEN') {
        await logoutFromBackend();
        setSubmitting(null);
        setError('This is a staff account. Use the Staff & Operations Login below.');
        return;
      }
      dispatch({ type: 'SET_AUTH', payload: authenticatedUser });
      navigate('/dashboard', { replace: true });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not connect to the CivicSense service.');
    } finally {
      setSubmitting(null);
    }
  }
  function renderIdentityFields(admin = false, signup = false) {
    return <>
      {signup && <><label className="auth-field"><span>Full name</span><div className="auth-icon-input"><UserRound size={17} /><input value={name} onChange={event => setName(event.target.value)} placeholder="Enter your full name" autoComplete="name" /></div></label><label className="auth-field"><span>Email address</span><div className="auth-icon-input"><input type="email" value={email} onChange={event => setEmail(event.target.value)} placeholder="name@example.com" autoComplete="email" required /></div></label></>}
      <label className="auth-field"><span>{admin ? 'Staff phone number' : 'Phone number'}</span><div className="auth-phone-input"><select value={countryCode} onChange={event => setCountryCode(event.target.value)} aria-label="Country code">{countryCodes.map(code => <option key={code}>{code}</option>)}</select><input inputMode="numeric" value={phone} onChange={event => setPhone(formatPhone(event.target.value))} placeholder="98765 43210" autoComplete="tel" /></div></label>
    </>;
  }
  function renderPasswordInput(label: string, strength = false) {
    return <label className="auth-field"><span>{label}</span><div className="auth-password-input"><input type={showPassword ? 'text' : 'password'} value={password} onChange={event => setPassword(event.target.value)} placeholder="Enter your password" autoComplete={strength ? 'new-password' : 'current-password'} /><button type="button" onClick={() => setShowPassword(value => !value)} aria-label={showPassword ? 'Hide password' : 'Show password'}>{showPassword ? <EyeOff size={18} /> : <Eye size={18} />}</button></div>{strength && <span className={`auth-strength ${passwordStrength}`} aria-label={`Password strength: ${passwordStrength}`}><i /><i /><i /></span>}</label>;
  }
  function renderErrorMessage(view: string) { return <p className="auth-error" role="alert">{activeView === view ? error : ''}</p>; }
  return <main className={`auth-page ${isAdmin ? 'is-admin-theme' : ''}`} data-active={activeView}>
    <div className="auth-orb auth-orb-one" /><div className="auth-orb auth-orb-two" />
    <section className="auth-card" aria-label="CivicSense authentication">
      <header className="auth-mobile-banner">
        <span className="auth-mobile-mark">{isAdmin ? <LockKeyhole size={18} /> : <ShieldCheck size={18} />}</span>
        <div>
          <p>{isAdmin ? 'STAFF & OPERATIONS' : 'CIVICSENSE'}</p>
          <strong>{isAdmin ? 'Lead with clarity.' : userView === 'signup' ? 'Join CivicSense today.' : 'Your city, in your hands.'}</strong>
        </div>
      </header>
      <div className="auth-forms-stage">
        <form className="auth-form auth-signup-form" onSubmit={event => handleSubmit(event, 'signup')} noValidate aria-hidden={activeView !== 'signup'}><div className="auth-form-content"><div className="auth-heading"><span className="auth-icon"><UserRound size={20} /></span><div><h2>Create your account</h2><p>Start making a difference today.</p></div></div>{renderIdentityFields(false, true)}{renderPasswordInput('Create password', true)}{renderErrorMessage('signup')}<button className="auth-submit" type="submit" disabled={submitting !== null}>{submitting === 'signup' ? <span className="auth-spinner" /> : 'Create Account'}</button><p className="auth-switch">Already have an account? <button type="button" onClick={() => selectUserView('signin')}>Sign in</button></p></div></form>
        <form className="auth-form auth-signin-form" onSubmit={event => handleSubmit(event, 'signin')} noValidate aria-hidden={activeView !== 'signin'}><div className="auth-form-content"><div className="auth-heading"><span className="auth-icon"><Smartphone size={20} /></span><div><h2>Welcome back</h2><p>Sign in to continue to CivicSense.</p></div></div>{renderIdentityFields()}{renderPasswordInput('Password')}<button type="button" className="auth-text-action">Forgot password?</button>{renderErrorMessage('signin')}<button className="auth-submit" type="submit" disabled={submitting !== null}>{submitting === 'signin' ? <span className="auth-spinner" /> : 'Sign In'}</button>{import.meta.env.DEV && <button type="button" className="auth-demo-temp" onClick={fillTemporaryDemoCredentials}>Temporary: fill demo credentials</button>}<p className="auth-switch">New to CivicSense? <button type="button" onClick={() => selectUserView('signup')}>Create an account</button></p><p className="auth-admin-trigger">Staff &amp; Operations Login — Manager / Worker? <button type="button" onClick={selectAdmin}>Click here to enter</button></p></div></form>
        <form className="auth-form auth-admin-form" onSubmit={event => handleSubmit(event, 'admin')} noValidate aria-hidden={activeView !== 'admin'}><div className="auth-form-content"><span className="auth-admin-badge"><LockKeyhole size={14} /> STAFF &amp; OPERATIONS</span><div className="auth-heading"><span className="auth-icon"><ShieldCheck size={20} /></span><div><h2>Staff &amp; Operations Login</h2><p>Manager / Worker — one secure entry point.</p></div></div>{renderIdentityFields(true)}{renderPasswordInput('Staff password')}{renderErrorMessage('admin')}<button className="auth-submit" type="submit" disabled={submitting !== null}>{submitting === 'admin' ? <span className="auth-spinner" /> : 'Enter Operations Portal'}</button>{import.meta.env.DEV && <button type="button" className="auth-demo-temp" onClick={fillTemporaryAdminCredentials}>Temporary: fill admin demo</button>}{import.meta.env.DEV && <button type="button" className="auth-demo-temp" onClick={fillTemporaryWorkerCredentials}>Temporary: fill worker demo</button>}<button type="button" className="auth-admin-link" onClick={() => selectUserView('signin')}>← Back to Citizen Login</button></div></form>
      </div>
      <aside className="auth-brand-panel" aria-hidden="true">
        <div className="auth-brand-flipper">
          <div className="auth-brand-face auth-brand-front">
            <div className="auth-brand-copy auth-brand-signin"><BrandCopy title="Your city, in your hands." text="Report issues, follow progress, and improve your community." /></div>
            <div className="auth-brand-copy auth-brand-signup"><BrandCopy title="Join CivicSense today." text="Your voice helps build a cleaner, safer city." /></div>
            <div className="auth-brand-shape shape-one" /><div className="auth-brand-shape shape-two" />
          </div>
          <div className="auth-brand-face auth-brand-back">
            <div className="auth-brand-copy auth-brand-admin"><BrandCopy admin title="Lead with clarity." text="Managers and workers — one secure operations command center." /></div>
            <div className="auth-brand-shape shape-one" /><div className="auth-brand-shape shape-two" />
          </div>
        </div>
        <div className="auth-color-wave" />
      </aside>
    </section>
  </main>;
}

function BrandCopy({ title, text, admin = false }: { title: string; text: string; admin?: boolean }) {
  return <><div className="auth-brand-mark">{admin ? <LockKeyhole size={25} /> : <ShieldCheck size={25} />}</div><p className="auth-kicker">{admin ? 'Staff & Operations' : 'CivicSense'}</p><h1>{title}</h1><p>{text}</p></>;
}
