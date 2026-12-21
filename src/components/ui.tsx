import type { ReactNode } from 'react';

// The app-page pieces every dashboard, list, admin and detail page uses (_system-docs/design.md §3–4). They read the
// project's tokens (bg-brand, font-display), so a new look in globals.css restyles every page at once.

export const button = {
  primary:
    'inline-flex items-center justify-center gap-2 rounded-md bg-brand px-4 py-2 text-sm font-semibold text-white shadow-sm outline-none transition-colors hover:bg-brand-dark focus-visible:ring-2 focus-visible:ring-brand/40 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50',
  secondary:
    'inline-flex items-center justify-center gap-2 rounded-md border border-zinc-300 bg-white px-4 py-2 text-sm font-semibold text-zinc-800 outline-none transition-colors hover:border-brand hover:text-brand focus-visible:ring-2 focus-visible:ring-brand/40 disabled:cursor-not-allowed disabled:opacity-50',
};
export const input =
  'mt-1.5 w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-base outline-none transition-colors focus:border-brand focus:ring-2 focus:ring-brand/20';

/** An app page: the soft surface, the title row (title, one line, the main action), then the content. */
export function AppPage(props: {
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="min-h-[70dvh] bg-zinc-50">
      <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0">
            <h1 className="font-display text-3xl font-bold uppercase tracking-tight sm:text-4xl">{props.title}</h1>
            {props.description && <p className="mt-1 text-zinc-600">{props.description}</p>}
          </div>
          {props.action}
        </div>
        <div className="mt-8 grid gap-6">{props.children}</div>
      </main>
    </div>
  );
}

/** A white card; `title` (with `action` on its right) gives it a header row. */
export function Card(props: {
  title?: ReactNode;
  action?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section
      className={`min-w-0 rounded-lg border border-zinc-300 bg-white shadow-sm ${props.className ?? ''}`}
    >
      {props.title && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 bg-zinc-100/70 px-4 py-3 sm:px-6">
          <h2 className="font-display text-lg font-semibold uppercase tracking-wide">{props.title}</h2>
          {props.action}
        </div>
      )}
      <div className="p-4 sm:p-6">{props.children}</div>
    </section>
  );
}

/** One figure of a dashboard: put 2–4 in `grid gap-4 sm:grid-cols-2 lg:grid-cols-4`. */
export function Stat(props: { label: ReactNode; value: ReactNode; hint?: ReactNode }) {
  return (
    <div className="rounded-lg border border-zinc-300 border-t-4 border-t-brand bg-white p-5 shadow-sm">
      <p className="font-code text-xs font-medium uppercase tracking-wide text-zinc-600">{props.label}</p>
      <p className="mt-2 font-code text-3xl font-bold tabular-nums">{props.value}</p>
      {props.hint && <p className="mt-1 text-sm text-zinc-600">{props.hint}</p>}
    </div>
  );
}

const tones = {
  green: 'bg-accent text-ink ring-ok-ink/30',
  amber: 'bg-warn text-zinc-950 ring-amber-700/30',
  red: 'bg-danger text-white ring-danger',
  blue: 'bg-brand text-white ring-brand',
  gray: 'bg-zinc-200 text-zinc-700 ring-zinc-400/40',
};
/** A status pill, solid so it reads at a glance: green (lime) = available/done/paid, amber = pending/few left, red = reserved/overdue/out, blue = new/in progress, gray = draft. */
export function Badge(props: { tone?: keyof typeof tones; children: ReactNode }) {
  return (
    <span
      className={`inline-flex items-center rounded-sm px-2 py-0.5 font-code text-xs font-bold uppercase tracking-wide ring-1 ring-inset ${tones[props.tone ?? 'gray']}`}
    >
      {props.children}
    </span>
  );
}

/** What an empty list or a first-run dashboard shows: a title, one line of help and the action that fills it. */
export function EmptyState(props: { title: ReactNode; text?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-4 py-12 text-center">
      <div className="rounded-md bg-brand/10 p-3 text-brand">
        <svg
          aria-hidden
          className="size-6"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.8}
          viewBox="0 0 24 24"
        >
          <path d="M12 5v14M5 12h14" strokeLinecap="round" />
        </svg>
      </div>
      <p className="mt-4 font-medium">{props.title}</p>
      {props.text && <p className="mt-1 max-w-sm text-sm text-zinc-600">{props.text}</p>}
      {props.action && <div className="mt-5">{props.action}</div>}
    </div>
  );
}
