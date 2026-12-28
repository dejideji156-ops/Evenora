// Currencies a person can pick for their own records: every currency the device knows about,
// not a fixed list. Billing currencies come from the exchange-rate list and the payment services.
function allCurrencies(): { code: string; label: string }[] {
  let codes: string[];
  try {
    codes = Intl.supportedValuesOf("currency");
  } catch {
    codes = ["USD", "EUR", "GBP", "NGN"];
  }
  return codes.map((code) => ({ code, label: currencyLabel(code) })).sort((a, b) => a.label.localeCompare(b.label));
}

export function currencyLabel(code: string): string {
  try {
    const name = new Intl.DisplayNames(undefined, { type: "currency" }).of(code);
    return name && name !== code ? `${name} (${code})` : code;
  } catch {
    return code;
  }
}

export const currencyChoices = allCurrencies();
