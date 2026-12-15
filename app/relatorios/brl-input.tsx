"use client";

import type { ComponentPropsWithoutRef } from "react";
import { isBrlInputDraft, settleBrlInput } from "@/lib/report-validation";

type Props = Omit<ComponentPropsWithoutRef<"input">, "type" | "inputMode" | "value" | "onChange"> & {
  value: string;
  onValueChange: (value: string) => void;
};

export default function BrlInput({ value, onValueChange, onFocus, onBlur, ...props }: Props) {
  return <input {...props} type="text" inputMode="decimal" value={value} onFocus={(event) => {
    if (!props.readOnly && value.includes(".")) onValueChange(value.replaceAll(".", ""));
    onFocus?.(event);
  }} onChange={(event) => {
    const typed = event.target.value.trim();
    // Reject the whole invalid edit (including pasted text); don't turn an invalid amount into a different number.
    if (isBrlInputDraft(typed)) onValueChange(typed);
  }} onBlur={(event) => {
    if (!props.readOnly) onValueChange(settleBrlInput(event.currentTarget.value));
    onBlur?.(event);
  }} />;
}
