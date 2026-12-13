import React, { useCallback, useEffect, useState } from 'react';
import { UserPlus, Trash2, Copy, Ban, ShieldAlert, ShieldCheck, Clock } from 'lucide-react';
import { supabase } from '../../integrations/supabase/client';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { ConfirmDialog } from '../ConfirmDialog';
import type { ShopInvitation, ShopMembership, UserRole } from '../../types/database';
import { formatDate } from '../../utils/format';

export function WorkersPanel() {
  const { activeShop, user } = useAuth();
  const { showToast } = useToast();

  const [members, setMembers] = useState<ShopMembership[]>([]);
  const [invitations, setInvitations] = useState<ShopInvitation[]>([]);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<UserRole>('worker');
  const [canProcessReturns, setCanProcessReturns] = useState(false);
  const [inviting, setInviting] = useState(false);
  const [removeTarget, setRemoveTarget] = useState<ShopMembership | null>(null);

  const loadMembersAndInvites = useCallback(async () => {
    if (!activeShop?.id) return;
    const [memRes, invRes] = await Promise.all([
      supabase
        .from('shop_memberships')
        .select('*, profile:profiles(*)')
        .eq('shop_id', activeShop.id)
        .order('created_at', { ascending: true }),
      supabase
        .from('shop_invitations')
        .select('*')
        .eq('shop_id', activeShop.id)
        .order('created_at', { ascending: false }),
    ]);

    setMembers((memRes.data ?? []) as ShopMembership[]);
    if (!invRes.error) {
      setInvitations((invRes.data ?? []) as ShopInvitation[]);
    }
  }, [activeShop?.id]);

  useEffect(() => {
    loadMembersAndInvites();
  }, [loadMembersAndInvites]);

  const handleInviteMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeShop?.id || !email.trim()) return;
    setInviting(true);

    try {
      const { data, error } = await supabase.rpc('invite_shop_worker', {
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

      if (error) {
        if (error.message.includes('invite_shop_worker')) {
          throw new Error(
            'Invitation function not found. Please run supabase/migrations/004_worker_invitations.sql in your Supabase SQL Editor.'
          );
        }
        throw error;
      }

      const result = data as { status?: string; message?: string } | null;
      showToast(result?.message || 'Worker invitation processed.', 'success');
      setEmail('');
      await loadMembersAndInvites();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to invite worker', 'error');
    } finally {
      setInviting(false);
    }
  };

  const handleToggleActive = async (member: ShopMembership) => {
    if (!activeShop?.id || member.user_id === user?.id) return;
    const nextActive = !member.is_active;
    const { error } = await supabase
      .from('shop_memberships')
      .update({ is_active: nextActive })
      .eq('id', member.id)
      .eq('shop_id', activeShop.id);

    if (error) {
      showToast(error.message, 'error');
      return;
    }
    showToast(
      nextActive ? 'Worker access restored.' : 'Worker access suspended.',
      nextActive ? 'success' : 'info'
    );
    await loadMembersAndInvites();
  };

  const handleToggleReturnPermission = async (member: ShopMembership) => {
    if (!activeShop?.id || member.role === 'owner') return;
    const nextPermissions = {
      ...member.permissions,
      can_process_returns: !member.permissions?.can_process_returns,
    };
    const { error } = await supabase
      .from('shop_memberships')
      .update({ permissions: nextPermissions })
      .eq('id', member.id)
      .eq('shop_id', activeShop.id);

    if (error) {
      showToast(error.message, 'error');
      return;
    }
    showToast('Worker permissions updated.', 'success');
    await loadMembersAndInvites();
  };

  const handleRemoveMember = async () => {
    if (!removeTarget || !activeShop?.id) return;
    const { error } = await supabase
      .from('shop_memberships')
      .delete()
      .eq('id', removeTarget.id)
      .eq('shop_id', activeShop.id);
    if (error) showToast(error.message, 'error');
    else showToast('Member removed from shop.', 'success');
    setRemoveTarget(null);
    await loadMembersAndInvites();
  };

  const handleRevokeInvitation = async (invitationId: string) => {
    if (!activeShop?.id) return;
    const { error } = await supabase
      .from('shop_invitations')
      .update({ status: 'revoked' })
      .eq('id', invitationId)
      .eq('shop_id', activeShop.id);
    if (error) showToast(error.message, 'error');
    else {
      showToast('Pending invitation revoked.', 'info');
      await loadMembersAndInvites();
    }
  };

  const handleCopyInviteLink = async (invitedEmail: string) => {
    const link = `${window.location.origin}/?invite=${encodeURIComponent(invitedEmail)}`;
    try {
      await navigator.clipboard.writeText(link);
      showToast(`Invite link copied for ${invitedEmail}`, 'success');
    } catch {
      showToast(`Share this link: ${link}`, 'info');
    }
  };

  const pendingInvitations = invitations.filter((i) => i.status === 'pending');

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleInviteMember}
        className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3"
      >
        <h3 className="text-sm font-semibold text-slate-900">Invite Worker or Co-Owner by Email</h3>
        <p className="text-xs text-slate-500">
          Enter any email address. If the person already has an account, they get immediate access.
          If they haven&apos;t signed up yet, a pending invitation is created and automatically
          activated when they register or log in with that email.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Email Address *</label>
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
            disabled={inviting}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
          >
            <UserPlus className="h-4 w-4" />
            {inviting ? 'Sending Invite...' : 'Invite / Grant Access'}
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

      {/* Pending Invitations */}
      {pendingInvitations.length > 0 && (
        <div className="rounded-2xl border border-amber-200 bg-white overflow-hidden">
          <div className="px-4 py-3 bg-amber-50 border-b border-amber-200 flex items-center gap-2 text-xs font-semibold uppercase text-amber-800">
            <Clock className="h-4 w-4" />
            Pending Invitations ({pendingInvitations.length})
          </div>
          <div className="divide-y divide-slate-100">
            {pendingInvitations.map((inv) => (
              <div
                key={inv.id}
                className="p-4 flex flex-wrap items-center justify-between gap-3 text-sm"
              >
                <div>
                  <div className="font-semibold text-slate-900">{inv.email}</div>
                  <div className="text-xs text-slate-500">
                    Role: <span className="uppercase font-medium">{inv.role}</span> &middot; Expires{' '}
                    {formatDate(inv.expires_at)}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleCopyInviteLink(inv.email)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    Copy Invite Link
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRevokeInvitation(inv.id)}
                    className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-100"
                  >
                    <Ban className="h-3.5 w-3.5" />
                    Revoke
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Active & Suspended Members */}
      <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
        <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 text-xs font-semibold uppercase text-slate-600">
          Shop Members ({members.length})
        </div>
        <div className="divide-y divide-slate-100">
          {members.map((m) => {
            const isSelf = m.user_id === user?.id;
            return (
              <div
                key={m.id}
                className="p-4 flex flex-wrap items-center justify-between gap-3 text-sm"
              >
                <div>
                  <div className="font-semibold text-slate-900 flex items-center gap-2">
                    <span>{m.profile?.full_name || m.profile?.email || m.user_id}</span>
                    {!m.is_active && (
                      <span className="rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-semibold uppercase text-red-700">
                        Suspended
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-slate-500">{m.profile?.email}</div>
                  {m.role === 'worker' && (
                    <label className="mt-1.5 inline-flex items-center gap-1.5 text-xs text-slate-600">
                      <input
                        type="checkbox"
                        checked={Boolean(m.permissions?.can_process_returns)}
                        onChange={() => handleToggleReturnPermission(m)}
                      />
                      Can process returns
                    </label>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-semibold uppercase ${
                      m.role === 'owner'
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    {m.role}
                  </span>

                  {!isSelf && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleToggleActive(m)}
                        title={m.is_active ? 'Suspend access' : 'Restore access'}
                        className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium ${
                          m.is_active
                            ? 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                            : 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                        }`}
                      >
                        {m.is_active ? (
                          <>
                            <ShieldAlert className="h-3.5 w-3.5" />
                            Suspend
                          </>
                        ) : (
                          <>
                            <ShieldCheck className="h-3.5 w-3.5" />
                            Restore
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => setRemoveTarget(m)}
                        className="p-1.5 text-slate-400 hover:text-red-600"
                        title="Remove member"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(removeTarget)}
        title="Remove Shop Member"
        message={`Remove "${removeTarget?.profile?.email || 'this user'}" from your shop? They will immediately lose access to all shop records.`}
        confirmLabel="Remove"
        onConfirm={handleRemoveMember}
        onCancel={() => setRemoveTarget(null)}
      />
    </div>
  );
}
