import React, { useState, useEffect } from 'react';
import { Item, StockMovement } from '../../types';
import { Modal } from '../../components/Modal';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { BookOpen, Layers, Package, TrendingUp, TrendingDown, ArrowDownRight, ArrowUpRight } from 'lucide-react';

interface ItemDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  itemId: number | null;
}

export const ItemDetailModal: React.FC<ItemDetailModalProps> = ({
  isOpen,
  onClose,
  itemId
}) => {
  const { activeFiscalYear, datePreference } = useAuth();
  const [data, setData] = useState<{
    item: Item;
    movements: StockMovement[];
  } | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!isOpen || !itemId) {
      setData(null);
      return;
    }

    const fetchItem = async () => {
      setLoading(true);
      try {
        const res = await api.get(`/items/${itemId}?fiscalYearId=${activeFiscalYear?.id}`);
        if (res.success) {
          setData(res);
        }
      } catch {} finally {
        setLoading(false);
      }
    };

    fetchItem();
  }, [isOpen, itemId, activeFiscalYear]);

  if (!isOpen) return null;

  const item = data?.item;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={item ? item.name : 'Item Stock Details'}
      subtitle={item ? `${item.group_name} • ${item.code} (${item.unit_symbol})` : ''}
      size="xl"
    >
      {loading ? (
        <div className="py-12 text-center text-xs text-slate-500">Loading inventory card...</div>
      ) : item ? (
        <div className="space-y-6">
          {/* Stock & Valuation Stats */}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
              <span className="text-[11px] font-medium text-slate-500">Opening Stock ({activeFiscalYear?.name})</span>
              <div className="text-base font-bold font-mono text-slate-800 mt-1">
                {(item.opening_qty || 0).toLocaleString()} {item.unit_symbol}
              </div>
              <div className="text-[10px] text-slate-500 mt-0.5 font-mono">
                Val: NPR {(item.opening_value || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}
              </div>
            </div>

            <div className="p-3 bg-rsm-50 rounded-lg border border-rsm-200">
              <span className="text-[11px] font-medium text-rsm-700">Calculated Available Stock</span>
              <div className="text-lg font-bold font-mono text-rsm-900 mt-1">
                {(item.currentStock || 0).toLocaleString()} {item.unit_symbol}
              </div>
              <div className="text-[10px] text-rsm-700 mt-0.5">
                From opening stock & posted documents
              </div>
            </div>

            <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
              <span className="text-[11px] font-medium text-slate-500">WAC Average Cost</span>
              <div className="text-base font-bold font-mono text-slate-800 mt-1">
                NPR {(item.avgCost || 0).toFixed(2)}
              </div>
              <div className="text-[10px] text-slate-500 mt-0.5">
                Weighted average cost per unit
              </div>
            </div>

            <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
              <span className="text-[11px] font-medium text-slate-500">Total Stock Value</span>
              <div className="text-base font-bold font-mono text-slate-800 mt-1">
                NPR {(item.stockValue || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}
              </div>
              <div className="text-[10px] text-slate-500 mt-0.5">
                Current inventory valuation
              </div>
            </div>
          </div>

          {/* Pricing & Trade Meta */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-white p-3 rounded-md border border-slate-200 text-xs font-mono">
            <div>
              <span className="text-slate-400 block text-[10px]">MRP:</span>
              <span className="font-semibold text-slate-800">NPR {item.mrp || '0.00'}</span>
            </div>
            <div>
              <span className="text-slate-400 block text-[10px]">Selling Price:</span>
              <span className="font-semibold text-rsm-700">NPR {item.selling_price}</span>
            </div>
            <div>
              <span className="text-slate-400 block text-[10px]">Purchase Price:</span>
              <span className="font-semibold text-slate-800">NPR {item.purchase_price}</span>
            </div>
            <div>
              <span className="text-slate-400 block text-[10px]">Default Trade Disc:</span>
              <span className="font-semibold text-slate-800">{item.default_sales_discount_percent ?? item.default_sales_discount_pct ?? 0}%</span>
            </div>
          </div>

          {/* Book Details if item is BOOK */}
          {(item.item_type?.toUpperCase() === 'BOOK') && (
            <div className="p-3 bg-slate-50 rounded-md border border-slate-200 text-xs grid grid-cols-2 sm:grid-cols-4 gap-2">
              <div>
                <span className="text-slate-400 block text-[10px]">Author:</span>
                <span className="font-medium text-slate-800">{item.author || '—'}</span>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px]">Publisher:</span>
                <span className="font-medium text-slate-800">{item.publisher || '—'}</span>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px]">ISBN:</span>
                <span className="font-mono text-slate-800">{item.isbn || '—'}</span>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px]">Edition / Class:</span>
                <span className="text-slate-800">{item.edition || '—'} {(item.class_grade || item.grade_class) ? `(${item.class_grade || item.grade_class})` : ''}</span>
              </div>
            </div>
          )}

          {/* Stock Movement History Table */}
          <div className="space-y-2">
            <h4 className="text-xs font-semibold text-slate-800 uppercase tracking-wide">
              Stock Movement History
            </h4>
            <div className="border border-slate-200 rounded-md overflow-hidden">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-100 text-slate-600 font-semibold border-b border-slate-200">
                  <tr>
                    <th className="px-3 py-2">Date ({datePreference})</th>
                    <th className="px-3 py-2">Movement Type</th>
                    <th className="px-3 py-2 text-right">Inward Qty</th>
                    <th className="px-3 py-2 text-right">Outward Qty</th>
                    <th className="px-3 py-2 text-right font-semibold">Running Stock</th>
                    <th className="px-3 py-2 text-right">Unit Cost</th>
                    <th className="px-3 py-2 text-right">Valuation</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-slate-700 font-mono">
                  {data?.movements && data.movements.length > 0 ? (
                    data.movements.map((m) => (
                      <tr key={m.id} className="hover:bg-slate-50">
                        <td className="px-3 py-1.5">{m.date_bs}</td>
                        <td className="px-3 py-1.5">
                          <span
                            className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                              m.movement_type === 'INWARD'
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : 'bg-rose-50 text-rose-700 border border-rose-200'
                            }`}
                          >
                            {m.movement_type} ({m.reference_type})
                          </span>
                        </td>
                        <td className="px-3 py-1.5 text-right text-emerald-600 font-semibold">
                          {m.movement_type === 'INWARD' ? `+${m.quantity}` : '—'}
                        </td>
                        <td className="px-3 py-1.5 text-right text-rose-600 font-semibold">
                          {m.movement_type === 'OUTWARD' ? `-${m.quantity}` : '—'}
                        </td>
                        <td className="px-3 py-1.5 text-right font-bold text-slate-900">
                          {m.running_qty}
                        </td>
                        <td className="px-3 py-1.5 text-right text-slate-600">
                          {m.unit_cost.toFixed(2)}
                        </td>
                        <td className="px-3 py-1.5 text-right font-semibold text-slate-800">
                          {m.running_valuation.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={7} className="px-4 py-6 text-center text-slate-400 italic">
                        No transactions or stock movements recorded for this fiscal year yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : null}
    </Modal>
  );
};
