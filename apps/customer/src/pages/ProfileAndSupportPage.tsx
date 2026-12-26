import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { SupportTicketSchema, type Profile } from '@zestroute/shared';
import { Badge, Button, Card, Dialog, ThemeToggle, useToast } from '@zestroute/ui';
import { HelpCircle, LogOut, ShieldAlert, User } from 'lucide-react';
import { customerService, usePlatformSnapshot } from '../services/customerApi';

export const ProfileAndSupportPage: React.FC<{
  profile: Profile;
  onSignOut: () => Promise<void>;
}> = ({ profile, onSignOut }) => {
  const db = usePlatformSnapshot();
  const navigate = useNavigate();
  const { pushToast } = useToast();
  const [subject, setSubject] = useState('');
  const [category, setCategory] = useState('Order Issue');
  const [description, setDescription] = useState('');
  const [deleteDialog, setDeleteDialog] = useState(false);

  const myTickets = db.support_tickets.filter((t) => t.user_id === profile.id);
  const myOrders = db.orders.filter((o) => o.customer_id === profile.id);
  const [orderId, setOrderId] = useState<string>('');

  const handleSubmitTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = SupportTicketSchema.safeParse({
      order_id: orderId || null,
      category,
      subject,
      description,
      priority: 'normal',
    });
    if (!parsed.success) {
      pushToast(parsed.error.issues[0]?.message ?? 'Invalid support ticket', 'error');
      return;
    }
    await customerService.createTicket({
      user_id: profile.id,
      order_id: parsed.data.order_id ?? null,
      actor_role: 'customer',
      category: parsed.data.category,
      subject: parsed.data.subject,
      description: parsed.data.description,
      priority: parsed.data.priority,
    });
    setSubject('');
    setDescription('');
    pushToast('Support ticket raised! Our team will respond shortly.');
  };

  const handleDeleteAccount = async () => {
    try {
      await customerService.deleteCustomerAccount(profile.id);
      setDeleteDialog(false);
      await onSignOut();
      navigate('/auth');
      pushToast('Your account has been deleted');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Unable to delete account', 'error');
    }
  };

  return (
    <div className="space-y-6 pb-24">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="size-12 rounded-2xl bg-[var(--zr-brand)]/15 text-[var(--zr-brand)] flex items-center justify-center">
            <User className="size-6" />
          </div>
          <div>
            <h1 className="text-xl font-extrabold">{profile.full_name}</h1>
            <p className="text-xs text-[var(--zr-text-muted)]">{profile.email} · {profile.phone}</p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <ThemeToggle />
          <Button variant="outline" size="sm" onClick={() => void onSignOut()}>
            <LogOut className="size-4" /> Sign Out
          </Button>
        </div>
      </div>

      {/* Help Centre & Support Ticket Form */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="p-5 space-y-4">
          <h2 className="text-base font-extrabold flex items-center gap-2">
            <HelpCircle className="size-5 text-[var(--zr-brand)]" /> Raise a Support Ticket
          </h2>
          <form onSubmit={handleSubmitTicket} className="space-y-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[var(--zr-border)] bg-[var(--zr-surface)] text-sm"
              >
                <option>Order Issue</option>
                <option>Payment / Refund</option>
                <option>Delivery Partner Feedback</option>
                <option>Account & Privacy</option>
              </select>
            </div>
            {myOrders.length > 0 && (
              <div>
                <label className="block text-xs font-semibold mb-1">Related Order (Optional)</label>
                <select
                  value={orderId}
                  onChange={(e) => setOrderId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[var(--zr-border)] bg-[var(--zr-surface)] text-sm"
                >
                  <option value="">None</option>
                  {myOrders.map((o) => (
                    <option key={o.id} value={o.id}>{o.order_number} — {o.restaurant_name}</option>
                  ))}
                </select>
              </div>
            )}
            <div>
              <label className="block text-xs font-semibold mb-1">Subject</label>
              <input
                type="text"
                required
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Brief summary of the issue"
                className="w-full px-3 py-2 rounded-xl border border-[var(--zr-border)] bg-[var(--zr-surface)] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Description</label>
              <textarea
                rows={3}
                required
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Tell us what happened..."
                className="w-full px-3 py-2 rounded-xl border border-[var(--zr-border)] bg-[var(--zr-surface)] text-sm"
              />
            </div>
            <Button type="submit">Submit Support Request</Button>
          </form>
        </Card>

        <Card className="p-5 space-y-3">
          <h2 className="text-base font-extrabold">Your Support Tickets ({myTickets.length})</h2>
          {myTickets.length === 0 ? (
            <p className="text-sm text-[var(--zr-text-muted)]">No support tickets raised.</p>
          ) : (
            <div className="space-y-3">
              {myTickets.map((t) => (
                <div key={t.id} className="p-3.5 rounded-xl border border-[var(--zr-border)] space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold tabular-nums">{t.ticket_number}</span>
                    <Badge tone={t.status === 'resolved' ? 'success' : 'warning'}>{t.status}</Badge>
                  </div>
                  <p className="font-bold text-sm">{t.subject}</p>
                  <p className="text-xs text-[var(--zr-text-muted)]">{t.description}</p>
                  {t.resolution_notes && (
                    <p className="text-xs text-emerald-600 font-semibold pt-1">Resolution: {t.resolution_notes}</p>
                  )}
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* Account Deletion & Privacy */}
      <Card className="p-5 border-red-500/30 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <ShieldAlert className="size-5 text-red-600 shrink-0 mt-0.5" />
          <div>
            <h2 className="font-bold text-sm">Privacy & Account Deletion</h2>
            <p className="text-xs text-[var(--zr-text-muted)]">
              Permanently remove your profile and saved addresses (requires no active orders in progress).
            </p>
          </div>
        </div>
        <Button variant="danger" size="sm" onClick={() => setDeleteDialog(true)}>
          Delete Account
        </Button>
      </Card>

      <Dialog
        open={deleteDialog}
        onClose={() => setDeleteDialog(false)}
        title="Confirm Account Deletion"
        description="This action permanently anonymizes your profile and deletes saved addresses."
      >
        <div className="flex justify-end gap-3 pt-2">
          <Button variant="outline" onClick={() => setDeleteDialog(false)} autoFocus>Cancel</Button>
          <Button variant="danger" onClick={() => void handleDeleteAccount()}>Delete Permanently</Button>
        </div>
      </Dialog>
    </div>
  );
};
