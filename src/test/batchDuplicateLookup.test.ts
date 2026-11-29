import { describe, expect, it, vi } from 'vitest';
import { supabase } from '@/integrations/supabase/client';
import { checkDuplicateInCollection } from '@/lib/database';

vi.mock('@/integrations/supabase/client', () => ({ supabase: { from: vi.fn() } }));

describe('busca de duplicados sem baixar toda a coleção', () => {
  it('filtra marca e modelo literalmente e mantém comparação de cor', async () => {
    const query = {
      select: vi.fn(), eq: vi.fn(), ilike: vi.fn(),
      abortSignal: vi.fn().mockResolvedValue({ data: [
        { id: 'existing', image_url: 'existing.jpg', item: { real_car_brand: 'Marca_%', real_car_model: 'Modelo_%', collectible_color: 'Azul' } },
      ], error: null }),
    };
    query.select.mockReturnValue(query);
    query.eq.mockReturnValue(query);
    query.ilike.mockReturnValue(query);
    vi.mocked(supabase.from).mockReturnValue(query as never);
    const result = await checkDuplicateInCollection('owner', 'Marca_%', 'Modelo_%', 'azul');
    expect(query.eq).toHaveBeenCalledWith('user_id', 'owner');
    expect(query.ilike).toHaveBeenCalledWith('items.real_car_brand', 'Marca\\_\\%');
    expect(query.ilike).toHaveBeenCalledWith('items.real_car_model', 'Modelo\\_\\%');
    expect(result.isDuplicate).toBe(true);
    expect((await checkDuplicateInCollection('owner', 'Marca_%', 'Modelo_%', 'vermelho')).isDuplicate).toBe(false);
  });
});