import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { LoginSchema, RegisterSchema, RestaurantOnboardingSchema, type Profile } from '@zestroute/shared';
import { Button, Card, useToast } from '@zestroute/ui';
import { ChefHat, FileCheck2 } from 'lucide-react';
import { restaurantService } from '../services/restaurantApi';

export const RestaurantAuthPage: React.FC<{ onAuthenticated: () => Promise<void> }> = ({ onAuthenticated }) => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('+919876543220');
  const [email, setEmail] = useState('owner@zestroute.in');
  const [password, setPassword] = useState('ZestOwner#2026');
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
        const session = await restaurantService.signIn(parsed.data.email, parsed.data.password);
        if (
          restaurantService.isLocalMode &&
          !session.roles.includes('restaurant_owner') &&
          !session.roles.includes('restaurant_staff') &&
          !session.roles.includes('super_admin')
        ) {
          await restaurantService.signOut();
          throw new Error('This account does not have Restaurant Owner or Staff permissions.');
        }
        pushToast('Signed in to Restaurant Partner Portal');
      } else {
        const parsed = RegisterSchema.safeParse({ full_name: fullName, email, phone, password });
        if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? 'Invalid registration details');
        await restaurantService.register({ ...parsed.data, requested_portal: 'restaurant_owner' });
        pushToast('Partner account created! Complete restaurant KYC next.');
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
            <ChefHat className="size-6" />
          </div>
          <div>
            <h1 className="text-xl font-extrabold">ZestRoute Kitchen Partner</h1>
            <p className="text-xs text-[var(--zr-text-muted)]">Manage live orders, menus, and payouts</p>
          </div>
        </div>

        <div className="grid grid-cols-2 p-1 rounded-xl bg-[var(--zr-surface-muted)] border border-[var(--zr-border)]">
          <button type="button" onClick={() => setMode('login')} className={`py-2 rounded-lg text-sm font-semibold cursor-pointer ${mode === 'login' ? 'bg-[var(--zr-surface)] shadow-xs' : 'text-[var(--zr-text-muted)]'}`}>Sign In</button>
          <button type="button" onClick={() => setMode('register')} className={`py-2 rounded-lg text-sm font-semibold cursor-pointer ${mode === 'register' ? 'bg-[var(--zr-surface)] shadow-xs' : 'text-[var(--zr-text-muted)]'}`}>Partner Signup</button>
        </div>

        {error && <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-sm text-red-600">{error}</div>}

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'register' && (
            <>
              <input type="text" required placeholder="Owner Full Name" value={fullName} onChange={(e) => setFullName(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--zr-border)] bg-[var(--zr-surface)] text-sm" />
              <input type="tel" required placeholder="+919876543220" value={phone} onChange={(e) => setPhone(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--zr-border)] bg-[var(--zr-surface)] text-sm" />
            </>
          )}
          <div>
            <label className="block text-xs font-semibold mb-1.5">Partner Email</label>
            <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--zr-border)] bg-[var(--zr-surface)] text-sm" />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1.5">Password</label>
            <input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--zr-border)] bg-[var(--zr-surface)] text-sm" />
          </div>
          <Button type="submit" loading={loading} className="w-full" size="lg">{mode === 'login' ? 'Sign In to Kitchen Portal' : 'Create Partner Account'}</Button>
        </form>

        <div className="p-3.5 rounded-xl bg-[var(--zr-surface-muted)] text-xs text-[var(--zr-text-muted)] space-y-1">
          <p className="font-bold text-[var(--zr-text)]">Restaurant Owner Account (Live & Local)</p>
          <p>Email: <code>owner@zestroute.in</code> · Password: <code>ZestOwner#2026</code></p>
        </div>
      </Card>
    </div>
  );
};

