'use client';

import type { ReactNode } from 'react';
import { useFormStatus } from 'react-dom';

// Botón de envío con estado "enviando": va dentro de un <form>/<ActionForm>.
export function SubmitButton({
  children,
  pendingText = 'Enviando…',
  className,
  disabled,
}: {
  children: ReactNode;
  pendingText?: string;
  className?: string;
  disabled?: boolean;
}) {
  const { pending } = useFormStatus();
  return (
    <button className={className} disabled={pending || disabled} type="submit">
      {pending ? pendingText : children}
    </button>
  );
}
