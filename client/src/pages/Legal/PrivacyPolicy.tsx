import React from 'react';
import { Shield, Lock } from 'lucide-react';

export const PrivacyPolicy: React.FC = () => {
  return (
    <div className="bg-white p-6 rounded-lg border border-slate-200 shadow-2xs space-y-6 max-w-4xl text-xs text-slate-700 leading-relaxed">
      <div className="border-b border-slate-200 pb-3">
        <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
          <Lock className="w-4 h-4 text-rsm-600" />
          <span>Privacy & Data Protection Policy</span>
        </h2>
        <p className="text-[11px] text-slate-500 mt-0.5">
          Entity: New Rupandehi Books and Stationers, Butwal • Application: RSM
        </p>
      </div>

      <section className="space-y-2">
        <h3 className="font-semibold text-slate-900 text-sm">1. Customer & Supplier Data Stored</h3>
        <p>
          RSM collects and stores business contact details necessary for commercial wholesale invoicing in Nepal. This includes customer and publisher legal names, phone numbers, WhatsApp numbers, PAN/VAT identifiers, bank account references, and registered business addresses.
        </p>
      </section>

      <section className="space-y-2">
        <h3 className="font-semibold text-slate-900 text-sm">2. Security & Credential Protection</h3>
        <p>
          Administrator passwords are encrypted using one-way bcrypt hashing with individual salt rounds. Authentication sessions are governed by cryptographically signed JWT bearer tokens, sliding-window rate limiting, and server-side revocation on logout or password changes.
        </p>
      </section>

      <section className="space-y-2">
        <h3 className="font-semibold text-slate-900 text-sm">3. No Third-Party Data Sharing</h3>
        <p>
          Data stored within RSM is never sold, leased, or shared with third-party advertisers, data aggregators, or external AI services. All operational data remains strictly under local enterprise ownership.
        </p>
      </section>

      <section className="space-y-2">
        <h3 className="font-semibold text-slate-900 text-sm">4. Data Deletion Protocol</h3>
        <p>
          In compliance with enterprise privacy guidelines, authorized administrators may execute a total system purge or delete historical accounts that do not have active statutory tax obligations.
        </p>
      </section>
    </div>
  );
};
