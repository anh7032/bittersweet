export function formatVnd(amount: number): string {
  const formatted = new Intl.NumberFormat("vi-VN", {
    maximumFractionDigits: 0,
  }).format(Math.trunc(amount));
  return `${formatted}\u00A0₫`;
}
