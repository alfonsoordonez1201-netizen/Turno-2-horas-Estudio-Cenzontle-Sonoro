'use client';

import { useActionState, useEffect, useState, type ReactNode } from 'react';

import type { Outcome } from '@/lib/shop/core';

type Action = (prev: Outcome | null, fd: FormData) => Promise<Outcome>;

/**
 * Formulario de una acción del negocio. Lleva un id de comando propio (doble clic = un solo efecto) y la revisión
 * del registro que la persona estaba viendo. Muestra el resultado o el error con qué hacer.
 */
// randomUUID no existe en navegadores sin conexión segura: se cae a un identificador aleatorio igual de único.
const newId = () =>
  typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => { const r = (Math.random() * 16) | 0; return (c === 'x' ? r : (r & 3) | 8).toString(16); });

export function ActionForm(props: {
  action: Action;
  children: ReactNode;
  hidden?: Record<string, string | number>;
  className?: string;
  /** Se llama con el resultado cuando sale bien (por ejemplo, para vaciar el carrito). */
  onDone?: (o: Extract<Outcome, { ok: true }>) => void;
  onFail?: (o: Extract<Outcome, { ok: false }>) => void;
  quiet?: boolean;
}) {
  const [state, run, pending] = useActionState(props.action, null);
  const [cmd, setCmd] = useState(() => newId());
  const { onDone, onFail } = props;
  useEffect(() => {
    if (!state) return;
    if (state.ok) {
      setCmd(newId());
      onDone?.(state);
    } else {
      if (state.code !== 'rechazado') setCmd(newId());
      onFail?.(state);
    }
  }, [state]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <form action={run} className={props.className} aria-busy={pending}>
      <input type="hidden" name="commandId" value={cmd} />
      {Object.entries(props.hidden ?? {}).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      {props.children}
      {state && !props.quiet && (
        <p role={state.ok ? 'status' : 'alert'} className={`mt-2 text-sm font-medium ${state.ok ? 'text-emerald-700' : 'text-red-700'}`}>
          {state.message}
        </p>
      )}
    </form>
  );
}
