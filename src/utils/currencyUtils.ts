/**
 * Utilitários para trabalhar com moeda (símbolo/código do usuário; sem conversão).
 */

import type { KeyboardTypeOptions } from "react-native";

/** Teclado com separador decimal (no iOS exibe ".", convertido para "," na digitação). */
export const DECIMAL_INPUT_KEYBOARD: KeyboardTypeOptions = "decimal-pad";

const SUPPORTED_CURRENCIES = ["BRL", "USD", "EUR"] as const;
export type AppCurrencyCode = (typeof SUPPORTED_CURRENCIES)[number];

let appCurrency: AppCurrencyCode = "BRL";

const CURRENCY_SYMBOLS: Record<AppCurrencyCode, string> = {
  BRL: "R$",
  USD: "US$",
  EUR: "€",
};

const CURRENCY_LOCALES: Record<AppCurrencyCode, string> = {
  BRL: "pt-BR",
  USD: "en-US",
  EUR: "de-DE",
};

const normalizeCurrencyCode = (code?: string | null): AppCurrencyCode => {
  const upper = String(code || "BRL").trim().toUpperCase();
  return (SUPPORTED_CURRENCIES as readonly string[]).includes(upper)
    ? (upper as AppCurrencyCode)
    : "BRL";
};

/** Define a moeda ativa do app (preferência do usuário logado). */
export const setAppCurrency = (code?: string | null): AppCurrencyCode => {
  appCurrency = normalizeCurrencyCode(code);
  return appCurrency;
};

export const getAppCurrency = (): AppCurrencyCode => appCurrency;

export const getCurrencySymbol = (code?: string | null): string => {
  const resolved = code ? normalizeCurrencyCode(code) : appCurrency;
  return CURRENCY_SYMBOLS[resolved];
};

export const getCurrencyLocale = (code?: string | null): string => {
  const resolved = code ? normalizeCurrencyCode(code) : appCurrency;
  return CURRENCY_LOCALES[resolved];
};

export const getMaskedCurrencyPlaceholder = (code?: string | null): string =>
  `${getCurrencySymbol(code)} •••`;

export const getCurrencyZeroPlaceholder = (code?: string | null): string =>
  `${getCurrencySymbol(code)} 0,00`;

/**
 * Normaliza texto digitado em campos monetários (aceita "." do iOS e exibe ",").
 */
export const sanitizeDecimalInput = (text: string): string => {
  if (!text) return "";

  let cleaned = text.replace(/\./g, ",").replace(/[^\d,]/g, "");

  const commaIndex = cleaned.indexOf(",");
  if (commaIndex === -1) return cleaned;

  const integerPart = cleaned.slice(0, commaIndex);
  const decimalPart = cleaned.slice(commaIndex + 1).replace(/,/g, "");
  return `${integerPart},${decimalPart}`;
};

/**
 * Formatar número com a moeda ativa do app (ou a passada explicitamente).
 */
export const formatCurrency = (
  value: number,
  locale?: string,
  currency?: string,
): string => {
  const amount = Number(value);
  const safeValue = Number.isFinite(amount) ? amount : 0;
  const resolvedCurrency = normalizeCurrencyCode(currency || appCurrency);
  const resolvedLocale = locale || getCurrencyLocale(resolvedCurrency);
  return new Intl.NumberFormat(resolvedLocale, {
    style: "currency",
    currency: resolvedCurrency,
  }).format(safeValue);
};

/**
 * Formatar número para moeda sem o símbolo
 */
