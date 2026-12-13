import React, { useCallback, useEffect, useState } from 'react';
import { UserPlus, Trash2 } from 'lucide-react';
import { supabase } from '../../integrations/supabase/client';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import type { ShopMembership, UserRole } from '../../types/database';

export function WorkersPanel() {
  const { activeShop, user } = useAuth();
  const { showToast } = useToast();

  const [members, setMembers] = useState<ShopMembership[]>([]);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<UserRole>('worker');
  const [canProcessReturns, setCanProcessReturns] = useState(false);
  const [adding, setAdding] = useState(false);

  const loadMembers = useCallback(async () => {
    if (!activeShop?.id) return;
    const { data } = await supabase
      .from('shop_memberships')
      .select('*, profile:profiles(*)')
      .eq('shop_id', activeShop.id)
      .order('created_at', { ascending: true });
    setMembers((data ?? []) as ShopMembership[]);
  }, [activeShop?.id]);

  useEffect(() => {
    loadMembers();
  }, [loadMembers]);

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeShop?.id || !email.trim()) return;
    setAdding(true);

    try {
      const { error } = await supabase.rpc('add_shop_worker_by_email', {
        p_shop_id: activeShop.id,
        p_email: email.trim(),
        p_role: role,
        p_permissions: {
          can_create_bills: true,
          can_view_stock: true,
          can_manage_customers: true,
          can_process_returns: canProcessReturns,
        },
      });
      if (error) throw error;
      showToast('Shop member added/updated.', 'success');
      setEmail('');
      await loadMembers();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to add worker', 'error');
    } finally {
      setAdding(false);
    }
  };

  const handleRemoveMember = async (membershipId: string) => {
    if (!activeShop?.id) return;
    const { error } = await supabase
      .from('shop_memberships')
      .delete()
      .eq('id', membershipId)
      .eq('shop_id', activeShop.id);
    if (error) showToast(error.message, 'error');
    else {
      showToast('Member removed.', 'success');
      await loadMembers();
    }
  };

  return (
    <div className="space-y-5">
      <form
        onSubmit={handleAddMember}
        className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3"
      >
        <h3 className="text-sm font-semibold text-slate-900">Add Worker or Co-Owner by Email</h3>
        <p className="text-xs text-slate-500">
          The user must first register an account using their email address. Workers can bill and
          view products, but cannot view purchase prices, suppliers, expenses, or profit reports.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">User Email *</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="worker@example.com"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Role</label>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as UserRole)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="worker">Worker (POS &amp; Products)</option>
              <option value="owner">Owner (Full Access)</option>
            </select>
          </div>
          <button
            type="submit"
            disabled={adding}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
          >
            <UserPlus className="h-4 w-4" />
            {adding ? 'Adding...' : 'Add Member'}
          </button>
        </div>

        {role === 'worker' && (
          <label className="inline-flex items-center gap-2 text-xs text-slate-700">
            <input
              type="checkbox"
              checked={canProcessReturns}
              onChange={(e) => setCanProcessReturns(e.target.checked)}
              className="rounded border-slate-300"
            />
            Allow this worker to process customer returns &amp; refunds
          </label>
        )}
      </form>

      <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
        <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 text-xs font-semibold uppercase text-slate-600">
          Shop Members ({members.length})
        </div>
        <div className="divide-y divide-slate-100">
          {members.map((m) => (
            <div key={m.id} className="p-4 flex items-center justify-between gap-3 text-sm">
              <div>
                <div className="font-semibold text-slate-900">
                  {m.profile?.full_name || m.profile?.email || m.user_id}
                </div>
                <div className="text-xs text-slate-500">{m.profile?.email}</div>
              </div>
              <div className="flex items-center gap-3">
                <span
                  className={`rounded-full px-2.5 py-0.5 text-xs font-semibold uppercase ${
                    m.role === 'owner'
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  {m.role}
                </span>
                {m.user_id !== user?.id && (
                  <button
                    type="button"
                    onClick={() => handleRemoveMember(m.id)}
                    className="p-1 text-slate-400 hover:text-red-600"
                    title="Remove member"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
