import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { LoginSchema, RegisterSchema } from '@zestroute/shared';
import { Button, Card, useToast } from '@zestroute/ui';
import { Utensils, Sparkles, ShieldCheck } from 'lucide-react';
import { customerService } from '../services/customerApi';

export const AuthPage: React.FC<{ onAuthenticated: () => Promise<void> }> = ({ onAuthenticated }) => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('customer@zestroute.in');
  const [phone, setPhone] = useState('+919876543210');
  const [password, setPassword] = useState('ZestCustomer#2026');
  const [referralCode, setReferralCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const { pushToast } = useToast();
  const navigate = useNavigate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (mode === 'login') {
        const parsed = LoginSchema.safeParse({ email, password });
        if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? 'Invalid login input');
        await customerService.signIn(parsed.data.email, parsed.data.password);
        pushToast('Welcome back to ZestRoute!');
      } else {
        const parsed = RegisterSchema.safeParse({
          full_name: fullName,
          email,
          phone,
          password,
          referral_code: referralCode || undefined,
        });
        if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? 'Invalid registration input');
        await customerService.register({ ...parsed.data, requested_portal: 'customer' });
        pushToast('Account created! Welcome to ZestRoute.');
      }
      await onAuthenticated();
      navigate('/');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-dvh flex items-center justify-center p-4 bg-[var(--zr-bg)]">
      <Card className="w-full max-w-md p-6 sm:p-8 space-y-6">
        <div className="flex items-center gap-3">
          <div className="size-11 rounded-2xl bg-[var(--zr-brand)] text-white flex items-center justify-center shadow-md">
            <Utensils className="size-6" aria-hidden="true" />
          </div>
          <div>
            <h1 className="text-xl font-extrabold tracking-tight">ZestRoute</h1>
            <p className="text-xs text-[var(--zr-text-muted)]">Fresh neighborhood kitchens, delivered hot</p>
          </div>
        </div>

        <div className="grid grid-cols-2 p-1 rounded-xl bg-[var(--zr-surface-muted)] border border-[var(--zr-border)]">
          <button
            type="button"
            onClick={() => setMode('login')}
            className={`py-2 rounded-lg text-sm font-semibold cursor-pointer ${
              mode === 'login' ? 'bg-[var(--zr-surface)] shadow-xs' : 'text-[var(--zr-text-muted)]'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => setMode('register')}
            className={`py-2 rounded-lg text-sm font-semibold cursor-pointer ${
              mode === 'register' ? 'bg-[var(--zr-surface)] shadow-xs' : 'text-[var(--zr-text-muted)]'
            }`}
          >
            Create Account
          </button>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-sm text-red-600 dark:text-red-400">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'register' && (
            <>
              <div>
                <label className="block text-xs font-semibold mb-1.5">Full Name</label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Aarav Mehta"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--zr-border)] bg-[var(--zr-surface)] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1.5">Phone Number</label>
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+919876543210"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--zr-border)] bg-[var(--zr-surface)] text-sm"
                />
              </div>
            </>
          )}

          <div>
            <label className="block text-xs font-semibold mb-1.5">Email Address</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--zr-border)] bg-[var(--zr-surface)] text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1.5">Password</label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--zr-border)] bg-[var(--zr-surface)] text-sm"
            />
          </div>

          {mode === 'register' && (
            <div>
              <label className="block text-xs font-semibold mb-1.5">Referral Code (Optional)</label>
              <input
                type="text"
                value={referralCode}
                onChange={(e) => setReferralCode(e.target.value)}
                placeholder="e.g. AARAV50"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--zr-border)] bg-[var(--zr-surface)] text-sm uppercase"
              />
            </div>
          )}

          <Button type="submit" loading={submitting} className="w-full" size="lg">
            {mode === 'login' ? 'Sign In to ZestRoute' : 'Create Customer Account'}
          </Button>
        </form>

        <div className="p-3.5 rounded-xl bg-[var(--zr-surface-muted)] text-xs space-y-1.5">
          <div className="flex items-center gap-1.5 font-semibold">
            <Sparkles className="size-3.5 text-[var(--zr-brand)]" />
            <span>Seeded Verification Account (Local Mode)</span>
          </div>
          <p className="text-[var(--zr-text-muted)]">
            Email: <code>customer@zestroute.in</code> · Password: <code>ZestCustomer#2026</code>
          </p>
          <p className="text-[var(--zr-text-muted)] flex items-center gap-1 pt-1">
            <ShieldCheck className="size-3.5 text-emerald-600" />
            SMS OTP Auth activates automatically once Phase 6 SMS credentials are linked.
          </p>
        </div>
      </Card>
    </div>
  );
};
