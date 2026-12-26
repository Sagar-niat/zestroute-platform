import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { LoginSchema, PartnerOnboardingSchema, RegisterSchema, type Profile } from '@zestroute/shared';
import { Button, Card, useToast } from '@zestroute/ui';
import { Bike, ShieldCheck } from 'lucide-react';
import { deliveryService } from '../services/deliveryApi';

export const DeliveryAuthPage: React.FC<{ onAuthenticated: () => Promise<void> }> = ({ onAuthenticated }) => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('+919876543230');
  const [email, setEmail] = useState('partner@zestroute.in');
  const [password, setPassword] = useState('ZestPartner#2026');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const { pushToast } = useToast();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      if (mode === 'login') {
        const parsed = LoginSchema.safeParse({ email, password });
        if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? 'Invalid credentials');
        const session = await deliveryService.signIn(parsed.data.email, parsed.data.password);
        if (
          deliveryService.isLocalMode &&
          !session.roles.includes('delivery_partner') &&
          !session.roles.includes('super_admin')
        ) {
          await deliveryService.signOut();
          throw new Error('This account is not registered as a Delivery Partner.');
        }
        pushToast('Signed in to ZestRoute Rider');
      } else {
        const parsed = RegisterSchema.safeParse({ full_name: fullName, email, phone, password });
        if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? 'Invalid registration details');
        await deliveryService.register({ ...parsed.data, requested_portal: 'delivery_partner' });
        pushToast('Rider account created! Complete KYC onboarding next.');
      }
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
            <Bike className="size-6" />
          </div>
          <div>
            <h1 className="text-xl font-extrabold">ZestRoute Rider</h1>
            <p className="text-xs text-[var(--zr-text-muted)]">Accept deliveries, navigate & earn daily</p>
          </div>
        </div>

        <div className="grid grid-cols-2 p-1 rounded-xl bg-[var(--zr-surface-muted)] border border-[var(--zr-border)]">
          <button type="button" onClick={() => setMode('login')} className={`py-2 rounded-lg text-sm font-semibold cursor-pointer ${mode === 'login' ? 'bg-[var(--zr-surface)] shadow-xs' : 'text-[var(--zr-text-muted)]'}`}>Sign In</button>
          <button type="button" onClick={() => setMode('register')} className={`py-2 rounded-lg text-sm font-semibold cursor-pointer ${mode === 'register' ? 'bg-[var(--zr-surface)] shadow-xs' : 'text-[var(--zr-text-muted)]'}`}>Rider Signup</button>
        </div>

        {error && <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-sm text-red-600">{error}</div>}

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'register' && (
            <>
              <input type="text" required placeholder="Full Name" value={fullName} onChange={(e) => setFullName(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--zr-border)] bg-[var(--zr-surface)] text-sm" />
              <input type="tel" required placeholder="+919876543230" value={phone} onChange={(e) => setPhone(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--zr-border)] bg-[var(--zr-surface)] text-sm" />
            </>
          )}
          <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--zr-border)] bg-[var(--zr-surface)] text-sm" placeholder="Partner Email" />
          <input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--zr-border)] bg-[var(--zr-surface)] text-sm" placeholder="Password" />
          <Button type="submit" loading={loading} className="w-full" size="lg">{mode === 'login' ? 'Sign In' : 'Create Rider Account'}</Button>
        </form>

        <div className="p-3.5 rounded-xl bg-[var(--zr-surface-muted)] text-xs text-[var(--zr-text-muted)] space-y-1">
          <p className="font-bold text-[var(--zr-text)]">Delivery Partner Account (Live & Local)</p>
          <p>Email: <code>partner@zestroute.in</code> · Password: <code>ZestPartner#2026</code></p>
        </div>
      </Card>
    </div>
  );
};

export const PartnerOnboardingPage: React.FC<{ profile: Profile }> = ({ profile }) => {
  const { pushToast } = useToast();
  const [form, setForm] = useState({
    vehicle_type: 'ev_bike' as const,
    vehicle_number: '',
    driving_license_number: '',
    bank_account_holder: profile.full_name,
    bank_account_number_last4: '',
    bank_ifsc: '',
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = PartnerOnboardingSchema.safeParse(form);
    if (!parsed.success) {
      pushToast(parsed.error.issues[0]?.message ?? 'Invalid KYC fields', 'error');
      return;
    }
    await deliveryService.registerPartner(profile.id, profile.full_name, profile.phone ?? '', parsed.data);
    pushToast('Partner KYC submitted! Awaiting Admin verification.');
  };

  return (
    <Card className="max-w-lg mx-auto p-6 space-y-4">
      <div className="flex items-center gap-2.5">
        <ShieldCheck className="size-6 text-[var(--zr-brand)]" />
        <div>
          <h1 className="text-lg font-extrabold">Complete Rider KYC</h1>
          <p className="text-xs text-[var(--zr-text-muted)]">Upload driving license, vehicle RC & payout bank details</p>
        </div>
      </div>
      <form onSubmit={handleSubmit} className="space-y-3">
        <select value={form.vehicle_type} onChange={(e) => setForm({ ...form, vehicle_type: e.target.value as typeof form.vehicle_type })} className="w-full px-3 py-2.5 rounded-xl border border-[var(--zr-border)] bg-[var(--zr-surface)] text-sm">
          <option value="ev_bike">Electric Scooter / EV Bike</option>
          <option value="motorcycle">Motorcycle</option>
          <option value="scooter">Petrol Scooter</option>
          <option value="bicycle">Bicycle</option>
        </select>
        <input required placeholder="Vehicle Registration (e.g. KA-03-EV-4821)" value={form.vehicle_number} onChange={(e) => setForm({ ...form, vehicle_number: e.target.value.toUpperCase() })} className="w-full px-3 py-2.5 rounded-xl border border-[var(--zr-border)] bg-[var(--zr-surface)] text-sm" />
        <input required placeholder="Driving License Number" value={form.driving_license_number} onChange={(e) => setForm({ ...form, driving_license_number: e.target.value.toUpperCase() })} className="w-full px-3 py-2.5 rounded-xl border border-[var(--zr-border)] bg-[var(--zr-surface)] text-sm" />
        <input required placeholder="Bank IFSC" value={form.bank_ifsc} onChange={(e) => setForm({ ...form, bank_ifsc: e.target.value.toUpperCase() })} className="w-full px-3 py-2.5 rounded-xl border border-[var(--zr-border)] bg-[var(--zr-surface)] text-sm" />
        <input required placeholder="Account Last 4 Digits" value={form.bank_account_number_last4} onChange={(e) => setForm({ ...form, bank_account_number_last4: e.target.value })} className="w-full px-3 py-2.5 rounded-xl border border-[var(--zr-border)] bg-[var(--zr-surface)] text-sm" />
        <Button type="submit" className="w-full" size="lg">Submit Verification</Button>
      </form>
    </Card>
  );
};
