import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useGym } from '../context/GymContext';
import { FiActivity, FiMail, FiLock } from 'react-icons/fi';
import { FcGoogle } from 'react-icons/fc';
import './LoginPage.css';

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [showRecovery, setShowRecovery] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');

  const { user, login, loginWithGoogle, sendPasswordReset } = useAuth();
  const { gym } = useGym();
  const navigate = useNavigate();

  useEffect(() => {
    if (user) {
      if (user.role === 'superuser') navigate('/superuser', { replace: true });
      else if (user.role === 'owner' || user.role === 'admin') navigate('/admin', { replace: true });
      else navigate('/', { replace: true });
    }
  }, [user, navigate]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await login(email.trim(), password);
    } catch (err) {
      console.error('[LoginPage] Sign-in error:', err.code, err.message);
      const code = err.code || '';
      if (
        code === 'auth/user-not-found' ||
        code === 'auth/wrong-password' ||
        code === 'auth/invalid-credential' ||
        code === 'auth/invalid-login-credentials'
      ) {
        setError('Invalid email or password');
      } else if (code === 'auth/invalid-email') {
        setError('Invalid email address');
      } else if (code === 'auth/too-many-requests') {
        setError('Too many attempts. Please try again later.');
      } else {
        setError(`Sign in failed: ${code || err.message}`);
      }
    } finally {
      setLoading(false);
    }
  };

  const handlePasswordReset = async (e) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    if (!email.trim()) {
      setError('Please enter your email address first.');
      return;
    }
    setLoading(true);
    try {
      console.log('[LoginPage] Requesting password reset for:', email.trim());
      await sendPasswordReset(email);
      console.log('[LoginPage] ✅ Password reset request completed successfully');
      setSuccessMsg(
        'Password reset email sent! Check your inbox (and spam/junk folder). ' +
        'The email is from noreply@power-gym-app-c10b3.firebaseapp.com'
      );
    } catch (err) {
      console.error('[LoginPage] Reset password error:', err.code, err.message);
      const code = err.code || '';
      if (code === 'auth/user-not-found') {
        setError('No account found with this email address.');
      } else if (code === 'auth/invalid-email') {
        setError('Please enter a valid email address.');
      } else if (code === 'auth/too-many-requests') {
        setError('Too many attempts. Please wait a few minutes before trying again.');
      } else {
        setError(`Failed to send reset email: ${code || err.message}`);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError('');
    setLoading(true);
    try {
      await loginWithGoogle();
    } catch (err) {
      if (err.code !== 'auth/popup-closed-by-user') {
        setError('Google sign-in failed. Please try again.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-page">
      <div className="page-container">
        <div className="login-card glass-card">
          {/* Logo */}
          <div className="login-logo">
            <FiActivity className="login-logo-icon" />
            <h1>Power Gym</h1>
            <p className="login-subtitle">
              {showRecovery ? 'Recover Password' : 'Welcome back'}
            </p>
          </div>

          {showRecovery ? (
            /* Recovery Form */
            <form onSubmit={handlePasswordReset} className="login-form" noValidate>
              <div className="input-wrapper">
                <FiMail className="input-icon" />
                <input
                  type="email"
                  id="recovery-email"
                  name="email"
                  className="form-input"
                  placeholder="Email address"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  autoComplete="email"
                />
              </div>

              {error && <div className="error-msg">{error}</div>}
              {successMsg && <div className="success-msg">{successMsg}</div>}

              <button type="submit" className="gradient-btn" disabled={loading}>
                {loading ? '...' : 'Send Recovery Link'}
              </button>

              <button
                type="button"
                className="back-to-login-btn"
                onClick={() => {
                  setShowRecovery(false);
                  setError('');
                  setSuccessMsg('');
                }}
              >
                Back to Sign In
              </button>
            </form>
          ) : (
            /* Login Form */
            <form onSubmit={handleSubmit} className="login-form" noValidate>
              <div className="input-wrapper">
                <FiMail className="input-icon" />
                <input
                  type="email"
                  id="email"
                  name="email"
                  className="form-input"
                  placeholder="Email address"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  autoComplete="email"
                />
              </div>
              <div className="input-wrapper">
                <FiLock className="input-icon" />
                <input
                  type="password"
                  id="password"
                  name="password"
                  className="form-input"
                  placeholder="Password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  autoComplete="current-password"
                />
              </div>

              <button
                type="button"
                className="forgot-btn"
                onClick={() => {
                  setShowRecovery(true);
                  setError('');
                  setSuccessMsg('');
                }}
              >
                Forgot Password?
              </button>

              {error && <div className="error-msg">{error}</div>}

              <button type="submit" className="gradient-btn" disabled={loading}>
                {loading ? '...' : 'Sign In'}
              </button>
            </form>
          )}

          {!showRecovery && (
            <>
              <div className="divider">or</div>

              <button className="google-btn" onClick={handleGoogleSignIn} disabled={loading}>
                <FcGoogle className="google-icon" />
                Continue with Google
              </button>
            </>
          )}

          <p className="login-footer-text">
            Contact your gym administrator to get access.
          </p>
        </div>
      </div>
    </div>
  );
}
