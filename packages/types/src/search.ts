export type SearchEntityType =
  | 'tenants'
  | 'rooms'
  | 'invoices'
  | 'payments'
  | 'complaints'
  | 'enquiries'
  | 'guardians';

export interface ISearchResultItem {
  id: string;
  type: SearchEntityType;
  title: string;
  subtitle: string;
  badge?: string;
  href: string;
}

export interface ISearchGroup {
  type: SearchEntityType;
  label: string;
  items: ISearchResultItem[];
}

export interface ISearchResponseData {
  query: string;
  groups: ISearchGroup[];
  total: number;
}
