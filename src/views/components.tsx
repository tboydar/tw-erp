import type { Child } from "hono/jsx";
import { num, ORDER_STATUS_LABEL } from "../lib/format";

export function PageHeader(props: { title: string; children?: Child }) {
  return (
    <div class="page-header">
      <h1>{props.title}</h1>
      <div class="actions">{props.children}</div>
    </div>
  );
}

export function Money(props: { value: number; class?: string }) {
  return <span class={props.class}>{num(props.value)}</span>;
}

export function StatusBadge(props: { status: string }) {
  return <span class={`badge ${props.status}`}>{ORDER_STATUS_LABEL[props.status] ?? props.status}</span>;
}

export function Empty(props: { cols: number; text?: string }) {
  return (
    <tr>
      <td colspan={props.cols} class="empty">
        {props.text ?? "目前沒有資料"}
      </td>
    </tr>
  );
}

export function PostButton(props: {
  action: string;
  label: string;
  confirm?: string;
  variant?: "primary" | "danger";
  small?: boolean;
}) {
  return (
    <form method="post" action={props.action} class="inline" data-confirm={props.confirm}>
      <button type="submit" class={[props.variant, props.small ? "sm" : ""].filter(Boolean).join(" ")}>
        {props.label}
      </button>
    </form>
  );
}

export function Field(props: {
  label: string;
  name: string;
  value?: string | number | null;
  type?: string;
  required?: boolean;
  hint?: string;
  full?: boolean;
  min?: number;
  step?: string;
  placeholder?: string;
}) {
  return (
    <label class={props.full ? "full" : ""}>
      <span>
        {props.label}
        {props.required ? <span class="text-danger"> *</span> : null}
      </span>
      <input
        name={props.name}
        type={props.type ?? "text"}
        value={props.value ?? ""}
        required={props.required}
        min={props.min}
        step={props.step}
        placeholder={props.placeholder}
      />
      {props.hint ? <span class="hint">{props.hint}</span> : null}
    </label>
  );
}
