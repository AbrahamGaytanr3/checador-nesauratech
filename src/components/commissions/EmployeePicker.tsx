"use client";

import { useMemo, useState } from "react";
import { Button, Input } from "@/components/ui";

export type PickerEmployee = { id: string; name: string; code: string; branch: string };

/**
 * Selector de varios colaboradores: buscador, filtro por sucursal y casillas.
 * Las casillas marcadas viajan en el formulario como `employeeIds` (una por colaborador).
 */
export function EmployeePicker({
  employees,
  defaultSelected,
  error,
  max,
}: {
  employees: PickerEmployee[];
  defaultSelected: string[];
  error?: string;
  max: number;
}) {
  const [selected, setSelected] = useState<Set<string>>(() => new Set(defaultSelected));
  const [query, setQuery] = useState("");
  const [branch, setBranch] = useState("");

  const branches = useMemo(() => [...new Set(employees.map((e) => e.branch))].filter(Boolean).sort(), [employees]);
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return employees.filter(
      (e) =>
        (branch === "" || e.branch === branch) &&
        (q === "" || e.name.toLowerCase().includes(q) || e.code.toLowerCase().includes(q)),
    );
  }, [employees, query, branch]);

  function toggle(id: string, on: boolean) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  }
  function selectVisible() {
    setSelected((prev) => new Set([...prev, ...visible.map((e) => e.id)]));
  }
  function clearVisible() {
    const ids = new Set(visible.map((e) => e.id));
    setSelected((prev) => new Set([...prev].filter((id) => !ids.has(id))));
  }

  const over = selected.size > max;
  return (
    <fieldset className="border-line flex flex-col gap-2 rounded-xl border p-3" aria-describedby="picker-count">
      <legend className="text-ink px-1 text-sm font-medium">Colaboradores</legend>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <Input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Buscar por nombre o código"
          aria-label="Buscar colaborador"
        />
        <select
          value={branch}
          onChange={(e) => setBranch(e.target.value)}
          aria-label="Filtrar por sucursal"
          className="border-line bg-surface text-ink block min-h-11 w-full rounded-xl border px-3 text-base"
        >
          <option value="">Todas las sucursales</option>
          {branches.map((b) => (
            <option key={b} value={b}>
              {b}
            </option>
          ))}
        </select>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" size="sm" variant="outline" onClick={selectVisible} disabled={visible.length === 0}>
          Elegir los {visible.length} visibles
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={clearVisible} disabled={selected.size === 0}>
          Quitar los visibles
        </Button>
        <span id="picker-count" className={over ? "text-danger text-sm font-medium" : "text-ink-muted text-sm"} aria-live="polite">
          {selected.size} {selected.size === 1 ? "elegido" : "elegidos"} (máximo {max})
        </span>
      </div>
      <ul className="border-line max-h-56 divide-y divide-slate-100 overflow-y-auto rounded-lg border">
        {visible.length === 0 && <li className="text-ink-muted p-3 text-sm">Nadie coincide con la búsqueda.</li>}
        {visible.map((e) => (
          <li key={e.id}>
            <label className="flex min-h-11 cursor-pointer items-center gap-3 px-3 py-1.5 text-sm">
              <input
                type="checkbox"
                className="size-5"
                checked={selected.has(e.id)}
                onChange={(ev) => toggle(e.id, ev.target.checked)}
              />
              <span className="flex-1">
                <span className="font-medium">{e.name}</span>{" "}
                <span className="text-ink-muted">({e.code})</span>
                <span className="text-ink-muted block text-xs">{e.branch}</span>
              </span>
            </label>
          </li>
        ))}
      </ul>
      {/* Los elegidos que el filtro oculta también se envían. */}
      {[...selected]
        .filter((id) => !visible.some((e) => e.id === id))
        .map((id) => (
          <input key={id} type="hidden" name="employeeIds" value={id} />
        ))}
      {visible
        .filter((e) => selected.has(e.id))
        .map((e) => (
          <input key={e.id} type="hidden" name="employeeIds" value={e.id} />
        ))}
      {error && (
        <p role="alert" className="text-danger text-xs font-medium">
          {error}
        </p>
      )}
    </fieldset>
  );
}
