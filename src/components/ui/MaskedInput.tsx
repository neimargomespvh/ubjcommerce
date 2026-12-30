import React from 'react';
import { applyMask, type MaskType } from '../../utils/masks';

export interface MaskedInputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value'> {
  mask: MaskType;
  value: string;
  onValueChange: (masked: string) => void;
  digitsMax?: number;
}

export const MaskedInput: React.FC<MaskedInputProps> = ({
  mask,
  value,
  onValueChange,
  digitsMax,
  className,
  ...rest
}) => {
  return (
    <input
      {...rest}
      className={className}
      value={value}
      inputMode={
        ['uf', 'ie'].includes(mask)
          ? 'text'
          : 'numeric'
      }
      onChange={(e) => {
        onValueChange(applyMask(mask, e.target.value, digitsMax));
      }}
    />
  );
};
