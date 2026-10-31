import React, { useState, useEffect } from 'react';
import { Account } from '../../types';
import { Modal } from '../../components/Modal';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import {
  FileText,
  Phone,
  Mail,
  MapPin,
  Building2,
  ArrowUpRight,
  ArrowDownLeft,
  Calendar,
  ExternalLink
} from 'lucide-react';

interface AccountDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  accountId: number | null;
  onViewLedger: (accountId: number) => void;
}

export const AccountDetailModal: React.FC<AccountDetailModalProps> = ({
  isOpen,
  onClose,
  accountId,
  onViewLedger
}) => {
  const { activeFiscalYear, datePreference } = useAuth();
  const [data, setData] = useState<{
    account: Account;
    outstandingSales: any[];
    outstandingPurchases: any[];
    recentVouchers: any[];
  } | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!isOpen || !accountId) {
      setData(null);
      return;
    }

    const fetchDetail = async () => {
      setLoading(true);
      try {
        const res = await api.get(`/accounts/${accountId}?fiscalYearId=${activeFiscalYear?.id}`);
        if (res.success) {
          setData(res);
        }
      } catch {
        // handled
      } finally {
        setLoading(false);
      }
    };

    fetchDetail();
  }, [isOpen, accountId, activeFiscalYear]);

  if (!isOpen) return null;

  const account = data?.account;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={account ? account.name : 'Account Details'}
      subtitle={account ? `${account.group_name} (${account.code})` : ''}
      size="xl"
    >
      {loading ? (
        <div className="py-12 text-center text-xs text-slate-500">Loading account ledger profile...</div>
      ) : account ? (
        <div className="space-y-6">
          {/* Balance Cards Header */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
              <span className="text-[11px] font-medium text-slate-500">Opening Balance ({activeFiscalYear?.name})</span>
              <div className="text-base font-bold font-mono text-slate-800 mt-1">
                NPR {(account.openingBalance || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}
                <span className="ml-1 text-xs text-slate-500 font-semibold">{account.openingBalanceType || 'DR'}</span>
              </div>
            </div>

            <div className="p-3 bg-rsm-50 rounded-lg border border-rsm-200">
              <span className="text-[11px] font-medium text-rsm-700">Live Running Balance</span>
              <div className="text-lg font-bold font-mono text-rsm-900 mt-1">
                NPR {(account.currentBalance || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}
                <span className="ml-1 text-xs text-rsm-700 font-semibold">{account.currentBalanceType || 'DR'}</span>
              </div>
            </div>

            <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 flex flex-col justify-between">
              <span className="text-[11px] font-medium text-slate-500">Action</span>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onViewLedger(account.id);
                }}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-rsm-600 hover:bg-rsm-700 rounded transition-colors"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>View Full Account Ledger</span>
              </button>
            </div>
          </div>

          {/* Contact & Banking Meta */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs bg-white p-3 rounded-md border border-slate-200">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-slate-600">
                <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span>Address: {account.address || '—'}, {account.country}</span>
              </div>
              <div className="flex items-center gap-2 text-slate-600">
                <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span>Phone: {account.phone || '—'} {account.whatsapp_number ? `(WA: ${account.whatsapp_number})` : ''}</span>
              </div>
              <div className="flex items-center gap-2 text-slate-600">
                <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span>Email: {account.email || '—'}</span>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-slate-600">
                <span className="font-semibold text-slate-500">PAN / VAT:</span>
                <span className="font-mono text-slate-800">{account.pan_number || '—'}</span>
              </div>
              <div className="flex items-center gap-2 text-slate-600">
                <Building2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span>Bank: {account.bank_name || '—'} ({account.bank_account_number || '—'})</span>
              </div>
              <div className="flex items-center gap-2 text-slate-600">
                <span className="font-semibold text-slate-500">Print Name:</span>
                <span>{account.print_name || account.name}</span>
              </div>
            </div>
          </div>

          {/* Outstanding Unpaid Sales Invoices (for Customers) */}
          {data?.outstandingSales && data.outstandingSales.length > 0 && (
            <div className="space-y-2">
              <h4 className="text-xs font-semibold text-slate-800 uppercase tracking-wide">
                Unsettled Sales Invoices ({data.outstandingSales.length})
              </h4>
              <div className="border border-slate-200 rounded-md overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-100 text-slate-600 font-semibold border-b border-slate-200">
                    <tr>
                      <th className="px-3 py-2">Invoice No</th>
                      <th className="px-3 py-2">Date ({datePreference})</th>
                      <th className="px-3 py-2 text-right">Invoice Total</th>
                      <th className="px-3 py-2 text-right">Settled Amount</th>
                      <th className="px-3 py-2 text-right text-rose-700">Due Outstanding</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-slate-700 font-mono">
                    {data.outstandingSales.map((inv) => (
                      <tr key={inv.id} className="hover:bg-slate-50">
                        <td className="px-3 py-1.5 font-medium text-slate-900">{inv.invoice_number}</td>
                        <td className="px-3 py-1.5">{inv.date_bs}</td>
                        <td className="px-3 py-1.5 text-right font-semibold">
                          {inv.total_amount.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                        </td>
                        <td className="px-3 py-1.5 text-right text-emerald-600">
                          {inv.paid_amount.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                        </td>
                        <td className="px-3 py-1.5 text-right font-bold text-rose-600">
                          {inv.outstanding_balance.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Outstanding Unpaid Purchase Invoices (for Suppliers) */}
          {data?.outstandingPurchases && data.outstandingPurchases.length > 0 && (
            <div className="space-y-2">
              <h4 className="text-xs font-semibold text-slate-800 uppercase tracking-wide">
                Unsettled Purchase Bills ({data.outstandingPurchases.length})
              </h4>
              <div className="border border-slate-200 rounded-md overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-100 text-slate-600 font-semibold border-b border-slate-200">
                    <tr>
                      <th className="px-3 py-2">Bill No</th>
                      <th className="px-3 py-2">Date ({datePreference})</th>
                      <th className="px-3 py-2 text-right">Bill Total</th>
                      <th className="px-3 py-2 text-right">Paid Amount</th>
                      <th className="px-3 py-2 text-right text-rose-700">Due Payable</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-slate-700 font-mono">
                    {data.outstandingPurchases.map((pur) => (
                      <tr key={pur.id} className="hover:bg-slate-50">
                        <td className="px-3 py-1.5 font-medium text-slate-900">{pur.purchase_number}</td>
                        <td className="px-3 py-1.5">{pur.date_bs}</td>
                        <td className="px-3 py-1.5 text-right font-semibold">
                          {pur.total_amount.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                        </td>
                        <td className="px-3 py-1.5 text-right text-emerald-600">
                          {pur.paid_amount.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                        </td>
                        <td className="px-3 py-1.5 text-right font-bold text-rose-600">
                          {pur.outstanding_balance.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Recent Payments & Receipts */}
          {data?.recentVouchers && data.recentVouchers.length > 0 && (
            <div className="space-y-2">
              <h4 className="text-xs font-semibold text-slate-800 uppercase tracking-wide">
                Recent Payment / Receipt Vouchers
              </h4>
              <div className="border border-slate-200 rounded-md overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-100 text-slate-600 font-semibold border-b border-slate-200">
                    <tr>
                      <th className="px-3 py-2">Type</th>
                      <th className="px-3 py-2">Voucher No</th>
                      <th className="px-3 py-2">Date ({datePreference})</th>
                      <th className="px-3 py-2">Through Account</th>
                      <th className="px-3 py-2 text-right">Amount (NPR)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-slate-700">
                    {data.recentVouchers.map((v) => (
                      <tr key={v.id} className="hover:bg-slate-50">
                        <td className="px-3 py-1.5">
                          <span
                            className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                              v.voucher_type === 'RECEIPT'
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : 'bg-rose-50 text-rose-700 border border-rose-200'
                            }`}
                          >
                            {v.voucher_type}
                          </span>
                        </td>
                        <td className="px-3 py-1.5 font-mono font-medium text-slate-900">{v.voucher_number}</td>
                        <td className="px-3 py-1.5 font-mono">{v.date_bs}</td>
                        <td className="px-3 py-1.5">{v.cash_bank_name}</td>
                        <td className="px-3 py-1.5 text-right font-mono font-bold text-slate-900">
                          {v.amount.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      ) : null}
    </Modal>
  );
};