export const formatCurrencyWithoutSymbol = (
  value: number,
  locale: string = "pt-BR",
): string => {
  return new Intl.NumberFormat(locale, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
};

/**
 * Converter string de moeda para número
 * Ex: "R$ 1.234,56" / "US$ 1,234.56" -> 1234.56
 */
export const parseCurrency = (value: string): number => {
  if (!value?.trim()) return 0;

  let cleaned = value
    .replace(/US\$|R\$|€|£|\$/gi, "")
    .replace(/\s/g, "")
    .trim();
  if (!cleaned) return 0;

  const hasComma = cleaned.includes(",");
  const hasDot = cleaned.includes(".");

  if (hasComma && hasDot) {
    cleaned = cleaned.replace(/\./g, "").replace(",", ".");
  } else if (hasComma) {
    cleaned = cleaned.replace(",", ".");
  } else if (hasDot) {
    const lastDot = cleaned.lastIndexOf(".");
    const afterDot = cleaned.slice(lastDot + 1);
    if (lastDot !== -1 && afterDot.length > 0 && afterDot.length <= 2) {
      cleaned =
        cleaned.slice(0, lastDot).replace(/\./g, "") + "." + afterDot;
    } else {
      cleaned = cleaned.replace(/\./g, "");
    }
  }

  const parsed = parseFloat(cleaned);
  return Number.isNaN(parsed) ? 0 : parsed;
};

/**
 * Aplicar máscara de moeda enquanto digita
 * Ex: 123456 -> "R$ 1.234,56" (ou símbolo da moeda ativa)
 */
export const applyCurrencyMask = (
  value: string,
  locale?: string,
): string => {
  const numbers = value.replace(/\D/g, "");

  if (!numbers) return getCurrencyZeroPlaceholder();

  const amount = parseFloat(numbers) / 100;
  return formatCurrency(amount, locale || getCurrencyLocale(), getAppCurrency());
};

/**
 * Remover máscara de moeda
 * Ex: "R$ 1.234,56" -> "123456"
 */
export const removeCurrencyMask = (value: string): string => {
  return value.replace(/\D/g, "");
};

/**
 * Validar se é um valor monetário válido
 */
export const isValidCurrency = (value: string): boolean => {
  const parsed = parseCurrency(value);
  return !isNaN(parsed) && parsed >= 0;
};

/**
 * Formatar valor com sinal (+ ou -)
 */
export const formatCurrencyWithSign = (
  value: number,
  type: "income" | "expense",
): string => {
  const formatted = formatCurrency(Math.abs(value));
  return type === "income" ? `+ ${formatted}` : `- ${formatted}`;
};

/**
 * Formatar valor compacto (1.234.567 -> 1,2M)
 */
export const formatCurrencyCompact = (value: number): string => {
  const symbol = getCurrencySymbol();
  if (value >= 1000000) {
    return `${symbol} ${(value / 1000000).toFixed(1).replace(".", ",")}M`;
  }
  if (value >= 1000) {
    return `${symbol} ${(value / 1000).toFixed(1).replace(".", ",")}K`;
  }
  return formatCurrency(value);
};

/**
 * Calcular porcentagem
 */
export const calculatePercentage = (value: number, total: number): number => {
  if (total === 0) return 0;
  return (value / total) * 100;
};

/**
 * Formatar porcentagem
 */
export const formatPercentage = (percentage: number): string => {
  return `${percentage.toFixed(1).replace(".", ",")}%`;
};

/**
 * Calcular e formatar porcentagem
 */
export const formatPercentageOf = (value: number, total: number): string => {
  const percentage = calculatePercentage(value, total);
  return formatPercentage(percentage);
};

/**
 * Calcular diferença percentual entre dois valores
 */
export const calculatePercentageChange = (
  oldValue: number,
  newValue: number,
): number => {
  if (oldValue === 0) return newValue > 0 ? 100 : 0;
  return ((newValue - oldValue) / oldValue) * 100;
};

/**
 * Formatar diferença com sinal
 */
export const formatDifference = (difference: number): string => {
  const sign = difference >= 0 ? "+" : "";
  return `${sign}${formatCurrency(difference)}`;
};

/**
 * Formatar diferença percentual com sinal
 */
export const formatPercentageDifference = (difference: number): string => {
  const sign = difference >= 0 ? "+" : "";
  return `${sign}${formatPercentage(difference)}`;
};

/**
 * Arredondar para duas casas decimais
 */
export const roundToTwoDecimals = (value: number): number => {
  return Math.round(value * 100) / 100;
};

/**
 * Somar valores monetários (evita problemas de precisão)
 */
export const sumCurrency = (...values: number[]): number => {
  const sum = values.reduce((acc, val) => acc + val, 0);
  return roundToTwoDecimals(sum);
};

/**
 * Obter cor baseada no tipo de transação
 */
export const getTransactionColor = (type: "income" | "expense"): string => {
  return type === "income" ? "#B900FF" : "#FF008A";
};

/**
 * Obter cor baseada no saldo (positivo/negativo)
 */
export const getBalanceColor = (balance: number): string => {
  if (balance > 0) return "#B900FF"; // Verde
  if (balance < 0) return "#FF008A"; // Vermelho
  return "#6b6480"; // Cinza
};

export default {
  DECIMAL_INPUT_KEYBOARD,
  sanitizeDecimalInput,
  setAppCurrency,
  getAppCurrency,
  getCurrencySymbol,
  getCurrencyLocale,
  getMaskedCurrencyPlaceholder,
  getCurrencyZeroPlaceholder,
  formatCurrency,
  formatCurrencyWithoutSymbol,
  parseCurrency,
  applyCurrencyMask,
  removeCurrencyMask,
  isValidCurrency,
  formatCurrencyWithSign,
  formatCurrencyCompact,
  calculatePercentage,
  formatPercentage,
  formatPercentageOf,
  calculatePercentageChange,
  formatDifference,
  formatPercentageDifference,
  roundToTwoDecimals,
  sumCurrency,
  getTransactionColor,
  getBalanceColor,
};