export const RestaurantOnboardingPage: React.FC<{ profile: Profile; onCreated: () => void }> = ({ profile, onCreated }) => {
  const { pushToast } = useToast();
  const [form, setForm] = useState({
    name: '',
    description: '',
    cuisinesText: 'North Indian, Biryani',
    phone: profile.phone ?? '+919876543220',
    email: profile.email ?? 'kitchen@example.in',
    address_line1: '',
    city: 'Bengaluru',
    state: 'Karnataka',
    postal_code: '560038',
    latitude: 12.9716,
    longitude: 77.6412,
    fssai_license_number: '',
    pan_number: '',
    gst_number: '',
    bank_account_holder: profile.full_name,
    bank_account_number_last4: '',
    bank_ifsc: '',
    is_pure_veg: false,
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = RestaurantOnboardingSchema.safeParse({
      ...form,
      cuisines: form.cuisinesText.split(',').map((s) => s.trim()).filter(Boolean),
    });
    if (!parsed.success) {
      pushToast(parsed.error.issues[0]?.message ?? 'Please check KYC fields', 'error');
      return;
    }
    await restaurantService.registerRestaurant(profile.id, {
      ...parsed.data,
      gst_number: parsed.data.gst_number || null,
    });
    pushToast('Restaurant application submitted for Admin verification!');
    onCreated();
  };

  return (
    <Card className="max-w-3xl mx-auto p-6 space-y-5">
      <div className="flex items-center gap-3">
        <FileCheck2 className="size-6 text-[var(--zr-brand)]" />
        <div>
          <h1 className="text-xl font-extrabold">Register New Restaurant</h1>
          <p className="text-xs text-[var(--zr-text-muted)]">Submit FSSAI, PAN/GST & bank settlement details for Admin approval</p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <input required placeholder="Restaurant Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="px-3.5 py-2.5 rounded-xl border border-[var(--zr-border)] bg-[var(--zr-surface)] text-sm" />
        <input required placeholder="Cuisines (comma separated)" value={form.cuisinesText} onChange={(e) => setForm({ ...form, cuisinesText: e.target.value })} className="px-3.5 py-2.5 rounded-xl border border-[var(--zr-border)] bg-[var(--zr-surface)] text-sm" />
        <input required placeholder="Street Address" value={form.address_line1} onChange={(e) => setForm({ ...form, address_line1: e.target.value })} className="sm:col-span-2 px-3.5 py-2.5 rounded-xl border border-[var(--zr-border)] bg-[var(--zr-surface)] text-sm" />
        <input required placeholder="14-digit FSSAI License" value={form.fssai_license_number} onChange={(e) => setForm({ ...form, fssai_license_number: e.target.value })} className="px-3.5 py-2.5 rounded-xl border border-[var(--zr-border)] bg-[var(--zr-surface)] text-sm" />
        <input required placeholder="PAN (e.g. ABCDE1234F)" value={form.pan_number} onChange={(e) => setForm({ ...form, pan_number: e.target.value.toUpperCase() })} className="px-3.5 py-2.5 rounded-xl border border-[var(--zr-border)] bg-[var(--zr-surface)] text-sm" />
        <input placeholder="GSTIN (Optional)" value={form.gst_number} onChange={(e) => setForm({ ...form, gst_number: e.target.value.toUpperCase() })} className="px-3.5 py-2.5 rounded-xl border border-[var(--zr-border)] bg-[var(--zr-surface)] text-sm" />
        <input required placeholder="Bank IFSC (e.g. HDFC0000123)" value={form.bank_ifsc} onChange={(e) => setForm({ ...form, bank_ifsc: e.target.value.toUpperCase() })} className="px-3.5 py-2.5 rounded-xl border border-[var(--zr-border)] bg-[var(--zr-surface)] text-sm" />
        <input required placeholder="Account Last 4 Digits" value={form.bank_account_number_last4} onChange={(e) => setForm({ ...form, bank_account_number_last4: e.target.value })} className="px-3.5 py-2.5 rounded-xl border border-[var(--zr-border)] bg-[var(--zr-surface)] text-sm" />
        <textarea required rows={2} placeholder="Short restaurant description" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="sm:col-span-2 px-3.5 py-2.5 rounded-xl border border-[var(--zr-border)] bg-[var(--zr-surface)] text-sm" />
        <Button type="submit" className="sm:col-span-2">Submit Application for Verification</Button>
      </form>
    </Card>
  );
};
