export type SearchEntityType =
  | 'tenant'
  | 'room'
  | 'invoice'
  | 'complaint'
  | 'payment'
  | 'enquiry'
  | 'electricity'
  | 'asset'
  | 'visitor'
  | 'guardian';

export interface SearchResultItem {
  id: string;
  entityType: SearchEntityType;
  title: string;
  subtitle: string;
  href: string;
  status?: string;
  statusLabel?: string;
  meta?: Record<string, string | number | boolean | null | undefined>;
}

export interface SearchResultGroup {
  type: SearchEntityType;
  label: string;
  items: SearchResultItem[];
  total: number;
}

export interface GlobalSearchResponse {
  query: string;
  groups: SearchResultGroup[];
  totalCount: number;
  enabledTypes: SearchEntityType[];
}
