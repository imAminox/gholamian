const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'] as const;

export function toPersianDigits(input: number | string): string {
  return String(input).replace(/\d/g, (digit) => PERSIAN_DIGITS[Number(digit)]);
}

export function formatToman(amount: number): string {
  const formatted = new Intl.NumberFormat('en-US').format(Math.max(0, Math.round(amount)));
  return `${toPersianDigits(formatted)} تومان`;
}

export function formatNumberFa(num: number): string {
  return toPersianDigits(new Intl.NumberFormat('en-US').format(num));
}
