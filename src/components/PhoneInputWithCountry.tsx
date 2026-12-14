import React, { useEffect, useState } from 'react';
import {
  WORLD_COUNTRIES,
  applyDialCodePrefix,
  detectCountryCodeFromPhone,
  getCountryByCode,
} from '../lib/countries.ts';

interface PhoneInputWithCountryProps {
  value: string;
  onChange: (nextPhone: string) => void;
  defaultCountryCode?: string;
  countryCode?: string;
  onCountryCodeChange?: (nextCode: string) => void;
  required?: boolean;
  placeholder?: string;
  className?: string;
}

export const PhoneInputWithCountry: React.FC<PhoneInputWithCountryProps> = ({
  value,
  onChange,
  defaultCountryCode = 'US',
  countryCode,
  onCountryCodeChange,
  required,
  placeholder,
  className = '',
}) => {
  const [internalCountry, setInternalCountry] = useState<string>(() =>
    detectCountryCodeFromPhone(value, countryCode || defaultCountryCode)
  );

  const activeCountryCode = countryCode || internalCountry;
  const activeCountry = getCountryByCode(activeCountryCode);

  useEffect(() => {
    if (!countryCode && value) {
      const detected = detectCountryCodeFromPhone(value, internalCountry);
      if (detected !== internalCountry) {
        setInternalCountry(detected);
      }
    }
  }, [value, countryCode, internalCountry]);

  const handleCountrySelect = (nextCode: string) => {
    const prevDial = activeCountry.dialCode;
    const nextDial = getCountryByCode(nextCode).dialCode;

    if (!countryCode) {
      setInternalCountry(nextCode);
    }
    onCountryCodeChange?.(nextCode);

    const updated = applyDialCodePrefix(value, prevDial, nextDial);
    onChange(updated);
  };

  return (
    <div className={`flex items-stretch gap-2 ${className}`}>
      <select
        aria-label="Country dialing code"
        value={activeCountryCode}
        onChange={(e) => handleCountrySelect(e.target.value)}
        className="w-[140px] sm:w-[165px] shrink-0 min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 text-xs sm:text-sm text-slate-900 dark:text-white"
      >
        {WORLD_COUNTRIES.map((c) => (
          <option key={c.code} value={c.code}>
            {c.code} ({c.dialCode}) · {c.name}
          </option>
        ))}
      </select>
      <input
        required={required}
        type="tel"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder || `${activeCountry.dialCode} 415 555 0148`}
        className="flex-1 min-w-0 min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white"
      />
    </div>
  );
};
