import React, { useState } from 'react';
import type { OrderStatus, Profile } from '@zestroute/shared';
import { Badge, Button, Card, DataTable, Dialog, useToast } from '@zestroute/ui';
import { Send, Undo2, XCircle } from 'lucide-react';
import { adminService, useAdminSnapshot } from '../services/adminApi';

export const OrdersDispatchPage: React.FC<{ admin: Profile }> = ({ admin }) => {
  const db = useAdminSnapshot();
  const { pushToast } = useToast();
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [assignModalOrderId, setAssignModalOrderId] = useState<string | null>(null);
  const [selectedPartnerId, setSelectedPartnerId] = useState('');

  const filtered = db.orders.filter((o) => {
    if (statusFilter !== 'all' && o.status !== statusFilter) return false;
    if (search.trim() && !o.order_number.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });

  const handleAutoDispatch = async (orderId: string) => {
    const res = await adminService.dispatchOrder(orderId);
    if (res.dispatched) pushToast('Smart Dispatch sent offer to best ranked nearby partner');
    else pushToast('Unassigned Alert: No online partner available in radius', 'error');
  };

  const handleManualAssign = async () => {
    if (!assignModalOrderId || !selectedPartnerId) return;
    await adminService.dispatchOrder(assignModalOrderId, selectedPartnerId);
    pushToast('Manual assignment sent to partner');
    setAssignModalOrderId(null);
  };

  const handleRefund = async (orderId: string, amount: number) => {
    try {
      await adminService.processRefund({
        order_id: orderId,
        amount,
        reason: 'Super Admin approved refund',
        admin_id: admin.id,
      });
      pushToast(`Refund of Rs.${amount.toFixed(2)} processed & logged`);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Refund failed', 'error');
    }
  };

  const handleAdminCancel = async (orderId: string) => {
    await adminService.updateOrderStatus({
      order_id: orderId,
      to_status: 'cancelled',
      actor_id: admin.id,
      actor_role: 'super_admin',
      reason: 'Cancelled by Super Admin',
    });
    pushToast('Order cancelled with audit entry');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-extrabold">Orders & Smart Dispatch</h1>
        <div className="flex gap-2">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search Order ID (ZR-...)"
            className="px-3.5 py-2 rounded-xl border border-[var(--zr-border)] bg-[var(--zr-surface)] text-sm"
          />
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border border-[var(--zr-border)] bg-[var(--zr-surface)] text-sm"
          >
            <option value="all">All Statuses</option>
            {(['pending_payment', 'payment_failed', 'placed', 'accepted', 'preparing', 'ready_for_pickup', 'picked_up', 'out_for_delivery', 'delivered', 'cancelled', 'refunded'] as OrderStatus[]).map((st) => (
              <option key={st} value={st}>{st}</option>
            ))}
          </select>
        </div>
      </div>

      <DataTable
        caption="Platform Orders"
        rows={filtered}
        rowKey={(r) => r.id}
        columns={[
          {
            key: 'id',
            header: 'Order',
            render: (r) => (
              <div>
                <p className="font-bold font-mono text-xs">{r.order_number}</p>
                <p className="text-xs text-[var(--zr-text-muted)]">{r.restaurant_name}</p>
              </div>
            ),
          },
          { key: 'total', header: 'Total', render: (r) => <span className="font-bold tabular-nums">Rs.{r.total_amount.toFixed(2)}</span> },
          {
            key: 'partner',
            header: 'Partner',
            render: (r) => {
              const p = db.delivery_partners.find((dp) => dp.id === r.delivery_partner_id);
              return <span className="text-xs">{p ? p.full_name : 'Unassigned'}</span>;
            },
          },
          { key: 'status', header: 'Status', render: (r) => <Badge tone="brand">{r.status}</Badge> },
          {
            key: 'actions',
            header: 'Actions',
            render: (r) => (
              <div className="flex flex-wrap gap-1.5">
                {['accepted', 'preparing', 'ready_for_pickup'].includes(r.status) && !r.delivery_partner_id && (
                  <>
                    <Button size="sm" variant="secondary" onClick={() => void handleAutoDispatch(r.id)}>
                      <Send className="size-3" /> Auto Dispatch
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setAssignModalOrderId(r.id);
                        setSelectedPartnerId(db.delivery_partners[0]?.id ?? '');
                      }}
                    >
                      Manual
                    </Button>
                  </>
                )}
                {['placed', 'accepted', 'preparing'].includes(r.status) && (
                  <Button size="sm" variant="danger" onClick={() => void handleAdminCancel(r.id)}>
                    <XCircle className="size-3" /> Cancel
                  </Button>
                )}
                {r.is_paid && !['refunded'].includes(r.status) && (
                  <Button size="sm" variant="outline" onClick={() => void handleRefund(r.id, r.total_amount)}>
                    <Undo2 className="size-3" /> Refund
                  </Button>
                )}
              </div>
            ),
          },
        ]}
        emptyState={<Card className="p-8 text-center text-sm text-[var(--zr-text-muted)]">No orders match the current filter.</Card>}
      />

      {/* Assignment History */}
      <Card className="p-5 space-y-3">
        <h2 className="font-bold text-base">Dispatch Assignment Audit Log ({db.delivery_assignments.length})</h2>
        {db.delivery_assignments.length === 0 ? (
          <p className="text-xs text-[var(--zr-text-muted)]">No dispatch offers triggered yet.</p>
        ) : (
          <div className="space-y-2">
            {db.delivery_assignments.slice(0, 10).map((a) => {
              const partner = db.delivery_partners.find((p) => p.id === a.partner_id);
              const ord = db.orders.find((o) => o.id === a.order_id);
              return (
                <div key={a.id} className="flex flex-wrap items-center justify-between gap-2 text-xs p-2.5 rounded-xl bg-[var(--zr-surface-muted)]">
                  <span><strong>{ord?.order_number}</strong> → {partner?.full_name} ({a.assigned_by})</span>
                  <Badge tone={a.status === 'accepted' || a.status === 'completed' ? 'success' : a.status === 'rejected' || a.status === 'timed_out' ? 'danger' : 'warning'}>
                    {a.status}
                  </Badge>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      <Dialog open={Boolean(assignModalOrderId)} onClose={() => setAssignModalOrderId(null)} title="Manual Delivery Assignment">
        <div className="space-y-4">
          <select
            value={selectedPartnerId}
            onChange={(e) => setSelectedPartnerId(e.target.value)}
            className="w-full px-3 py-2.5 rounded-xl border border-[var(--zr-border)] bg-[var(--zr-surface)] text-sm"
          >
            {db.delivery_partners.map((p) => (
              <option key={p.id} value={p.id}>
                {p.full_name} ({p.is_online ? 'Online' : 'Offline'}) · Active: {p.active_orders_count}
              </option>
            ))}
          </select>
          <Button onClick={() => void handleManualAssign()} className="w-full">Send Manual Dispatch Offer</Button>
        </div>
      </Dialog>
    </div>
  );
};
