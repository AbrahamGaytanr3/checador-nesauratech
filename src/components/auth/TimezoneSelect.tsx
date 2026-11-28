import { Select } from "@/components/ui";
import { MEXICO_TIMEZONES } from "@/lib/validation/auth";
import type { ComponentProps } from "react";

export function TimezoneSelect(props: ComponentProps<typeof Select>) {
  const current = typeof props.defaultValue === "string" ? props.defaultValue : undefined;
  const known = MEXICO_TIMEZONES.some((t) => t.value === current);
  return (
    <Select {...props}>
      {current && !known && <option value={current}>{current}</option>}
      {MEXICO_TIMEZONES.map((t) => (
        <option key={t.value} value={t.value}>
          {t.label}
        </option>
      ))}
    </Select>
  );
}
