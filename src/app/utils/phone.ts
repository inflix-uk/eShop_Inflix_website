import {
  AsYouType,
  parsePhoneNumberFromString,
  type CountryCode,
} from "libphonenumber-js/min";

export const DEFAULT_PHONE_COUNTRY: CountryCode = "GB";

export const INVALID_PHONE_MESSAGE =
  "Enter a valid phone number and check the country code";

/** True for any valid number. Numbers without a country code are read as UK numbers. */
export function isValidPhoneNumber(value: string | null | undefined): boolean {
  return (
    parsePhoneNumberFromString(value ?? "", DEFAULT_PHONE_COUNTRY)?.isValid() ??
    false
  );
}

/** Guernsey, Jersey and the Isle of Man share +44, so UK mobiles can be detected as theirs. */
function toPickerCountry(country: CountryCode | undefined): CountryCode | undefined {
  return country === "GG" || country === "JE" || country === "IM" ? "GB" : country;
}

/** Split a saved number into the picker's country and the rest of the number. */
export function splitPhoneNumber(value: string): {
  country: CountryCode;
  national: string;
} {
  const typed = new AsYouType(DEFAULT_PHONE_COUNTRY);
  typed.input(value);
  const parsed = typed.getNumber();
  if (!value.trim().startsWith("+") || !parsed) {
    return { country: DEFAULT_PHONE_COUNTRY, national: value };
  }
  return {
    country:
      toPickerCountry(parsed.country ?? parsed.getPossibleCountries()[0]) ??
      DEFAULT_PHONE_COUNTRY,
    national: parsed.nationalNumber,
  };
}

/** Combine the picker's country and what was typed into one international number. */
export function joinPhoneNumber(country: CountryCode, national: string): string {
  if (!national.trim()) return "";
  const typed = new AsYouType(country);
  typed.input(national);
  return typed.getNumber()?.number ?? national.trim();
}
