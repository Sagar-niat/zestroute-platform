import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { LoginSchema } from '@zestroute/shared';
import { Button, Card, useToast } from '@zestroute/ui';
import { Shield } from 'lucide-react';
import { adminService } from '../services/adminApi';

export const AdminAuthPage: React.FC<{ onAuthenticated: () => Promise<void> }> = ({ onAuthenticated }) => {
  const [email, setEmail] = useState('admin@zestroute.in');
  const [password, setPassword] = useState('ZestAdmin#2026');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const { pushToast } = useToast();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const parsed = LoginSchema.safeParse({ email, password });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Invalid credentials');
      return;
    }
    setLoading(true);
    try {
      const session = await adminService.signIn(parsed.data.email, parsed.data.password);
      if (!session.roles.includes('super_admin') && !session.roles.includes('admin')) {
        await adminService.signOut();
        throw new Error('Access denied: Super Admin or Admin role required.');
      }
      pushToast('Authenticated to ZestRoute HQ');
      await onAuthenticated();
      navigate('/');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign in failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-dvh flex items-center justify-center p-4 bg-[var(--zr-bg)]">
      <Card className="w-full max-w-md p-6 sm:p-8 space-y-6">
        <div className="flex items-center gap-3">
          <div className="size-11 rounded-2xl bg-[var(--zr-brand)] text-white flex items-center justify-center">
            <Shield className="size-6" />
          </div>
          <div>
            <h1 className="text-xl font-extrabold">ZestRoute Super Admin HQ</h1>
            <p className="text-xs text-[var(--zr-text-muted)]">Platform governance, dispatch, finance & audit</p>
          </div>
        </div>

        {error && <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-sm text-red-600">{error}</div>}

        <form onSubmit={handleSubmit} className="space-y-4">
          <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--zr-border)] bg-[var(--zr-surface)] text-sm" placeholder="Admin Email" />
          <input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--zr-border)] bg-[var(--zr-surface)] text-sm" placeholder="Password" />
          <Button type="submit" loading={loading} className="w-full" size="lg">Access Control Panel</Button>
        </form>

        <div className="p-3.5 rounded-xl bg-[var(--zr-surface-muted)] text-xs text-[var(--zr-text-muted)] space-y-1">
          <p className="font-bold text-[var(--zr-text)]">Super Admin Account (Live & Local)</p>
          <p>Email: <code>admin@zestroute.in</code> · Password: <code>ZestAdmin#2026</code></p>
        </div>
      </Card>
    </div>
  );
};
