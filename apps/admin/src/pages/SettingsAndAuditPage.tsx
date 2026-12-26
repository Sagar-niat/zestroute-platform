import React, { useState } from 'react';
import type { PlatformSettingsMap, Profile } from '@zestroute/shared';
import { Badge, Button, Card, DataTable, useToast } from '@zestroute/ui';
import { adminService, useAdminSnapshot } from '../services/adminApi';

export const SettingsAndAuditPage: React.FC<{ admin: Profile }> = ({ admin }) => {
  const db = useAdminSnapshot();
  const { pushToast } = useToast();
  const [draft, setDraft] = useState<PlatformSettingsMap>(() => structuredClone(db.settings));

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await adminService.updatePlatformSettings(draft, admin.id);
    pushToast('Platform settings saved & audited!');
  };

  return (
    <div className="space-y-8">
      <h1 className="text-2xl font-extrabold">Platform Settings & Security Audit</h1>

      <form onSubmit={handleSave} className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Card className="p-5 space-y-3">
          <h2 className="font-bold text-base">Delivery & Radius Rules</h2>
          <label className="block text-xs font-semibold">
            Base Delivery Fee (Rs.)
            <input
              type="number"
              value={draft.delivery_fee_rules.base_fee}
              onChange={(e) => setDraft({ ...draft, delivery_fee_rules: { ...draft.delivery_fee_rules, base_fee: Number(e.target.value) } })}
              className="mt-1 w-full px-3 py-2 rounded-xl border border-[var(--zr-border)] bg-[var(--zr-surface)] text-sm"
            />
          </label>
          <label className="block text-xs font-semibold">
            Max Delivery Radius (km)
            <input
              type="number"
              value={draft.delivery_fee_rules.max_delivery_radius_km}
              onChange={(e) => setDraft({ ...draft, delivery_fee_rules: { ...draft.delivery_fee_rules, max_delivery_radius_km: Number(e.target.value) } })}
              className="mt-1 w-full px-3 py-2 rounded-xl border border-[var(--zr-border)] bg-[var(--zr-surface)] text-sm"
            />
          </label>
          <label className="block text-xs font-semibold">
            Free Delivery Threshold (Rs.)
            <input
              type="number"
              value={draft.delivery_fee_rules.free_delivery_above}
              onChange={(e) => setDraft({ ...draft, delivery_fee_rules: { ...draft.delivery_fee_rules, free_delivery_above: Number(e.target.value) } })}
              className="mt-1 w-full px-3 py-2 rounded-xl border border-[var(--zr-border)] bg-[var(--zr-surface)] text-sm"
            />
          </label>
        </Card>

        <Card className="p-5 space-y-3">
          <h2 className="font-bold text-base">Commissions, Surge & Dispatch</h2>
          <label className="block text-xs font-semibold">
            Customer Platform Fee (Rs.)
            <input
              type="number"
              value={draft.platform_fees.customer_platform_fee}
              onChange={(e) => setDraft({ ...draft, platform_fees: { ...draft.platform_fees, customer_platform_fee: Number(e.target.value) } })}
              className="mt-1 w-full px-3 py-2 rounded-xl border border-[var(--zr-border)] bg-[var(--zr-surface)] text-sm"
            />
          </label>
          <label className="flex items-center gap-2 text-xs font-semibold pt-2">
            <input
              type="checkbox"
              checked={draft.platform_fees.surge_active}
              onChange={(e) => setDraft({ ...draft, platform_fees: { ...draft.platform_fees, surge_active: e.target.checked } })}
            />
            Activate Surge Pricing ({draft.platform_fees.surge_multiplier}x)
          </label>
          <label className="flex items-center gap-2 text-xs font-semibold">
            <input
              type="checkbox"
              checked={draft.dispatch_config.auto_dispatch_enabled}
              onChange={(e) => setDraft({ ...draft, dispatch_config: { ...draft.dispatch_config, auto_dispatch_enabled: e.target.checked } })}
            />
            Enable Automatic Smart Dispatch on Restaurant Acceptance
          </label>
          <Button type="submit" className="mt-2">Save Platform Configuration</Button>
        </Card>
      </form>

      <section className="space-y-3">
        <h2 className="text-lg font-extrabold">Immutable Admin Audit Logs ({db.audit_logs.length})</h2>
        <DataTable
          caption="Audit Logs"
          rows={db.audit_logs}
          rowKey={(r) => r.id}
          columns={[
            { key: 'time', header: 'Timestamp', render: (r) => <span className="text-xs">{new Date(r.created_at).toLocaleString()}</span> },
            { key: 'action', header: 'Action', render: (r) => <Badge tone="info">{r.action}</Badge> },
            { key: 'entity', header: 'Target', render: (r) => <span className="text-xs font-mono">{r.entity_type}:{r.entity_id.slice(0, 8)}</span> },
          ]}
          emptyState={<Card className="p-6 text-sm text-[var(--zr-text-muted)]">Administrative actions are recorded here immutably.</Card>}
        />
      </section>
    </div>
  );
};
