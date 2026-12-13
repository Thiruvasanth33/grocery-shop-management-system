import { useState } from 'react';
import { Printer, X, FileDown } from 'lucide-react';
import type { Bill, PrintFormat, Shop, ShopSettings } from '../types/database';
import { formatCurrency, formatDateTime } from '../utils/format';
import { formatQuantityWithUnit } from '../utils/units';

interface ReceiptModalProps {
  bill: Bill | null;
  shop: Shop;
  settings: ShopSettings | null;
  onClose: () => void;
}

export function ReceiptModal({ bill, shop, settings, onClose }: ReceiptModalProps) {
  const [format, setFormat] = useState<PrintFormat>(settings?.default_print_format ?? '80mm');

  if (!bill) return null;

  const currency = shop.currency_symbol || '₹';
  const items = bill.bill_items ?? [];

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 overflow-y-auto">
      <div className="w-full max-w-2xl rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-5 py-3">
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold text-slate-800">Receipt Preview</span>
            <div className="flex rounded-lg border border-slate-300 bg-white p-0.5 text-xs">
              {(['58mm', '80mm', 'a4'] as PrintFormat[]).map((fmt) => (
                <button
                  key={fmt}
                  type="button"
                  onClick={() => setFormat(fmt)}
                  className={`rounded-md px-2.5 py-1 font-medium uppercase transition ${
                    format === fmt
                      ? 'bg-emerald-600 text-white'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {fmt}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              <Printer className="h-4 w-4" />
              Print / Save PDF
            </button>
            <button
              type="button"
              onClick={handlePrint}
              title="Use browser Print -> Save as PDF"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <FileDown className="h-4 w-4" />
              PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200"
              aria-label="Close receipt"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="p-6 bg-slate-100 flex justify-center max-h-[75vh] overflow-y-auto">
          <div
            id="printable-receipt"
            className={`bg-white text-slate-900 shadow-sm border border-slate-200 p-5 font-mono ${
              format === '58mm'
                ? 'receipt-58mm w-[240px] text-[11px]'
                : format === '80mm'
                ? 'receipt-80mm w-[320px] text-xs'
                : 'receipt-a4 w-full max-w-[680px] text-sm font-sans'
            }`}
          >
            <div className="text-center border-b border-dashed border-slate-400 pb-3 mb-3">
              <h2 className="font-bold text-base uppercase tracking-wide">{shop.name}</h2>
              {shop.address && <p className="text-slate-600 mt-0.5">{shop.address}</p>}
              {shop.phone && <p className="text-slate-600">Ph: {shop.phone}</p>}
              {shop.gst_number && <p className="text-slate-600">GSTIN: {shop.gst_number}</p>}
            </div>

            <div className="flex justify-between text-xs mb-1">
              <span>Bill No:</span>
              <span className="font-semibold">{bill.bill_number}</span>
            </div>
            <div className="flex justify-between text-xs mb-1">
              <span>Date:</span>
              <span>{formatDateTime(bill.created_at)}</span>
            </div>
            <div className="flex justify-between text-xs mb-1">
              <span>Customer:</span>
              <span>{bill.customer_name_snapshot || 'Walk-in Customer'}</span>
            </div>
            <div className="flex justify-between text-xs mb-3 pb-2 border-b border-dashed border-slate-400">
              <span>Payment:</span>
              <span className="uppercase font-semibold">{bill.payment_method}</span>
            </div>

            <table className="w-full text-left border-collapse mb-3">
              <thead>
                <tr className="border-b border-slate-300 text-[11px] uppercase text-slate-600">
                  <th className="py-1">Item</th>
                  <th className="py-1 text-right">Qty</th>
                  <th className="py-1 text-right">Rate</th>
                  <th className="py-1 text-right">Amt</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item.id} className="border-b border-slate-100">
                    <td className="py-1.5 pr-1 font-medium">{item.product_name_snapshot}</td>
                    <td className="py-1.5 text-right whitespace-nowrap">
                      {formatQuantityWithUnit(item.quantity, item.unit_snapshot)}
                    </td>
                    <td className="py-1.5 text-right">{Number(item.unit_price).toFixed(2)}</td>
                    <td className="py-1.5 text-right font-semibold">
                      {Number(item.line_total).toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="border-t border-dashed border-slate-400 pt-2 space-y-1">
              <div className="flex justify-between">
                <span>Subtotal</span>
                <span>{formatCurrency(bill.subtotal, currency)}</span>
              </div>
              {Number(bill.discount_amount) > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <span>Discount</span>
                  <span>-{formatCurrency(bill.discount_amount, currency)}</span>
                </div>
              )}
              {Number(bill.tax_amount) > 0 && (
                <div className="flex justify-between">
                  <span>Tax</span>
                  <span>{formatCurrency(bill.tax_amount, currency)}</span>
                </div>
              )}
              <div className="flex justify-between font-bold text-sm border-t border-slate-300 pt-1.5 mt-1.5">
                <span>TOTAL</span>
                <span>{formatCurrency(bill.final_amount, currency)}</span>
              </div>
            </div>

            <div className="mt-4 pt-3 border-t border-dashed border-slate-400 text-center text-slate-600 text-[11px]">
              <p>{settings?.receipt_footer || 'Thank you for shopping with us!'}</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
