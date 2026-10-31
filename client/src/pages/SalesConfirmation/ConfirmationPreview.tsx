import React, { useRef, useState } from 'react';
import {
  Printer,
  Download,
  ArrowLeft,
  Save,
  CheckCircle2,
  FileCheck,
  Building,
  Edit,
  SlidersHorizontal,
  Share2
} from 'lucide-react';
import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';
import { SalesConfirmation, SalesConfirmationTemplate } from '../../types';
import { showPopupAlert } from '../../services/alert';
import { api } from '../../services/api';

interface ConfirmationPreviewProps {
  confirmation: Partial<SalesConfirmation> & {
    template: SalesConfirmationTemplate;
    fiscal_year_name: string;
    fy_start_bs?: string;
    fy_end_bs?: string;
  };
  businessSettings: {
    business_name: string;
    short_name?: string;
    address?: string;
    pan_number?: string;
    phone?: string;
    email?: string;
  };
  onBack: () => void;
  onSavedSuccessfully?: (savedId: number, confNumber: string) => void;
  onOpenSettings?: () => void;
}

export const formatConfirmationPdfFilename = (customerName: string, fiscalYearName: string): string => {
  const safeCustomer = (customerName || 'Customer').trim().replace(/[\/\\?%*:|"<>]/g, '-');
  const safeFy = (fiscalYearName || '').trim().replace(/[\/\\?%*:|"<>]/g, '-');
  return `${safeCustomer} Sales Confirmation ${safeFy}.pdf`.replace(/\s+/g, ' ');
};

export const ConfirmationPreview: React.FC<ConfirmationPreviewProps> = ({
  confirmation,
  businessSettings,
  onBack,
  onSavedSuccessfully,
  onOpenSettings
}) => {
  const documentRef = useRef<HTMLDivElement>(null);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [savingRecord, setSavingRecord] = useState(false);
  const [savedId, setSavedId] = useState<number | null>(confirmation.id || null);

  const t = confirmation.template;

  // Format monetary figures
  const formatMoney = (val?: number) => {
    return Number(val || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  };

  const openingStr = `Rs. ${formatMoney(confirmation.opening_balance)} ${confirmation.opening_balance_type || 'DR'}`;
  const netSalesStr = `Rs. ${formatMoney(confirmation.net_sales)}`;
  const closingStr = `Rs. ${formatMoney(confirmation.closing_balance)} ${confirmation.closing_balance_type || 'DR'}`;

  // Mapping of placeholder values
  const replacements: Record<string, string> = {
    store_name: businessSettings.business_name || 'NEW RUPANDEHI BOOKS AND STATIONERS',
    store_address: businessSettings.address || 'Ward No. 4, Butwal, Rupandehi, Nepal',
    store_pan: businessSettings.pan_number || '300670905',
    customer_name: confirmation.customer_name || 'Customer Account',
    customer_address: confirmation.customer_address || '—',
    customer_pan: confirmation.customer_pan || '—',
    fiscal_year: confirmation.fiscal_year_name || '2082/83 BS',
    fy_start: confirmation.fy_start_bs || 'Start of F/Y',
    fy_end: confirmation.fy_end_bs || 'End of F/Y',
    date: confirmation.date_bs ? `${confirmation.date_bs} BS` : (confirmation.date_ad || ''),
    opening_balance: openingStr,
    net_sales: netSalesStr,
    closing_balance: closingStr
  };

  const substitutePlaceholders = (text: string) => {
    if (!text) return '';
    let result = text;
    Object.entries(replacements).forEach(([key, value]) => {
      result = result.split(`{${key}}`).join(value);
    });
    return result;
  };

  // Download PDF Handler
  const handleDownloadPdf = async () => {
    if (!documentRef.current) return;
    setDownloadingPdf(true);

    try {
      const filename = formatConfirmationPdfFilename(
        confirmation.customer_name || 'Customer',
        confirmation.fiscal_year_name || 'Fiscal Year'
      );

      const canvas = await html2canvas(documentRef.current, {
        scale: 2,
        useCORS: true,
        logging: false,
        backgroundColor: '#ffffff'
      });

      const imgData = canvas.toDataURL('image/png');
      const pdf = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4'
      });

      const pdfWidth = pdf.internal.pageSize.getWidth();
      const pdfHeight = (canvas.height * pdfWidth) / canvas.width;

      pdf.addImage(imgData, 'PNG', 0, 0, pdfWidth, pdfHeight);
      pdf.save(filename);
    } catch (err: any) {
      showPopupAlert('Failed to generate PDF document. Please try printing or use another browser.', 'PDF Generation Error');
    } finally {
      setDownloadingPdf(false);
    }
  };

  // Save Record Handler
  const handleSaveRecord = async () => {
    setSavingRecord(true);
    try {
      if (savedId) {
        // Update existing record
        const res = await api.put(`/sales-confirmations/${savedId}`, {
          customerName: confirmation.customer_name,
          customerAddress: confirmation.customer_address,
          customerPan: confirmation.customer_pan,
          customerPhone: confirmation.customer_phone,
          openingBalance: confirmation.opening_balance,
          openingBalanceType: confirmation.opening_balance_type,
          netSales: confirmation.net_sales,
          closingBalance: confirmation.closing_balance,
          closingBalanceType: confirmation.closing_balance_type,
          dateAd: confirmation.date_ad,
          dateBs: confirmation.date_bs,
          template: confirmation.template,
          notes: confirmation.notes,
          status: 'SAVED'
        });

        if (res.success) {
          showPopupAlert('Sales Confirmation record updated successfully.', 'Record Saved');
        } else {
          showPopupAlert(res.error || 'Failed to update record.', 'Save Error');
        }
      } else {
        // Create new record
        const res = await api.post('/sales-confirmations', {
          confirmationNumber: confirmation.confirmation_number,
          fiscalYearId: confirmation.fiscal_year_id,
          accountId: confirmation.account_id,
          dateAd: confirmation.date_ad,
          dateBs: confirmation.date_bs,
          customerName: confirmation.customer_name,
          customerAddress: confirmation.customer_address,
          customerPan: confirmation.customer_pan,
          customerPhone: confirmation.customer_phone,
          openingBalance: confirmation.opening_balance,
          openingBalanceType: confirmation.opening_balance_type,
          netSales: confirmation.net_sales,
          closingBalance: confirmation.closing_balance,
          closingBalanceType: confirmation.closing_balance_type,
          template: confirmation.template,
          notes: confirmation.notes,
          status: 'SAVED'
        });

        if (res.success) {
          setSavedId(res.id);
          showPopupAlert(`Sales Confirmation ${res.confirmationNumber || ''} saved to history.`, 'Confirmation Saved');
          if (onSavedSuccessfully) {
            onSavedSuccessfully(res.id, res.confirmationNumber);
          }
        } else {
          showPopupAlert(res.error || 'Failed to save confirmation.', 'Save Error');
        }
      }
    } catch (err: any) {
      showPopupAlert(err?.message || 'Error occurred while saving confirmation.', 'Error');
    } finally {
      setSavingRecord(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Top Action Bar (Hidden when printing) */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-3 rounded-lg border border-slate-200 shadow-2xs no-print">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded transition-colors w-fit"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Edit Form</span>
        </button>

        <div className="flex flex-wrap items-center gap-2">
          {onOpenSettings && (
            <button
              type="button"
              onClick={onOpenSettings}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded transition-colors shadow-2xs"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-indigo-600" />
              <span>Customize Template / Wording</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleSaveRecord}
            disabled={savingRecord}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded transition-colors shadow-xs"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{savingRecord ? 'Saving...' : savedId ? 'Update Record' : 'Save Record'}</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadPdf}
            disabled={downloadingPdf}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded transition-colors shadow-xs"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{downloadingPdf ? 'Exporting PDF...' : 'Download PDF'}</span>
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-bold text-white bg-rsm-600 hover:bg-rsm-700 rounded transition-colors shadow-xs"
          >
            <Printer className="w-4 h-4" />
            <span>Print Confirmation (A4)</span>
          </button>
        </div>
      </div>

      {/* Printable Sheet (Clean A4 Portrait Design matching the reference) */}
      <div className="bg-slate-100 p-2 sm:p-6 rounded-xl flex justify-center overflow-x-auto print:bg-white print:p-0">
        <div
          ref={documentRef}
          className="bg-white w-[210mm] min-h-[297mm] p-12 mx-auto rounded shadow-sm border border-slate-200 text-slate-900 font-sans text-xs leading-relaxed print:border-none print:shadow-none print:p-8 print:w-full"
          style={{ boxSizing: 'border-box' }}
        >
          {/* 1. Centered Store Header with Logo & Meta */}
          <div className="text-center space-y-1 pb-3">
            <h1 className="text-lg font-bold uppercase tracking-wider text-slate-950 font-serif">
              {businessSettings.business_name || 'NEW RUPANDEHI BOOKS AND STATIONERS'}
            </h1>
            <p className="text-xs text-slate-700 font-medium">
              Wholesale Dealers in All Kinds of School, College Books & Stationery
            </p>
            <p className="text-xs text-slate-600">
              {businessSettings.address || 'Ward No. 4, Butwal, Rupandehi, Lumbini Province, Nepal'}
            </p>
            <div className="text-xs font-mono font-bold text-slate-900 pt-0.5">
              PAN Regd. No: {businessSettings.pan_number || '300670905'}
            </div>
          </div>

          {/* Horizontal Divider */}
          <hr className="border-t-2 border-slate-900 mb-4" />

          {/* 2. Top Meta: Letter Date on Right */}
          <div className="flex items-center justify-between text-xs pb-3">
            <div className="text-[11px] font-mono text-slate-500">
              {confirmation.confirmation_number && (
                <span>Ref: <strong className="text-slate-800">{confirmation.confirmation_number}</strong></span>
              )}
            </div>
            <div className="text-right text-xs">
              <span className="text-slate-600">Date:</span>{' '}
              <strong className="font-mono text-slate-900 font-bold">
                {confirmation.date_bs ? `${confirmation.date_bs} BS` : ''}
                {confirmation.date_ad ? ` (${confirmation.date_ad} AD)` : ''}
              </strong>
            </div>
          </div>

          {/* 3. Customer / Party Addressee */}
          <div className="space-y-0.5 text-xs text-slate-800 pb-3">
            <div className="text-slate-500 font-medium">To,</div>
            <div className="font-bold text-sm text-slate-950">
              M/S {confirmation.customer_name}
            </div>
            {confirmation.customer_address && (
              <div>{confirmation.customer_address}</div>
            )}
            {confirmation.customer_pan && (
              <div className="font-mono font-semibold">
                PAN No: {confirmation.customer_pan}
              </div>
            )}
            {confirmation.customer_phone && (
              <div className="font-mono text-slate-600">
                Contact: {confirmation.customer_phone}
              </div>
            )}
          </div>

          {/* 4. Underlined Subject Line */}
          <div className="text-center py-2.5">
            <span className="font-bold text-xs uppercase tracking-wide underline underline-offset-4 decoration-slate-800 text-slate-950">
              Subject: {substitutePlaceholders(t.subject)}
            </span>
          </div>

          {/* 5. Salutation / Greeting */}
          <div className="font-bold text-xs pt-1.5 text-slate-900">
            {t.greeting}
          </div>

          {/* 6. Body Paragraph 1 (Audit Intro) */}
          {t.body_paragraphs && t.body_paragraphs.length > 0 && (
            <p className="text-justify pt-2 text-slate-800 leading-normal">
              {substitutePlaceholders(t.body_paragraphs[0])}
            </p>
          )}

          {/* 7. Three-Row Financial Table (Opening Balance, Net Sales, Closing Balance) */}
          <table className="w-full border-collapse border border-slate-900 text-xs my-4 shadow-2xs">
            <thead>
              <tr className="bg-slate-100 font-bold border-b border-slate-900 text-slate-900">
                <th className="p-2 border-r border-slate-900 text-center w-12">S.N.</th>
                <th className="p-2 border-r border-slate-900 text-left">Particulars / Transaction Description</th>
                <th className="p-2 text-right w-44">Amount (NPR)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-900 font-sans">
              {/* Row 1: Opening Balance */}
              <tr>
                <td className="p-2 border-r border-slate-900 text-center font-mono text-slate-600">1</td>
                <td className="p-2 border-r border-slate-900 font-medium text-slate-900">
                  {substitutePlaceholders(t.table_labels?.opening_balance || 'Opening Balance')}
                </td>
                <td className="p-2 text-right font-mono font-bold text-slate-900">
                  {openingStr}
                </td>
              </tr>

              {/* Row 2: Net Sales */}
              <tr>
                <td className="p-2 border-r border-slate-900 text-center font-mono text-slate-600">2</td>
                <td className="p-2 border-r border-slate-900 font-medium text-slate-900">
                  {substitutePlaceholders(t.table_labels?.net_sales || 'Net Sales during F/Y')}
                </td>
                <td className="p-2 text-right font-mono font-bold text-slate-900">
                  {netSalesStr}
                </td>
              </tr>

              {/* Row 3: Closing Balance */}
              <tr className="bg-slate-50/80 font-bold">
                <td className="p-2 border-r border-slate-900 text-center font-mono text-slate-700">3</td>
                <td className="p-2 border-r border-slate-900 text-slate-950 font-bold">
                  {substitutePlaceholders(t.table_labels?.closing_balance || 'Closing Balance')}
                </td>
                <td className="p-2 text-right font-mono font-bold text-slate-950">
                  {closingStr}
                </td>
              </tr>
            </tbody>
          </table>

          {/* 8. Additional Body Paragraphs (Instructions & Discrepancies) */}
          {t.body_paragraphs && t.body_paragraphs.slice(1).map((para, idx) => (
            <p key={idx} className="text-justify pt-2 text-slate-800 leading-normal">
              {substitutePlaceholders(para)}
            </p>
          ))}

          {/* 9. Thanking Message */}
          {t.closing_message && (
            <p className="pt-3 text-slate-800 font-medium">
              {substitutePlaceholders(t.closing_message)}
            </p>
          )}

          {/* 10. Store Sign-off & Authorized Signature / Company Seal */}
          <div className="pt-6 flex items-end justify-between">
            <div className="space-y-1">
              <div className="italic text-slate-700">{t.signoff_text}</div>
              <div className="font-bold text-xs text-slate-950">
                For: {businessSettings.business_name || 'NEW RUPANDEHI BOOKS AND STATIONERS'}
              </div>
              <div className="mt-14 pt-1 border-t border-slate-800 w-48 text-center text-[11px] font-semibold text-slate-900">
                {t.signatory_label}
              </div>
            </div>

            {/* Empty Authorized Signature / Company Seal Box */}
            <div className="w-40 h-28 border border-dashed border-slate-400 rounded-md flex flex-col items-center justify-center text-center p-2 text-slate-400 space-y-1">
              <Building className="w-5 h-5 text-slate-300" />
              <span className="text-[10px] uppercase font-semibold tracking-wider">
                {t.seal_label || 'Company Seal / Stamp'}
              </span>
            </div>
          </div>

          {/* 11. Customer Confirmation & Receipt Verification Slip (Bottom block) */}
          {t.confirmation_footer_text && (
            <div className="mt-8 pt-4 border-t-2 border-dashed border-slate-400 text-[11px] space-y-2 text-slate-700">
              <div className="whitespace-pre-line leading-relaxed font-sans">
                {substitutePlaceholders(t.confirmation_footer_text)}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
