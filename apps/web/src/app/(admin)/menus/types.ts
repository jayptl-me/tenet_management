import type { IMenuItem } from '@pg/types';

export interface MenuDayRecord {
  _id: string;
  date: string;
  meals: {
    breakfast?: IMenuItem[];
    lunch?: IMenuItem[];
    snacks?: IMenuItem[];
    dinner?: IMenuItem[];
  };
  /** Derived by the office: the date is today or later (menus.ts:33-41). */
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
}
