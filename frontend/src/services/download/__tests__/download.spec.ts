import { describe, expect, it, vi } from 'vitest';

import { download, fileName } from '..';

describe('fileName', () => {
  it('keeps the title readable in plain ASCII', () => {
    expect(fileName('Połoniny we mgle', 'html')).toBe('Poloniny we mgle.html');
    expect(fileName('Zażółć gęślą jaźń: dzień 1/2', 'gpx')).toBe(
      'Zazolc gesla jazn- dzien 1-2.gpx',
    );
    expect(fileName('Łódź 🚣', 'gpx')).toBe('Lodz.gpx');
  });

  it('falls back to "trip" when nothing is left', () => {
    expect(fileName('  ', 'html')).toBe('trip.html');
    expect(fileName('🏔️', 'html')).toBe('trip.html');
  });
});

describe('download', () => {
  it('clicks a link to the file, named from the title', () => {
    URL.createObjectURL = vi.fn<(blob: Blob) => string>(() => 'blob:x');
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      expect(this.download).toBe('Bieszczady.gpx');
      expect(this.isConnected).toBe(true);
    });
    download('<gpx/>', 'application/gpx+xml', 'Bieszczady', 'gpx');
    expect(click).toHaveBeenCalledOnce();
    expect(document.querySelector('a')).toBeNull();
  });
});
