import React from 'react';
import type { LicenseStatus } from '../../services/licenseService';
import { AlertTriangle } from 'lucide-react';

interface Props {
  status: LicenseStatus;
  onManage?: () => void;
}

export const LicenseBanner: React.FC<Props> = ({ status, onManage }) => {
  if (status.level !== 'warning') return null;
  return (
    <div className="bg-amber-500 text-amber-950 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-sm font-medium shrink-0 z-40">
      <div className="flex items-center gap-2">
        <AlertTriangle className="w-4 h-4 shrink-0" />
        <span>{status.message}</span>
      </div>
      {onManage && (
        <button
          type="button"
          onClick={onManage}
          className="underline font-semibold hover:no-underline text-xs"
        >
          Gerenciar contrato
        </button>
      )}
    </div>
  );
};
