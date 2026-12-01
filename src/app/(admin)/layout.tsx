import { Suspense, type ReactNode } from "react";
import { AuthLoading } from "@/components/auth/AuthLoading";
import { AdminShell } from "@/components/layout/AdminShell";
import { requireManager } from "@/lib/auth/guards";
import { roleLabel } from "@/lib/auth/labels";
import { createSupabaseServerClient } from "@/lib/supabase/server";

async function AdminGate({ children }: { children: ReactNode }) {
  const ctx = await requireManager();

  const supabase = await createSupabaseServerClient();
  const { data: branches } = await supabase
    .from("branches")
    .select("id, name")
    .eq("status", "active")
    .order("name");

  const scope = ctx.branchScope;
  const visible = (branches ?? []).filter(
    (b) => scope === "all" || (Array.isArray(scope) && scope.includes(b.id)),
  );

  return (
    <AdminShell
      companyName={ctx.company.name}
      userName={ctx.fullName ?? ctx.email ?? "Usuario"}
      roleLabel={roleLabel(ctx)}
      branches={visible}
      hasEmployee={ctx.employee !== null}
      isAdmin={ctx.isAdmin}
    >
      {children}
    </AdminShell>
  );
}

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<AuthLoading />}>
      <AdminGate>{children}</AdminGate>
    </Suspense>
  );
}
