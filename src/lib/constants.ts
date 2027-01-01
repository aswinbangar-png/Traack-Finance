import type { AssetCategory, NotificationPrefs, PaymentMethod, PoolSettings } from '../types';

export const APP_NAME = 'Traack Finance';
export const APP_TAGLINE = 'Shared Investment Pool & Portfolio Ledger';
export const APP_VERSION = '2.0.0';

export const STORAGE_KEYS = {
  poolState: 'traack.pool.v1',
  theme: 'traack.theme',
  remember: 'traack.remember',
  savedId: 'traack.savedId',
  recentAssets: 'traack.recentAssets',
  notifState: 'traack.notifState',
  tourDone: 'traack.tourDone',
} as const;

export const ASSET_CATEGORIES: AssetCategory[] = ['Stock', 'ETF', 'Gold', 'Silver', 'Other'];

export const CATEGORY_COLORS: Record<string, string> = {
  Cash: '#64748b',
  Stock: '#1d4ed8',
  ETF: '#0284c7',
  Gold: '#d97706',
  Silver: '#475569',
  Other: '#0f766e',
};

export const MEMBER_PALETTE = [
  '#1d4ed8',
  '#059669',
  '#0284c7',
  '#d97706',
  '#0f766e',
  '#475569',
  '#be123c',
  '#4338ca',
];

export const SECTORS = [
  'Auto',
  'Banking',
  'Capital Goods',
  'Cement',
  'Chemicals',
  'Commercial & Transport Services',
  'Construction',
  'Consumer Durables',
  'Consumer Services',
  'Financial Services',
  'FMCG',
  'Healthcare',
  'IT',
  'Media',
  'Metal',
  'Oil & Gas',
  'Power',
  'Realty',
  'Retail',
  'Telecommunications',
  'Others',
] as const;

export const EXPENSE_CATEGORIES = [
  'DP / AMC Charges',
  'Taxes & Stamp Duty',
  'Brokerage Adjustment',
  'Bank / Platform Fee',
  'Audit / Advisory Fee',
  'Other Expense',
] as const;

export const PAYMENT_METHODS: PaymentMethod[] = [
  'UPI',
  'Bank Transfer',
  'IMPS / NEFT',
  'Cash',
  'Cheque',
  'Other',
];

export const DEFAULT_NOTIF_PREFS: NotificationPrefs = {
  trades: true,
  contributions: true,
  withdrawals: true,
  transfers: true,
  announcements: true,
  pushEnabled: false,
};

export const DEFAULT_POOL_SETTINGS: PoolSettings = {
  poolName: 'Traack Investment Pool',
  currency: 'INR',
  ltcgExemptionLimit: 125000,
  defaultBrokerageNote: 'Brokerage split equally among participating members',
};

export const DEFAULT_POOL_STATE = {
  members: [],
  assets: [],
  cash: 0,
  txns: [],
  pl: [],
  nm: [],
  withdrawalRequests: [],
  settings: DEFAULT_POOL_SETTINGS,
};

export const POPULAR_INDIAN_ASSETS: { name: string; sym: string; cat: AssetCategory; sector: string }[] = [
  { name: 'Reliance Industries', sym: 'RELIANCE', cat: 'Stock', sector: 'Oil & Gas' },
  { name: 'TCS', sym: 'TCS', cat: 'Stock', sector: 'IT' },
  { name: 'HDFC Bank', sym: 'HDFCBANK', cat: 'Stock', sector: 'Banking' },
  { name: 'ICICI Bank', sym: 'ICICIBANK', cat: 'Stock', sector: 'Banking' },
  { name: 'Infosys', sym: 'INFY', cat: 'Stock', sector: 'IT' },
  { name: 'State Bank of India', sym: 'SBIN', cat: 'Stock', sector: 'Banking' },
  { name: 'Bharti Airtel', sym: 'BHARTIARTL', cat: 'Stock', sector: 'Telecommunications' },
  { name: 'ITC', sym: 'ITC', cat: 'Stock', sector: 'FMCG' },
  { name: 'Larsen & Toubro', sym: 'LT', cat: 'Stock', sector: 'Construction' },
  { name: 'Bajaj Finance', sym: 'BAJFINANCE', cat: 'Stock', sector: 'Financial Services' },
  { name: 'Axis Bank', sym: 'AXISBANK', cat: 'Stock', sector: 'Banking' },
  { name: 'Hindustan Unilever', sym: 'HINDUNILVR', cat: 'Stock', sector: 'FMCG' },
  { name: 'Kotak Mahindra Bank', sym: 'KOTAKBANK', cat: 'Stock', sector: 'Banking' },
  { name: 'Tata Motors', sym: 'TATAMOTORS', cat: 'Stock', sector: 'Auto' },
  { name: 'Sun Pharma', sym: 'SUNPHARMA', cat: 'Stock', sector: 'Healthcare' },
  { name: 'Maruti Suzuki', sym: 'MARUTI', cat: 'Stock', sector: 'Auto' },
  { name: 'Titan Company', sym: 'TITAN', cat: 'Stock', sector: 'Consumer Durables' },
  { name: 'UltraTech Cement', sym: 'ULTRACEMCO', cat: 'Stock', sector: 'Cement' },
  { name: 'NTPC', sym: 'NTPC', cat: 'Stock', sector: 'Power' },
  { name: 'Wipro', sym: 'WIPRO', cat: 'Stock', sector: 'IT' },
  { name: 'Nippon India Nifty 50 BeES', sym: 'NIFTYBEES', cat: 'ETF', sector: 'Financial Services' },
  { name: 'Nippon India Junior BeES', sym: 'JUNIORBEES', cat: 'ETF', sector: 'Financial Services' },
  { name: 'Nippon India Gold BeES', sym: 'GOLDBEES', cat: 'ETF', sector: 'Others' },
  { name: 'Nippon India Silver BeES', sym: 'SILVERBEES', cat: 'ETF', sector: 'Others' },
  { name: 'Motilal Oswal Nasdaq 100 ETF', sym: 'MON100', cat: 'ETF', sector: 'IT' },
  { name: 'Physical Gold (24K)', sym: 'GOLD24K', cat: 'Gold', sector: 'Others' },
  { name: 'Sovereign Gold Bond', sym: 'SGB', cat: 'Gold', sector: 'Others' },
  { name: 'Physical Silver (999)', sym: 'SILVER999', cat: 'Silver', sector: 'Others' },
];
