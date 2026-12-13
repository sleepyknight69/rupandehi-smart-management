import React from 'react';
import { Building2, ChevronRight, QrCode, Smartphone, Wallet } from 'lucide-react';
import { Modal } from './Modal';
import { PaymentProviderConfig } from '../services/fonepayQr';

interface PaymentProviderPickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  providers: PaymentProviderConfig[];
  onSelect: (provider: PaymentProviderConfig) => void;
}

const iconForProvider = (provider: PaymentProviderConfig) => {
  if (provider.kind === 'esewa' || provider.kind === 'khalti') return Wallet;
  if (provider.id.includes('bank')) return Building2;
  return Smartphone;
};

const kindLabel = (provider: PaymentProviderConfig) => {
  if (provider.kind === 'esewa') return 'eSewa wallet';
  if (provider.kind === 'khalti') return 'Khalti wallet';
  if (provider.id.includes('bank')) return 'Bank QR';
  return 'Custom QR';
};

export const PaymentProviderPickerModal: React.FC<PaymentProviderPickerModalProps> = ({
  isOpen,
  onClose,
  providers,
  onSelect,
}) => {
  const enabledProviders = providers.filter((provider) => provider.enabled !== false && provider.template.trim());

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Other Payment QR"
      subtitle="Choose a configured wallet or bank QR"
      size="sm"
    >
      {enabledProviders.length === 0 ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-center">
          <QrCode className="mx-auto h-8 w-8 text-amber-600" />
          <p className="mt-2 text-sm font-semibold text-amber-800">No other QR configured</p>
          <p className="mt-1 text-xs leading-5 text-amber-700">
            Add eSewa, Khalti, or a bank QR string in{' '}
            <strong>Settings → Profile &amp; Tax → Dynamic Payment QR</strong>.
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {enabledProviders.map((provider) => {
            const Icon = iconForProvider(provider);
            return (
              <button
                key={provider.id}
                type="button"
                onClick={() => onSelect(provider)}
                className="group flex w-full items-center gap-3 rounded-xl border border-slate-200 bg-white p-3 text-left transition-all hover:-translate-y-0.5 hover:border-purple-200 hover:shadow-sm"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-50 text-slate-600 ring-1 ring-slate-200">
                  <Icon className="h-4 w-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[12.5px] font-semibold text-slate-800">
                    {provider.label}
                  </span>
                  <span className="mt-0.5 block text-[10px] text-slate-500">
                    {kindLabel(provider)}
                  </span>
                </span>
                <ChevronRight className="h-4 w-4 shrink-0 text-slate-300 transition-transform group-hover:translate-x-0.5 group-hover:text-purple-500" />
              </button>
            );
          })}
        </div>
      )}
    </Modal>
  );
};
