import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from 'react';

type FieldShellProps = {
  id?: string;
  label?: string;
  description?: string;
  error?: string;
  required?: boolean;
  children: ReactNode;
};

export function Field({ id, label, description, error, required, children }: FieldShellProps) {
  return (
    <div className="inx-field">
      {label ? (
        <label className="inx-label" htmlFor={id}>
          {label}
          {required ? <span aria-hidden> *</span> : null}
        </label>
      ) : null}
      {description ? <p className="inx-caption">{description}</p> : null}
      {children}
      {error ? (
        <p className="inx-error-text" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export type TextInputProps = InputHTMLAttributes<HTMLInputElement> & {
  label?: string;
  description?: string;
  error?: string;
};

export function TextInput({ id, label, description, error, className, required, ...rest }: TextInputProps) {
  return (
    <Field id={id} label={label} description={description} error={error} required={required}>
      <input
        id={id}
        className={['inx-input', error ? 'inx-input--error' : '', className ?? ''].filter(Boolean).join(' ')}
        required={required}
        aria-invalid={Boolean(error)}
        {...rest}
      />
    </Field>
  );
}

export type TextSelectProps = SelectHTMLAttributes<HTMLSelectElement> & {
  label?: string;
  description?: string;
  error?: string;
};

export function TextSelect({
  id,
  label,
  description,
  error,
  className,
  required,
  children,
  ...rest
}: TextSelectProps) {
  return (
    <Field id={id} label={label} description={description} error={error} required={required}>
      <select
        id={id}
        className={['inx-select', error ? 'inx-select--error' : '', className ?? ''].filter(Boolean).join(' ')}
        required={required}
        aria-invalid={Boolean(error)}
        {...rest}
      >
        {children}
      </select>
    </Field>
  );
}

export type TextTextareaProps = TextareaHTMLAttributes<HTMLTextAreaElement> & {
  label?: string;
  description?: string;
  error?: string;
};

export function TextTextarea({
  id,
  label,
  description,
  error,
  className,
  required,
  ...rest
}: TextTextareaProps) {
  return (
    <Field id={id} label={label} description={description} error={error} required={required}>
      <textarea
        id={id}
        className={['inx-textarea', error ? 'inx-textarea--error' : '', className ?? '']
          .filter(Boolean)
          .join(' ')}
        required={required}
        aria-invalid={Boolean(error)}
        {...rest}
      />
    </Field>
  );
}
