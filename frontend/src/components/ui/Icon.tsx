import type { SVGProps } from 'react';

const paths: Record<string, string> = {
  dashboard: 'M3 3h7v9H3zM14 3h7v5h-7zM14 12h7v9h-7zM3 16h7v5H3z',
  datasets: 'M4 6c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3Zm0 0v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3',
  network: 'M5 5m-2 0a2 2 0 1 0 4 0a2 2 0 1 0-4 0M19 5m-2 0a2 2 0 1 0 4 0a2 2 0 1 0-4 0M12 19m-2 0a2 2 0 1 0 4 0a2 2 0 1 0-4 0M7 5h10M6 7l5 10M18 7l-5 10',
  railway: 'M7 3h10a2 2 0 0 1 2 2v9a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3V5a2 2 0 0 1 2-2Zm-2 7h14M9 21l1.5-4M15 21l-1.5-4M9 14h.01M15 14h.01',
  urban: 'M5 4h14a1 1 0 0 1 1 1v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a1 1 0 0 1 1-1Zm-1 7h16M8 18v2M16 18v2M8 14.5h.01M16 14.5h.01',
  optimize: 'M13 2 4 14h7l-1 8 9-12h-7l1-8Z',
  compare: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  benchmark: 'M3 3v18h18M7 15l4-4 3 3 6-6',
  history: 'M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5M12 7v5l3 3',
  menu: 'M4 6h16M4 12h16M4 18h16',
  download: 'M12 3v12m0 0-4-4m4 4 4-4M4 17v3h16v-3',
  play: 'M7 4v16l13-8L7 4Z',
  stop: 'M6 6h12v12H6z',
  trash: 'M4 7h16M10 11v6M14 11v6M5 7l1 13h12l1-13M9 7V4h6v3',
  refresh: 'M4 4v6h6M20 20v-6h-6M5.6 15A8 8 0 0 0 19 17M18.4 9A8 8 0 0 0 5 7',
  plus: 'M12 5v14M5 12h14',
  upload: 'M12 21V9m0 0-4 4m4-4 4 4M4 7V4h16v3',
  external: 'M14 4h6v6M20 4l-9 9M18 14v6H4V6h6',
  zoomIn: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14Zm0 4v6m-3-3h6m5 10-4.3-4.3',
  zoomOut: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14Zm-3 7h6m5 10-4.3-4.3',
  fit: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5',
};

export type IconName = keyof typeof paths;

export function Icon({ name, className = 'h-4 w-4', ...rest }: { name: IconName } & SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className} {...rest}>
      <path d={paths[name]} />
    </svg>
  );
}
