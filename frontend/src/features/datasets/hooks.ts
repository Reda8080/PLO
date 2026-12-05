import { useQuery } from '@tanstack/react-query';
import { api } from '../../api/endpoints';
import { qk } from '../../api/queryKeys';
import type { Mode } from '../../api/types';

export function useDatasets(mode?: Mode) {
  return useQuery({ queryKey: qk.datasets(mode), queryFn: () => api.listDatasets(mode) });
}

export function useDataset(id: number | null | undefined, include?: 'vehicles') {
  return useQuery({
    queryKey: qk.dataset(id ?? -1, include),
    queryFn: () => api.getDataset(id as number, include),
    enabled: id != null && id > 0,
  });
}
