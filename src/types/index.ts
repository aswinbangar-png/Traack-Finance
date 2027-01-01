export type ThemePreference = 'light' | 'dark' | 'system';
export type ResolvedTheme = 'light' | 'dark';

export type NavTab =
  | 'dash'
  | 'mem'
  | 'ast'
  | 'mh'
  | 'txn'
  | 'pl'
  | 'calc'
  | 'set';

export type MemberRole = 'Admin' | 'Member' | 'Treasurer';
export type UserRole = 'admin' | 'member';
export type UserStatus = 'active' | 'invited' | 'disabled';

export type AssetCategory = 'Stock' | 'ETF' | 'Gold' | 'Silver' | 'Other';
export type TxnType =
  | 'Contribution'
  | 'Withdrawal'
  | 'Buy'
  | 'Sell'
  | 'Transfer'
  | 'Expense';

export type PaymentMethod =
  | 'UPI'
  | 'Bank Transfer'
  | 'IMPS / NEFT'
  | 'Cash'
  | 'Cheque'
  | 'Other';

export interface NotificationPrefs {
  trades: boolean;
  contributions: boolean;
  withdrawals: boolean;
  transfers: boolean;
  announcements: boolean;
  pushEnabled: boolean;
}

export interface UserDoc {
  uid: string;
  name: string;
  email: string;
  authEmail: string;
  phone: string;
  loginId: string;
  role: UserRole;
  status: UserStatus;
  memberId?: string;
  theme?: ThemePreference;
  notificationPrefs?: NotificationPrefs;
  tourCompleted?: boolean;
  createdAt?: string;
  updatedAt?: string;
  lastLoginAt?: string;
}

export interface InviteDoc {
  email: string;
  name: string;
  phone?: string;
  loginId?: string;
  memberId?: string;
  role: UserRole;
  status: 'pending' | 'claimed';
  invitedByUid: string;
  claimedByUid?: string;
  createdAt: string;
  claimedAt?: string;
}

export interface Member {
  id: string;
  name: string;
  role: MemberRole;
  units: number;
  contrib: number;
  wd: number;
  spent: number;
  joined: string;
  phone?: string;
  email?: string;
  contact?: string;
  loginId?: string;
  linkedUid?: string;
  status: 'active' | 'removed';
  removedAt?: string;
}

export interface NonMember {
  id: string;
  name: string;
}

export interface InvestorShare {
  k: string; // 'm:<id>' or 'n:<name>'
  n: string;
  m: boolean;
  id: string;
  amt: number;
}

export interface AssetEntryLog {
  mode: string;
  d: string;
  items: { n: string; amt: number }[];
}

export interface Asset {
  id: string;
  name: string;
  sym: string;
  cat: AssetCategory;
  sector?: string;
  qty: number;
  cost: number;
  price: number;
  from?: string;
  to?: string;
  inv: InvestorShare[];
  ent?: AssetEntryLog[];
  priceSource?: 'manual' | 'live';
  priceUpdatedBy?: string;
  priceUpdatedAt?: string;
}

export interface TxnSplit {
  id: string;
  n: string;
  amt: number;
  fee?: number;
  balAfter?: number;
}

export interface Transaction {
  id: string;
  seq: number;
  d: string; // YYYY-MM-DD
  d2?: string;
  t: TxnType;
  type: 'contrib' | 'wd' | 'buy' | 'sell' | 'xfer' | 'expense';
  who: string;
  amt: number;
  u: number;
  nav: number;
  mid?: string;
  aid?: string;
  assetName?: string;
  assetSym?: string;
  assetCat?: AssetCategory | 'Cash';
  sector?: string;
  q?: number;
  qty?: number;
  price?: number;
  fee?: number;
  charges?: number;
  total?: number;
  net?: number;
  pnl?: number;
  sellerName?: string;
  broker?: string;
  paymentMethod?: PaymentMethod;
  reference?: string;
  expCat?: string;
  by?: string;
  note?: string;
  tradeTime?: string;
  invs?: TxnSplit[];
  entryMode?: 'manual' | 'system';
  recordedBy?: string;
  editedBy?: string;
  editedAt?: string;
  // Transfer-specific fields
  fromMemberId?: string;
  toMemberId?: string;
  fromMemberName?: string;
  toMemberName?: string;
  transferMode?: 'current' | 'discount';
  marketPrice?: number;
  discountAmt?: number;
}

export interface WithdrawalRequest {
  id: string;
  memberId: string;
  memberName: string;
  requestedByUid: string;
  amount: number;
  date: string;
  note?: string;
  status: 'pending' | 'approved' | 'completed' | 'rejected';
  reviewedBy?: string;
  reviewedAt?: string;
  rejectionReason?: string;
  createdAt: string;
}

export interface PlEntry {
  id: string;
  d: string;
  name: string;
  qty: number;
  buy: number;
  sell: number;
  amt: number;
  w: number;
  l: number;
  t: number;
  seller?: string;
  desc?: string;
  entryMode?: 'manual' | 'auto';
}

export interface AppNotification {
  id: string;
  title: string;
  message: string;
  category: 'trades' | 'contributions' | 'withdrawals' | 'transfers' | 'announcements' | 'account';
  targetTab?: NavTab;
  targetUid?: string | null;
  createdAt: string;
  createdAtMs: number;
  createdByName?: string;
  amount?: number;
  assetSym?: string;
}

export interface AuditLog {
  id: string;
  action: string;
  summary: string;
  actorUid: string;
  actorName: string;
  targetType?: string;
  targetId?: string;
  timestamp: string;
  timestampMs: number;
}

export interface BackupSnapshot {
  id: string;
  label: string;
  createdAt: string;
  createdAtMs: number;
  createdByName: string;
  schemaVersion: string;
  stats: {
    members: number;
    assets: number;
    txns: number;
    pl: number;
    poolValue: number;
  };
  data: PoolState;
}

export interface PoolSettings {
  poolName: string;
  currency: 'INR';
  ltcgExemptionLimit: number;
  defaultBrokerageNote?: string;
  updatedAt?: string;
}

export interface PoolState {
  members: Member[];
  assets: Asset[];
  cash: number;
  txns: Transaction[];
  pl: PlEntry[];
  nm: NonMember[];
  withdrawalRequests: WithdrawalRequest[];
  settings: PoolSettings;
}

export interface CreatedLoginCard {
  name: string;
  loginId: string;
  phone: string;
  email: string;
  pin?: string;
  mode: 'credentials' | 'invite';
}

export interface MarketQuote {
  sym: 'NIFTY' | 'SENSEX';
  name: string;
  exchange: 'NSE' | 'BSE';
  price: number;
  change: number;
  changePct: number;
  prevClose?: number;
  high?: number;
  low?: number;
  updatedAt: string;
  source: 'live';
}

export interface MarketPoint {
  ts: number;
  label: string;
  value: number;
  invested?: number;
}

export interface MarketRange {
  key: '1D' | '1W' | '1M' | '1Y' | 'ALL';
  label: string;
}

export interface ToastMessage {
  id: string;
  text: string;
  tone: 'ok' | 'err' | 'warn' | 'info';
}
