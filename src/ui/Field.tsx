import {
  useId,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";
import { cn } from "@/lib/utils";
import { Pill } from "./bits";
import { ChevronDown } from "./icons";

const BOX =
  "w-full min-h-12 rounded-md border-[1.5px] border-edge bg-surface px-3.5 text-[1.0625rem] text-ink transition-colors hover:border-ink focus-visible:border-ink focus-visible:outline-accent focus-visible:outline-offset-0 aria-invalid:border-bad disabled:opacity-60";

interface Wrap {
  label: string;
  hint?: ReactNode;
  error?: string | null;
  className?: string;
}
/** Label, control, hint and error, wired together for assistive technology. */
function Shell({
  label,
  hint,
  error,
  className,
  children,
}: Wrap & { children: (a: { id: string; "aria-invalid"?: true; "aria-describedby"?: string }) => ReactNode }) {
  const id = useId();
  const help = !!hint && (!error || typeof hint !== "string"); // a hint you can press stays, because it may fix the error
  const note = [error && `${id}-e`, help && `${id}-h`].filter(Boolean).join(" ") || undefined;
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block text-[0.9375rem] font-semibold">
        {label}
      </label>
      {children({ id, "aria-invalid": error ? true : undefined, "aria-describedby": note })}
      {error && (
        <p id={`${id}-e`} className="mt-1.5 text-[0.9375rem] font-medium text-bad">
          {error}
        </p>
      )}
      {help && (
        <p id={`${id}-h`} className="mt-1.5 text-[0.9375rem] text-soft">
          {hint}
        </p>
      )}
    </div>
  );
}

export function Input({
  label,
  hint,
  error,
  className,
  prefix,
  inputClass,
  ...p
}: Wrap & { prefix?: string; inputClass?: string } & Omit<InputHTMLAttributes<HTMLInputElement>, "prefix" | "id">) {
  return (
    <Shell {...{ label, hint, error, className }}>
      {(a) =>
        prefix ? (
          <div className="flex">
            <span className="num grid min-h-12 place-items-center rounded-l-md border-[1.5px] border-r-0 border-edge bg-tint px-3.5 text-ink">
              {prefix}
            </span>
            <input {...a} {...p} className={cn(BOX, "rounded-l-none", inputClass)} />
          </div>
        ) : (
          <input {...a} {...p} className={cn(BOX, inputClass)} />
        )
      }
    </Shell>
  );
}
export function Textarea({
  label,
  hint,
  error,
  className,
  ...p
}: Wrap & Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "id">) {
  return (
    <Shell {...{ label, hint, error, className }}>
      {(a) => <textarea {...a} rows={3} {...p} className={cn(BOX, "block resize-y py-3 leading-normal")} />}
    </Shell>
  );
}
export function Select({
  label,
  hint,
  error,
  className,
  children,
  ...p
}: Wrap & Omit<SelectHTMLAttributes<HTMLSelectElement>, "id">) {
  return (
    <Shell {...{ label, hint, error, className }}>
      {(a) => (
        <div className="relative">
          <select {...a} {...p} className={cn(BOX, "appearance-none pr-10")}>
            {children}
          </select>
          <ChevronDown className="pointer-events-none absolute right-3.5 top-1/2 size-4 -translate-y-1/2 text-ink" />
        </div>
      )}
    </Shell>
  );
}

/** A short either/or choice. Real radio buttons underneath. */
export function Choice<T extends string>({
  legend,
  value,
  options,
  onChange,
  hideLegend,
}: {
  legend: string;
  value: T;
  options: { value: T; label: ReactNode }[];
  onChange: (v: T) => void;
  hideLegend?: boolean;
}) {
  const name = useId();
  return (
    <fieldset className="min-w-0">
      <legend className={hideLegend ? "sr-only" : "mb-1.5 text-[0.9375rem] font-semibold"}>{legend}</legend>
      <div className="inline-flex max-w-full flex-wrap gap-1 rounded-[1.4rem] bg-tint p-1">
        {options.map((o) => (
          <label
            key={o.value}
            className="relative isolate grid min-h-10 cursor-pointer place-items-center rounded-full px-4 text-[0.9375rem] font-semibold text-soft transition-colors hover:text-ink has-checked:text-on-strong has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink"
          >
            {o.value === value && <Pill group={name} className="bg-strong" />}
            <input
              type="radio"
              name={name}
              value={o.value}
              checked={o.value === value}
              onChange={() => onChange(o.value)}
              className="absolute inset-0 cursor-pointer opacity-0"
            />
            {o.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
