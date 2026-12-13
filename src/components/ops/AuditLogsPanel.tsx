import { useEffect, useState } from 'react';
import { ShieldCheck, Database } from 'lucide-react';
import { supabase } from '../../integrations/supabase/client';
import { useAuth } from '../../contexts/AuthContext';
import type { AuditLog } from '../../types/database';
import { formatDateTime } from '../../utils/format';

export function AuditLogsPanel() {
  const { activeShop } = useAuth();
  const [logs, setLogs] = useState<AuditLog[]>([]);

  useEffect(() => {
    if (!activeShop?.id) return;
    supabase
      .from('audit_logs')
      .select('*, profile:profiles(full_name, email)')
      .eq('shop_id', activeShop.id)
      .order('created_at', { ascending: false })
      .limit(100)
      .then(({ data }) => setLogs((data ?? []) as AuditLog[]));
  }, [activeShop?.id]);

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
        <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center gap-2 text-xs font-semibold uppercase text-slate-600">
          <ShieldCheck className="h-4 w-4 text-emerald-600" />
          Immutable Audit Activity History ({logs.length})
        </div>
        <div className="divide-y divide-slate-100 max-h-96 overflow-y-auto">
          {logs.map((log) => (
            <div key={log.id} className="p-3.5 flex flex-wrap items-center justify-between gap-2 text-sm">
              <div>
                <span className="font-semibold text-slate-900">{log.action}</span>
                <span className="ml-2 text-xs text-slate-500">
                  ({log.entity_type}) by {log.profile?.full_name || log.profile?.email || 'System'}
                </span>
              </div>
              <div className="text-xs text-slate-500">{formatDateTime(log.created_at)}</div>
            </div>
          ))}
          {logs.length === 0 && (
            <p className="p-6 text-center text-sm text-slate-500">No audit logs recorded yet.</p>
          )}
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3 text-sm">
        <h3 className="font-bold text-slate-900 flex items-center gap-2">
          <Database className="h-4 w-4 text-emerald-600" />
          Backup &amp; Data Recovery (Supabase Free Plan)
        </h3>
        <p className="text-xs text-slate-600">
          Supabase Free Plan does not include automatic daily database backups. Export CSV snapshots
          regularly from Products, Categories, Bills, and Reports, and run periodic PostgreSQL dumps
          using Supabase CLI or <code>pg_dump</code> stored outside GitHub:
        </p>
        <pre className="rounded-xl bg-slate-900 text-emerald-300 p-3 text-xs overflow-x-auto">
          {`supabase db dump --db-url "postgresql://postgres:[PASSWORD]@db.qkwjbfxfzjonuielrbnu.supabase.co:5432/postgres" -f backup-$(date +%F).sql`}
        </pre>
      </div>
    </div>
  );
}
