import { describe, expect, it } from 'vitest';
import { personalizeFeed, interestScores } from '@/lib/feedPersonalization';

const history = [{ key: 'seen', topics: ['brand:ferrari'], interest: 5, viewedAt: new Date().toISOString() }];

describe('personalização do feed', () => {
  it('não apresenta novamente conteúdo já visualizado', () => {
    expect(personalizeFeed([{ key: 'seen', topics: [] }, { key: 'new', topics: [] }], history).map(i => i.key)).toEqual(['new']);
  });
  it('aprende interesses e prioriza conteúdo relacionado', () => {
    expect(personalizeFeed([{ key: 'porsche', topics: ['brand:porsche'] }, { key: 'ferrari', topics: ['brand:ferrari'] }], history)[0].key).toBe('ferrari');
  });
  it('não transfere interesses nem visualizações para outra conta', () => {
    expect(personalizeFeed([{ key: 'seen', topics: [] }], []).map(i => i.key)).toEqual(['seen']);
    expect(interestScores([]).size).toBe(0);
  });
  it('remove duplicados mesmo com identificadores de origem compartilhados', () => {
    expect(personalizeFeed([{ key: 'news:url', topics: [] }, { key: 'news:url', topics: [] }], [])).toHaveLength(1);
  });
  it('reserva espaço para descoberta fora do interesse dominante', () => {
    const candidates = [{ key: 'discovery', topics: [] }, ...Array.from({ length: 6 }, (_, i) => ({ key: `f${i}`, topics: ['brand:ferrari'] }))];
    expect(personalizeFeed(candidates, history)[3].key).toBe('discovery');
  });
});