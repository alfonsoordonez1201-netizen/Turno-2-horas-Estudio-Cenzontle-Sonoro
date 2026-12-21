import type { ReactNode } from 'react';

// Un ícono de producto por categoría (SVG propio, 24×24, trazo currentColor). Sin fotos de stock.
const paths: Record<string, ReactNode> = {
  Cargadores: (
    <>
      <rect height="12" rx="2" width="12" x="6" y="7" />
      <path d="M10 7V3M14 7V3M12 19v3" />
      <path d="M12 10l-2 3h4l-2 3" />
    </>
  ),
  Cables: (
    <>
      <path d="M4 20c0-6 4-4 6-8s2-8 8-8" />
      <rect height="4" rx="1" width="5" x="16" y="2" transform="rotate(45 18 4)" />
      <rect height="3" rx="1" width="4" x="3" y="19" />
    </>
  ),
  Fundas: (
    <>
      <rect height="19" rx="3.5" width="12" x="6" y="2.5" />
      <rect height="5" rx="1.5" width="5" x="8.5" y="5" />
      <path d="M11 18h2" />
    </>
  ),
  Protectores: (
    <>
      <rect height="18" rx="3" width="11" x="6.5" y="3" />
      <path d="M9.5 7l4-2M9.5 11l5-2.5" />
    </>
  ),
  Audio: (
    <>
      <path d="M4 14v-2a8 8 0 0116 0v2" />
      <rect height="6" rx="1.5" width="4" x="3" y="14" />
      <rect height="6" rx="1.5" width="4" x="17" y="14" />
    </>
  ),
  'Baterías externas': (
    <>
      <rect height="12" rx="2" width="16" x="3" y="6" />
      <path d="M21 10v4M8 12h5M10.5 9.5v5" />
    </>
  ),
  Soportes: (
    <>
      <rect height="12" rx="2" width="8" x="8" y="3" />
      <path d="M6 21l3-6h6l3 6M12 15v3" />
    </>
  ),
  Memorias: (
    <>
      <path d="M7 3h7l4 4v14H7z" />
      <path d="M10 6v3M12.5 6v3M15 8v1" />
    </>
  ),
  Herramientas: (
    <>
      <path d="M14.5 6.5a4 4 0 005 5L21 13l-2 2-1.5-1.5L8 23l-3-3 9.5-9.5L13 9a4 4 0 011.5-2.5z" transform="scale(.85) translate(1 -1)" />
    </>
  ),
};

export function CategoryIcon({ category, className = 'size-6' }: { category: string; className?: string }) {
  return (
    <svg
      aria-hidden
      className={className}
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth={1.7}
      viewBox="0 0 24 24"
    >
      {paths[category] ?? <rect height="14" rx="2" width="14" x="5" y="5" />}
    </svg>
  );
}
