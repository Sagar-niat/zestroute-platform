import React from 'react';
import type { Profile } from '@zestroute/shared';
import { Badge, Button, Card, StatCard, useToast } from '@zestroute/ui';
import { Award, Crown, Gift, Wallet } from 'lucide-react';
import { customerService, usePlatformSnapshot } from '../services/customerApi';

export const WalletRewardsPage: React.FC<{ profile: Profile }> = ({ profile }) => {
  const db = usePlatformSnapshot();
  const { pushToast } = useToast();

  const myTx = db.transactions.filter((t) => t.user_id === profile.id);
  const activePass = db.subscriptions.find((s) => s.user_id === profile.id && s.status === 'active');

  const handleSubscribe = async (plan: 'zestpass_monthly' | 'zestpass_quarterly' | 'zestpass_annual') => {
    await customerService.subscribeZestPass(profile.id, plan);
    pushToast('ZestPass activated! Free delivery unlocked on orders above Rs.149.');
  };

  return (
    <div className="space-y-6 pb-24">
      <h1 className="text-2xl font-extrabold tracking-tight">Wallet, Rewards & ZestPass</h1>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard label="ZestWallet Balance" value={`Rs.${profile.wallet_balance.toFixed(2)}`} icon={<Wallet className="size-4 text-[var(--zr-brand)]" />} />
        <StatCard label="Reward Points" value={profile.reward_points} hint="Earned on every delivered order" icon={<Award className="size-4 text-amber-500" />} />
        <StatCard label="Your Referral Code" value={profile.referral_code} hint="Friends get Rs.50 bonus on signup" icon={<Gift className="size-4 text-emerald-600" />} />
      </div>

      {/* ZestPass Membership */}
      <Card className="p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Crown className="size-5 text-amber-500" />
            <h2 className="text-lg font-extrabold">ZestPass Membership</h2>
          </div>
          {activePass && <Badge tone="success">Active: {activePass.plan_name}</Badge>}
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[
            { code: 'zestpass_monthly' as const, name: 'Monthly Pass', price: 99, desc: 'Free delivery above Rs.149 for 30 days' },
            { code: 'zestpass_quarterly' as const, name: 'Quarterly Pass', price: 249, desc: 'Free delivery + priority support for 90 days' },
            { code: 'zestpass_annual' as const, name: 'Annual Pass', price: 799, desc: 'Best value for frequent foodies (365 days)' },
          ].map((p) => (
            <Card key={p.code} className="p-4 flex flex-col justify-between gap-3 bg-[var(--zr-surface-muted)]">
              <div>
                <h3 className="font-bold">{p.name}</h3>
                <p className="text-2xl font-extrabold tabular-nums mt-1">Rs.{p.price}</p>
                <p className="text-xs text-[var(--zr-text-muted)] mt-1">{p.desc}</p>
              </div>
              <Button size="sm" onClick={() => void handleSubscribe(p.code)} disabled={activePass?.plan_code === p.code}>
                {activePass?.plan_code === p.code ? 'Current Plan' : 'Activate Plan'}
              </Button>
            </Card>
          ))}
        </div>
      </Card>

      {/* Wallet Ledger */}
      <Card className="p-5 space-y-3">
        <h2 className="text-base font-extrabold">Wallet & Payment Transactions</h2>
        {myTx.length === 0 ? (
          <p className="text-sm text-[var(--zr-text-muted)]">No wallet transactions recorded yet.</p>
        ) : (
          <div className="divide-y divide-[var(--zr-border)]">
            {myTx.map((tx) => (
              <div key={tx.id} className="py-2.5 flex items-center justify-between text-sm">
                <div>
                  <p className="font-semibold">{tx.description}</p>
                  <p className="text-xs text-[var(--zr-text-muted)]">{new Date(tx.created_at).toLocaleString()}</p>
                </div>
                <span className={`font-extrabold tabular-nums ${tx.direction === 'credit' ? 'text-emerald-600' : 'text-red-600'}`}>
                  {tx.direction === 'credit' ? '+' : '-'}Rs.{tx.amount.toFixed(2)}
                </span>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
};
