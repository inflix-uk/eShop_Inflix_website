"use client";

import { useEffect, useRef, useState } from "react";
import type { CountryCode } from "libphonenumber-js/min";
import { ChevronDownIcon } from "@heroicons/react/20/solid";
import { PHONE_COUNTRIES } from "@/app/utils/phoneCountries";
import {
  DEFAULT_PHONE_COUNTRY,
  joinPhoneNumber,
  splitPhoneNumber,
} from "@/app/utils/phone";

const DEFAULT_OPTION = PHONE_COUNTRIES.find(
  ({ code }) => code === DEFAULT_PHONE_COUNTRY
)!;

type PhoneNumberInputProps = {
  id: string;
  name: string;
  /** Any saved format; numbers without a country code are treated as UK numbers. */
  value: string;
  /** Receives the number in international format, e.g. "+447911123456". */
  onChange: (value: string) => void;
  error?: string;
  placeholder?: string;
  required?: boolean;
  /** Border, radius and padding, so the field matches the form it sits in. */
  className?: string;
};

export default function PhoneNumberInput({
  id,
  name,
  value,
  onChange,
  error,
  placeholder,
  required,
  className = "rounded-md border border-gray-300",
}: PhoneNumberInputProps) {
  const [{ country, national }, setParts] = useState(() => splitPhoneNumber(value));
  const lastValue = useRef(value);

  // Follow changes made outside this field, such as a saved profile loading.
  useEffect(() => {
    if (value === lastValue.current) return;
    lastValue.current = value;
    setParts(splitPhoneNumber(value));
  }, [value]);

  const update = (nextCountry: CountryCode, nextNational: string) => {
    // A pasted or autofilled "+92 300…" already says which country it is.
    const parts = /^\s*\+\d{6,}/.test(nextNational.replace(/[\s()-]/g, ""))
      ? splitPhoneNumber(nextNational)
      : { country: nextCountry, national: nextNational };
    setParts(parts);
    lastValue.current = joinPhoneNumber(parts.country, parts.national);
    onChange(lastValue.current);
  };

  const selected =
    PHONE_COUNTRIES.find(({ code }) => code === country) ?? DEFAULT_OPTION;

  return (
    <div>
      <div
        className={`flex w-full bg-white shadow-sm focus-within:border-primary focus-within:ring-1 focus-within:ring-primary ${className} ${
          error ? "!border-red-600" : ""
        }`}
      >
        <div className="relative flex shrink-0 items-center gap-1 border-r border-gray-300 pl-3 pr-2 text-base text-gray-900 focus-within:bg-gray-100 sm:text-sm">
          <span aria-hidden>
            {selected.code} +{selected.dialCode}
          </span>
          <ChevronDownIcon className="h-4 w-4 text-gray-500" aria-hidden />
          <select
            aria-label="Country code"
            autoComplete="tel-country-code"
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
            value={selected.code}
            onChange={(e) => update(e.target.value as CountryCode, national)}
          >
            <option value={DEFAULT_OPTION.code}>
              {DEFAULT_OPTION.name} (+{DEFAULT_OPTION.dialCode})
            </option>
            {PHONE_COUNTRIES.filter((option) => option !== DEFAULT_OPTION).map(
              ({ code, name: countryName, dialCode }) => (
                <option key={code} value={code}>
                  {countryName} (+{dialCode})
                </option>
              )
            )}
          </select>
        </div>
        <input
          id={id}
          name={name}
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          className="block w-full min-w-0 flex-1 rounded-r-md border-0 bg-transparent px-3 py-2 text-base text-gray-900 placeholder:text-gray-400 focus:ring-0 sm:text-sm"
          placeholder={placeholder}
          value={national}
          onChange={(e) => update(country, e.target.value)}
          required={required}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-error` : undefined}
        />
      </div>
      {error && (
        <p id={`${id}-error`} className="mt-2 text-sm text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}
