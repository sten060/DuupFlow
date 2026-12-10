/* ══════════════════════════════════════════════════════════════════════
 * Champs de formulaire — UN seul style pour Input, Select, Textarea.
 * ----------------------------------------------------------------------
 * Arrondi 8 px (rounded-field), bordure standard, fond surface, 40 px de haut,
 * texte 14 px. Focus : bordure primaire + halo. Erreur : bordure danger.
 *
 * <Field label hint error> enveloppe un champ avec son libellé et son message.
 *
 * Doc : docs/design-system.md#champs
 * ══════════════════════════════════════════════════════════════════════ */

import { forwardRef, useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";
import { cx } from "./cx";

export function fieldClasses({ invalid = false, className }: { invalid?: boolean; className?: string } = {}) {
  return cx(
    "w-full rounded-field border bg-surface px-3 text-sm text-ink placeholder:text-ink-muted/70",
    "transition-[border-color,box-shadow] duration-150",
    "focus:outline-none focus:border-primary focus:ring-4 focus:ring-primary/15",
    "disabled:cursor-not-allowed disabled:bg-subtle disabled:text-ink-muted",
    invalid ? "border-danger focus:border-danger focus:ring-danger/15" : "border-line hover:border-line-strong",
    className,
  );
}

type Invalid = { invalid?: boolean };

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & Invalid>(function Input(
  { invalid, className, ...rest },
  ref,
) {
  return <input ref={ref} aria-invalid={invalid || undefined} className={fieldClasses({ invalid, className: cx("h-10", className) })} {...rest} />;
});

export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement> & Invalid>(function Select(
  { invalid, className, children, ...rest },
  ref,
) {
  return (
    <select ref={ref} aria-invalid={invalid || undefined} className={fieldClasses({ invalid, className: cx("h-10 pr-8", className) })} {...rest}>
      {children}
    </select>
  );
});

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement> & Invalid>(function Textarea(
  { invalid, className, rows = 4, ...rest },
  ref,
) {
  return <textarea ref={ref} rows={rows} aria-invalid={invalid || undefined} className={fieldClasses({ invalid, className: cx("py-2.5 leading-relaxed", className) })} {...rest} />;
});

/** Libellé + champ + aide/erreur. Le champ reçoit l'id via la fonction enfant
 *  ou il suffit de mettre le champ dedans (le <label> l'englobe alors). */
export function Field({
  label,
  hint,
  error,
  className,
  children,
}: {
  label?: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  className?: string;
  children: ReactNode | ((id: string) => ReactNode);
}) {
  const id = useId();
  return (
    <div className={cx("flex flex-col gap-1.5", className)}>
      {label && (
        <label htmlFor={id} className="text-sm font-medium text-ink">
          {label}
        </label>
      )}
      {typeof children === "function" ? children(id) : children}
      {error ? <p className="text-xs text-danger">{error}</p> : hint ? <p className="text-xs text-ink-muted">{hint}</p> : null}
    </div>
  );
}
