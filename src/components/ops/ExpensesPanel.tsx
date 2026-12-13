import React, { useCallback, useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { supabase } from '../../integrations/supabase/client';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import type { Expense, ExpenseCategory } from '../../types/database';
import { formatCurrency, formatDate } from '../../utils/format';

const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  'rent',
  'electricity',
  'transport',
  'salaries',
  'maintenance',
  'other',
];

export function ExpensesPanel() {
  const { activeShop, user } = useAuth();
  const { showToast } = useToast();
  const currency = activeShop?.currency_symbol || '₹';

  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [category, setCategory] = useState<ExpenseCategory>('rent');
  const [amount, setAmount] = useState('');
  const [expenseDate, setExpenseDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [description, setDescription] = useState('');

  const loadExpenses = useCallback(async () => {
    if (!activeShop?.id) return;
    const { data } = await supabase
      .from('expenses')
      .select('*')
      .eq('shop_id', activeShop.id)
      .order('expense_date', { ascending: false });
    setExpenses((data ?? []) as Expense[]);
  }, [activeShop?.id]);

  useEffect(() => {
    loadExpenses();
  }, [loadExpenses]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeShop?.id) return;
    const { error } = await supabase.from('expenses').insert({
      shop_id: activeShop.id,
      category,
      amount: Number(amount),
      expense_date: expenseDate,
      description: description.trim(),
      created_by: user?.id,
    });
    if (error) {
      showToast(error.message, 'error');
      return;
    }
    showToast('Expense recorded.', 'success');
    setAmount('');
    setDescription('');
    await loadExpenses();
  };

  const handleDelete = async (id: string) => {
    if (!activeShop?.id) return;
    const { error } = await supabase
      .from('expenses')
      .delete()
      .eq('id', id)
      .eq('shop_id', activeShop.id);
    if (error) showToast(error.message, 'error');
    else {
      showToast('Expense deleted.', 'success');
      await loadExpenses();
    }
  };

  const totalExpenses = expenses.reduce((sum, ex) => sum + Number(ex.amount), 0);

  return (
    <div className="space-y-5">
      <form
        onSubmit={handleAdd}
        className="rounded-2xl border border-slate-200 bg-white p-4 grid grid-cols-1 sm:grid-cols-5 gap-3 items-end"
      >
        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">Category</label>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm capitalize"
          >
            {EXPENSE_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">
            Amount ({currency}) *
          </label>
          <input
            type="number"
            min="0"
            step="0.01"
            required
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">Date *</label>
          <input
            type="date"
            required
            value={expenseDate}
            onChange={(e) => setExpenseDate(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">Description</label>
          <input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Notes..."
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <button
          type="submit"
          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
        >
          <Plus className="h-4 w-4" />
          Add Expense
        </button>
      </form>

      <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
        <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex justify-between text-xs font-semibold uppercase text-slate-600">
          <span>Recorded Expenses ({expenses.length})</span>
          <span>Total: {formatCurrency(totalExpenses, currency)}</span>
        </div>
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500 border-b border-slate-200">
            <tr>
              <th className="px-4 py-2.5">Date</th>
              <th className="px-4 py-2.5">Category</th>
              <th className="px-4 py-2.5">Description</th>
              <th className="px-4 py-2.5 text-right">Amount</th>
              <th className="px-4 py-2.5 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {expenses.map((ex) => (
              <tr key={ex.id}>
                <td className="px-4 py-2.5 text-xs text-slate-500">{formatDate(ex.expense_date)}</td>
                <td className="px-4 py-2.5 capitalize font-medium text-slate-900">{ex.category}</td>
                <td className="px-4 py-2.5 text-slate-600">{ex.description || '—'}</td>
                <td className="px-4 py-2.5 text-right font-semibold text-slate-900">
                  {formatCurrency(ex.amount, currency)}
                </td>
                <td className="px-4 py-2.5 text-right">
                  <button
                    type="button"
                    onClick={() => handleDelete(ex.id)}
                    className="p-1 text-slate-400 hover:text-red-600"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </td>
              </tr>
            ))}
            {expenses.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                  No expenses recorded yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
