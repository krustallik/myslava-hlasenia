import { afterEach, describe, expect, it, vi } from 'vitest';
import { countVisit } from '@/api/countVisit';

const send = vi.fn();
vi.stubGlobal('fetch', send);

/** How the browser came to the page; an old one does not say. */
const cameBy = (type?: string) =>
  vi.spyOn(performance, 'getEntriesByType').mockReturnValue(type ? [{ type } as PerformanceNavigationTiming] : []);

afterEach(() => vi.clearAllMocks());

describe('counting the openings of the site', () => {
  it('sends only that somebody opened it', () => {
    cameBy('navigate');
    send.mockResolvedValue(new Response(null, { status: 204 }));
    countVisit();
    expect(send.mock.calls).toEqual([['/api/visits', { method: 'POST', keepalive: true }]]);
  });

  it.each(['reload', 'back_forward', undefined])('does not take %s for another opening', (type) => {
    cameBy(type);
    countVisit();
    expect(send).not.toHaveBeenCalled();
  });

  it('never bothers the visitor when it fails', async () => {
    cameBy('navigate');
    const failure = Promise.reject(new TypeError('Failed to fetch'));
    send.mockReturnValue(failure);
    const unhandled = vi.fn();
    process.on('unhandledRejection', unhandled);
    countVisit();
    await new Promise((resolve) => setTimeout(resolve, 10));
    process.off('unhandledRejection', unhandled);
    expect(unhandled).not.toHaveBeenCalled();
  });
});
