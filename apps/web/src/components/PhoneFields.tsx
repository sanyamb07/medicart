import { COUNTRIES } from "../lib/countries";
import { dialCode } from "../lib/phone";

// Country, then phone number with that country's code already in front.
export default function PhoneFields({
  country,
  phone,
  onCountry,
  onPhone,
  countryError,
  phoneError,
}: {
  country: string;
  phone: string;
  onCountry: (code: string) => void;
  onPhone: (value: string) => void;
  countryError?: string;
  phoneError?: string;
}) {
  const typedCode = /^\s*(\+|00)/.test(phone); // they wrote the code themselves
  return (
    <>
      <label className="block">
        <span className="label">Country</span>
        <select required className="input" autoComplete="country" value={country} onChange={(e) => onCountry(e.target.value)}>
          {COUNTRIES.map((c) => (
            <option key={c.code} value={c.code}>
              {c.name} {dialCode(c.code) && `(+${dialCode(c.code)})`}
            </option>
          ))}
        </select>
        {countryError && (
          <span role="alert" className="mt-1 block text-sm text-red-700">
            {countryError}
          </span>
        )}
      </label>
      <label className="block">
        <span className="label">Phone number</span>
        <span className="flex items-stretch gap-2">
          {!typedCode && (
            <span className="flex shrink-0 items-center rounded-lg border border-ink-200 bg-ink-50 px-3 font-medium text-ink-700 tabular" data-testid="dial-code">
              +{dialCode(country)}
            </span>
          )}
          <input
            required
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            maxLength={24}
            placeholder={country === "IN" ? "10-digit mobile number" : "Your WhatsApp number"}
            className="input min-w-0 flex-1 tabular"
            value={phone}
            onChange={(e) => onPhone(e.target.value)}
          />
        </span>
        {phoneError ? (
          <span role="alert" className="mt-1 block text-sm text-red-700">
            {phoneError}
          </span>
        ) : (
          <span className="mt-1 block text-xs text-ink-500">Use the number you have WhatsApp on.</span>
        )}
      </label>
    </>
  );
}
