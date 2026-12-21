// Código de barras dibujado en SVG a partir del texto (decorativo: el SKU legible va siempre al lado).
function widths(code: string): number[] {
  const out = [2, 1, 2]; // guarda inicial
  for (const ch of code.toUpperCase()) {
    const c = ch.charCodeAt(0);
    out.push(1 + (c % 3), 1 + ((c >> 2) % 3), 1 + ((c >> 4) % 2), 1 + ((c >> 1) % 3));
  }
  out.push(2, 1, 2); // guarda final
  return out;
}

export function Barcode({ code, className = '' }: { code: string; className?: string }) {
  const w = widths(code);
  let x = 0;
  const bars: { x: number; w: number }[] = [];
  w.forEach((n, i) => {
    if (i % 2 === 0) bars.push({ x, w: n });
    x += n;
  });
  return (
    <svg aria-hidden className={className} fill="currentColor" preserveAspectRatio="none" viewBox={`0 0 ${x} 40`}>
      {bars.map((b, i) => (
        <rect height="40" key={i} width={b.w} x={b.x} />
      ))}
    </svg>
  );
}
