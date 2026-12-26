import React, { useState } from 'react';
import { CouponSchema, type Profile } from '@zestroute/shared';
import { Badge, Button, Card, DataTable, useToast } from '@zestroute/ui';
import { adminService, useAdminSnapshot } from '../services/adminApi';

export const FinanceMarketingPage: React.FC<{ admin: Profile }> = ({ admin }) => {
  const db = useAdminSnapshot();
  const { pushToast } = useToast();
  const [couponCode, setCouponCode] = useState('');
  const [couponTitle, setCouponTitle] = useState('');
  const [discountValue, setDiscountValue] = useState(50);
  const [bannerTitle, setBannerTitle] = useState('');
  const [bannerImg, setBannerImg] = useState('https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=1200&q=80');

  const handleRunSettlements = async () => {
    await adminService.runSettlementBatch(admin.id);
    pushToast('Restaurant settlements & partner payouts generated!');
  };

  const handleCreateCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = CouponSchema.safeParse({
      code: couponCode,
      title: couponTitle,
      discount_type: 'flat',
      discount_value: Number(discountValue),
      min_order_amount: 199,
      first_order_only: false,
      valid_until: new Date(Date.now() + 90 * 86400000).toISOString(),
    });
    if (!parsed.success) {
      pushToast(parsed.error.issues[0]?.message ?? 'Invalid coupon', 'error');
      return;
    }
    await adminService.createCoupon({
      ...parsed.data,
      description: parsed.data.description ?? null,
      max_discount: parsed.data.discount_value,
      restaurant_id: null,
      usage_limit_per_user: 5,
    }, admin.id);
    setCouponCode('');
    setCouponTitle('');
    pushToast(`Coupon ${parsed.data.code} published!`);
  };

  const handleCreateBanner = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bannerTitle.trim()) return;
    await adminService.createBanner({
      title: bannerTitle.trim(),
      subtitle: 'Limited-time ZestRoute exclusive offer',
      image_url: bannerImg,
      cta_text: 'Order Now',
      coupon_code: db.coupons[0]?.code ?? null,
    }, admin.id);
    setBannerTitle('');
    pushToast('Promotional banner published to Customer App!');
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-extrabold">Finance Ledger & Marketing</h1>
        <Button onClick={() => void handleRunSettlements()}>Run Settlement & Payout Batch</Button>
      </div>

      {/* Immutable Ledger */}
      <section className="space-y-3">
        <h2 className="text-lg font-extrabold">Immutable Transaction Ledger ({db.transactions.length})</h2>
        <DataTable
          caption="Transaction Ledger"
          rows={db.transactions}
          rowKey={(r) => r.id}
          columns={[
            { key: 'type', header: 'Type', render: (r) => <Badge tone="neutral">{r.tx_type}</Badge> },
            { key: 'desc', header: 'Description', render: (r) => <span className="text-xs">{r.description}</span> },
            { key: 'dir', header: 'Direction', render: (r) => <Badge tone={r.direction === 'credit' ? 'success' : 'warning'}>{r.direction}</Badge> },
            { key: 'amt', header: 'Amount', render: (r) => <span className="font-bold tabular-nums">Rs.{r.amount.toFixed(2)}</span> },
          ]}
          emptyState={<Card className="p-6 text-sm text-[var(--zr-text-muted)]">Ledger entries appear automatically when orders are paid, delivered, or refunded.</Card>}
        />
      </section>

      {/* Marketing Forms */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Card className="p-5 space-y-4">
          <h2 className="font-bold text-base">Create Promo Coupon</h2>
          <form onSubmit={handleCreateCoupon} className="space-y-3">
            <input required placeholder="Code (e.g. SAVE100)" value={couponCode} onChange={(e) => setCouponCode(e.target.value.toUpperCase())} className="w-full px-3 py-2 rounded-xl border border-[var(--zr-border)] bg-[var(--zr-surface)] text-sm" />
            <input required placeholder="Offer Title" value={couponTitle} onChange={(e) => setCouponTitle(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-[var(--zr-border)] bg-[var(--zr-surface)] text-sm" />
            <input type="number" required placeholder="Flat Discount Rs." value={discountValue} onChange={(e) => setDiscountValue(Number(e.target.value))} className="w-full px-3 py-2 rounded-xl border border-[var(--zr-border)] bg-[var(--zr-surface)] text-sm" />
            <Button type="submit">Publish Coupon</Button>
          </form>
        </Card>

        <Card className="p-5 space-y-4">
          <h2 className="font-bold text-base">Create Promotional Banner</h2>
          <form onSubmit={handleCreateBanner} className="space-y-3">
            <input required placeholder="Banner Headline" value={bannerTitle} onChange={(e) => setBannerTitle(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-[var(--zr-border)] bg-[var(--zr-surface)] text-sm" />
            <input required placeholder="Cover Image URL" value={bannerImg} onChange={(e) => setBannerImg(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-[var(--zr-border)] bg-[var(--zr-surface)] text-sm" />
            <Button type="submit">Publish Banner</Button>
          </form>
        </Card>
      </div>
    </div>
  );
};
