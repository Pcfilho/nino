import { queryKeys } from './queryClient';

describe('queryKeys', () => {
  it('compõe chaves hierárquicas', () => {
    expect(queryKeys.example.detail('42')).toEqual(['app', 'example', 'detail', '42']);
    expect(queryKeys.example.list({ page: 1 })).toEqual(['app', 'example', 'list', { page: 1 }]);
  });
});
