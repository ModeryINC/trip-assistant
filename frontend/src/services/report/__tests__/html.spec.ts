import { describe, expect, it } from 'vitest';

import { fileName, reportHtml, routeSvg, type ReportHtml } from '../html';

const report: ReportHtml = {
  lang: 'pl',
  title: 'Bieszczady <3',
  subtitle: '1–3 lipca 2026',
  sections: [{ heading: 'Tarnica & połoniny', body: 'Mgła.\nWiatr.\n\nPotem słońce.' }],
  routeLabel: 'Trasa wyprawy',
  routes: [
    [
      [49.07, 22.72, 1200, null],
      [49.08, 22.74, 1346, null],
    ],
  ],
  places: [{ lat: 49.075, lng: 22.73 }],
  photos: [{ src: 'data:image/webp;base64,AAAA', alt: 'Tarnica', width: 960, height: 720 }],
  footer: 'Trip Assistant',
};

describe('reportHtml', () => {
  const html = reportHtml(report);

  it('is one document with everything inline: no external styles, scripts or images', () => {
    expect(html.startsWith('<!DOCTYPE html>')).toBe(true);
    expect(html).toContain('<html lang="pl">');
    expect(html).toContain('<style>');
    expect(html).not.toMatch(/<link|<script|src="http|url\(http/);
    expect(html).toContain('src="data:image/webp;base64,AAAA"');
  });

  it('escapes the text and keeps paragraphs and line breaks', () => {
    expect(html).toContain('<title>Bieszczady &lt;3</title>');
    expect(html).toContain('<h2>Tarnica &amp; połoniny</h2>');
    expect(html).toContain('<p>Mgła.<br>Wiatr.</p>\n<p>Potem słońce.</p>');
  });

  it('draws the route and the places, named for screen readers', () => {
    expect(html).toContain('aria-label="Trasa wyprawy"');
    expect(html).toMatch(/<polyline points="[\d.]+,[\d.]+ [\d.]+,[\d.]+"\/>/);
    expect(html).toContain('<circle');
  });
});

describe('routeSvg', () => {
  it('is empty with nothing to draw', () => {
    expect(routeSvg([], [{ lat: 49, lng: 22 }], 'x')).toBe('');
  });

  it('fits the points inside the picture', () => {
    const svg = routeSvg(
      [],
      [
        { lat: 49, lng: 22 },
        { lat: 50, lng: 23 },
      ],
      'x',
    );
    const numbers = [...svg.matchAll(/c[xy]="([\d.]+)"/g)].map((m) => Number(m[1]));
    expect(Math.min(...numbers)).toBeGreaterThanOrEqual(24);
    expect(Math.max(...numbers)).toBeLessThanOrEqual(616);
  });
});

it('fileName keeps letters and replaces what file systems refuse', () => {
  expect(fileName('Bieszczady: dzień 1/2', 'html')).toBe('Bieszczady- dzień 1-2.html');
  expect(fileName('  ', 'html')).toBe('trip.html');
});
