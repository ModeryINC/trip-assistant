import type { TrackPoint } from '@/services/gpx/measure';

/**
 * A trip report as one self-contained HTML file (section 13.4): styles inline, photos as
 * data: URLs, the route as a static SVG. Nothing is fetched when it opens, so it works
 * offline, by e-mail or from a USB stick. Built as text: no library to load.
 */
export interface ReportHtml {
  lang: string;
  title: string;
  /** Dates or other line under the title, already formatted. */
  subtitle: string;
  sections: { heading: string; body: string }[];
  /** Accessible name of the route picture. */
  routeLabel: string;
  /** GPX tracks, then the placed entries as dots. */
  routes: TrackPoint[][];
  places: Place[];
  photos: { src: string; alt: string; width: number; height: number }[];
  /** Footer line, e.g. "Trip Assistant · 3 July 2026". */
  footer: string;
}

const escape = (text: string) =>
  text.replace(
    /[<>&"']/g,
    (c) => `&${{ '<': 'lt', '>': 'gt', '&': 'amp', '"': 'quot', "'": 'apos' }[c]};`,
  );

const paragraphs = (body: string) =>
  body
    .split(/\n\s*\n/)
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => `<p>${escape(part).replace(/\n/g, '<br>')}</p>`)
    .join('\n');

export const ROUTE_WIDTH = 640;
export const ROUTE_HEIGHT = 400;
const PAD = 24;

type Place = { lat: number; lng: number };

/**
 * The route flattened into a ROUTE_WIDTH × ROUTE_HEIGHT picture (equirectangular, scaled by
 * the mean latitude: fine for one trip). Lines as SVG points lists, places as centres.
 * null when there is less than two points to draw.
 */
export function projectRoute(routes: TrackPoint[][], places: Place[]) {
  const all = [...routes.flat().map(([lat, lng]) => ({ lat, lng })), ...places];
  if (all.length < 2) return null;
  const mean = (all.reduce((sum, p) => sum + p.lat, 0) / all.length) * (Math.PI / 180);
  const x = (lng: number) => lng * Math.cos(mean);
  const xs = all.map((p) => x(p.lng));
  const ys = all.map((p) => -p.lat);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  const scale = Math.min(
    (ROUTE_WIDTH - 2 * PAD) / (Math.max(...xs) - minX || 1),
    (ROUTE_HEIGHT - 2 * PAD) / (Math.max(...ys) - minY || 1),
  );
  const at = ({ lat, lng }: Place) => ({
    cx: Number((PAD + (x(lng) - minX) * scale).toFixed(1)),
    cy: Number((PAD + (-lat - minY) * scale).toFixed(1)),
  });
  return {
    lines: routes
      .filter((points) => points.length > 1)
      .map((points) =>
        points
          .map(([lat, lng]) => at({ lat, lng }))
          .map(({ cx, cy }) => `${cx},${cy}`)
          .join(' '),
      ),
    dots: places.map(at),
  };
}

export function routeSvg(routes: TrackPoint[][], places: Place[], label: string) {
  const picture = projectRoute(routes, places);
  if (!picture) return '';
  const lines = picture.lines.map((points) => `<polyline points="${points}"/>`).join('');
  const dots = picture.dots.map(({ cx, cy }) => `<circle cx="${cx}" cy="${cy}" r="6"/>`).join('');
  return `<svg class="route" viewBox="0 0 ${ROUTE_WIDTH} ${ROUTE_HEIGHT}" role="img" aria-label="${escape(label)}"><g class="route__line">${lines}</g><g class="route__dots">${dots}</g></svg>`;
}

// The app's paper palette and type (DESIGN.md), written out: the file stands alone.
const STYLE = `
:root{color-scheme:light;--paper:#f0e9d8;--ink:#4a1a0a;--forest:#1a3d1a;--route:#2e6b3d;--copper:#b37646;--line:#d8ccb4}
*{box-sizing:border-box}
body{margin:0;background:var(--paper);color:var(--ink);font:18px/1.6 Georgia,'Times New Roman',serif}
main{max-width:40rem;margin:0 auto;padding:48px 24px 64px}
h1{margin:0;color:var(--forest);font-size:2.5rem;line-height:1.2}
.sub{margin:8px 0 32px;font-style:italic}
h2{margin:40px 0 8px;color:var(--forest);font-size:1.5rem;line-height:1.3}
p{margin:0 0 16px}
.route{display:block;width:100%;height:auto;margin:0 0 32px;background:#e8dfca;border-radius:16px}
.route__line polyline{fill:none;stroke:var(--route);stroke-width:4;stroke-linejoin:round;stroke-linecap:round}
.route__dots circle{fill:var(--copper);stroke:var(--paper);stroke-width:2}
.photos{display:grid;grid-template-columns:repeat(auto-fill,minmax(12rem,1fr));gap:12px;margin:40px 0 0}
.photos img{display:block;width:100%;height:auto;border-radius:12px}
footer{margin-top:48px;padding-top:16px;border-top:1px solid var(--line);font-size:.875rem}
@media print{body{background:#fff}.route{background:none}}
`;

export function reportHtml(report: ReportHtml) {
  const sections = report.sections
    .map((s) => `<section>\n<h2>${escape(s.heading)}</h2>\n${paragraphs(s.body)}\n</section>`)
    .join('\n');
  const photos = report.photos.length
    ? `<div class="photos">${report.photos
        .map(
          (p) =>
            `<img src="${escape(p.src)}" alt="${escape(p.alt)}" width="${p.width}" height="${p.height}" loading="lazy">`,
        )
        .join('')}</div>`
    : '';
  return `<!DOCTYPE html>
<html lang="${escape(report.lang)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(report.title)}</title>
<style>${STYLE}</style>
</head>
<body>
<main>
<h1>${escape(report.title)}</h1>
<p class="sub">${escape(report.subtitle)}</p>
${routeSvg(report.routes, report.places, report.routeLabel)}
${sections}
${photos}
<footer>${escape(report.footer)}</footer>
</main>
</body>
</html>
`;
}

/** A file name from the title: letters kept, characters file systems refuse replaced. */
export const fileName = (title: string, extension: string) =>
  `${title.replace(/[\\/:*?"<>|]+/g, '-').trim() || 'trip'}.${extension}`;
