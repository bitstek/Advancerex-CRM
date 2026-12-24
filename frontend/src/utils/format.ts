export function formatDateTime(value: string): string {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return date.toLocaleString();
}

const currencyFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

export function formatCurrency(value: number): string {
  return currencyFormatter.format(value);
}

/** Compact Indian currency, e.g. 6840000 -> "₹68.4L". */
export function formatCompactCurrency(value: number): string {
  if (value >= 1_00_00_000) {
    return `₹${trimZeros((value / 1_00_00_000).toFixed(2))}Cr`;
  }

  if (value >= 1_00_000) {
    return `₹${trimZeros((value / 1_00_000).toFixed(1))}L`;
  }

  return formatCurrency(value);
}

export function formatLongDate(date: Date): string {
  return new Intl.DateTimeFormat("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(date);
}

export function initials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

function trimZeros(value: string): string {
  return value.replace(/\.0+$/, "");
}
