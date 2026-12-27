'use client';

import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { hydrateRegionalFromAppConfig } from '@/lib/regional';
import type { IAppConfigPublic } from '@pg/types';

export const DEFAULT_CONFIG: Partial<IAppConfigPublic> = {
  pgName: 'PG Management',
  roomPricing: {
    sharing2: 8000,
    sharing3: 6500,
    sharing4: 5000,
  },
  primaryColor: '#f59e0b',
};

export function useAppConfigPublic() {
  return useQuery({
    queryKey: ['appConfig', 'public'],
    queryFn: () =>
      api
        .get('app-config')
        .json<{ success: boolean; data: IAppConfigPublic }>()
        .then((res) => {
          hydrateRegionalFromAppConfig(res.data);
          return res.data;
        }),
    staleTime: 5 * 60 * 1000,
    placeholderData: DEFAULT_CONFIG as IAppConfigPublic,
  });
}
