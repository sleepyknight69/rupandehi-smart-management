import React from 'react';
import { Shield, FileCheck } from 'lucide-react';

export const TermsOfService: React.FC = () => {
  return (
    <div className="bg-white p-6 rounded-lg border border-slate-200 shadow-2xs space-y-6 max-w-4xl text-xs text-slate-700 leading-relaxed">
      <div className="border-b border-slate-200 pb-3">
        <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
          <FileCheck className="w-4 h-4 text-rsm-600" />
          <span>Terms of Service — Rupandehi Smart Management (RSM)</span>
        </h2>
        <p className="text-[11px] text-slate-500 mt-0.5">
          Effective Operating Date: 2026/2083 BS • Entity: New Rupandehi Books and Stationers
        </p>
      </div>

      <section className="space-y-2">
        <h3 className="font-semibold text-slate-900 text-sm">1. Scope of Use</h3>
        <p>
          Rupandehi Smart Management (RSM) is a dedicated, private enterprise accounting and inventory system constructed solely for the operational management of New Rupandehi Books and Stationers, located at Ward No. 4, Butwal, Rupandehi, Nepal. Access is restricted to authorized company administrators and designated staff members.
        </p>
      </section>

      <section className="space-y-2">
        <h3 className="font-semibold text-slate-900 text-sm">2. Accounting & Statutory Record Integrity</h3>
        <p>
          All transactions recorded within this system—including wholesale sales invoices, supplier purchase bills, payment and receipt vouchers, and credit/debit notes—must adhere strictly to double-entry bookkeeping standards and the tax compliance mandates of the Inland Revenue Department (IRD) of Nepal (PAN: 300670905). Fiscal-year closures and reopening actions are irreversibly logged in the system audit trail.
        </p>
      </section>

      <section className="space-y-2">
        <h3 className="font-semibold text-slate-900 text-sm">3. Trade Secrets & Wholesale Pricing</h3>
        <p>
          Wholesale purchase discount schedules, publisher cost rates, retailer credit limits, and inventory valuation metrics stored within this software are confidential commercial assets of New Rupandehi Books and Stationers. Unauthorized reproduction, extraction, or disclosure of catalog pricing is prohibited.
        </p>
      </section>

      <section className="space-y-2">
        <h3 className="font-semibold text-slate-900 text-sm">4. Data Backups & Administrator Responsibility</h3>
        <p>
          The system administrator is responsible for maintaining secure backup snapshots, safeguarding bootstrap authentication credentials, verifying administrator email addresses, and performing reviewed fiscal-year carry-forward reconciliations.
        </p>
      </section>
    </div>
  );
};
