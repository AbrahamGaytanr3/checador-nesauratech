import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { invitationRequestSchema } from "@/lib/validation/team";

type Client = SupabaseClient<Database>;

export type InvitationCode =
  | "invited"
  | "resent"
  | "invalid_body"
  | "not_authenticated"
  | "employee_not_found"
  | "forbidden"
  | "employee_inactive"
  | "missing_email"
  | "invalid_scope"
  | "employee_limit_reached"
  | "account_exists"
  | "already_active"
  | "rate_limited"
  | "service_unavailable"
  | "invite_failed"
  | "link_failed";

export type InvitationResult = {
  status: number;
  body: { ok: boolean; code: InvitationCode; message: string };
};

export type InvitationDeps = {
  /** Cliente con la sesión del admin: RLS y auditoría con el actor correcto. */
  session: Client;
  /** Cliente service role (solo servidor). Se crea al final para no usarlo si no hace falta. */
  getAdmin: () => Client;
  appUrl: string;
  log?: (msg: string, extra?: unknown) => void;
};

const MESSAGES: Record<InvitationCode, string> = {
  invited: "Invitación enviada. La persona recibirá un correo para crear su contraseña.",
  resent: "Invitación reenviada.",
  invalid_body: "Datos inválidos.",
  not_authenticated: "Tu sesión expiró. Inicia sesión de nuevo.",
  employee_not_found: "No encontramos a ese colaborador.",
  forbidden: "Solo un administrador puede invitar.",
  employee_inactive: "El colaborador está dado de baja. Reactívalo antes de invitarlo.",
  missing_email: "Agrega un correo al colaborador antes de invitarlo.",
  invalid_scope: "La sucursal elegida no pertenece a tu empresa.",
  employee_limit_reached:
    "Llegaste al límite de colaboradores con cuenta de tu plan. Da de baja a alguien o mejora tu plan.",
  account_exists: "Este correo ya pertenece a otra cuenta o empresa.",
  already_active: "Esta persona ya activó su cuenta; no hace falta reenviar la invitación.",
  rate_limited: "Se enviaron demasiados correos. Espera unos minutos e intenta de nuevo.",
  service_unavailable:
    "El servidor no tiene configurada la clave de servicio de Supabase. Avisa al administrador del sistema.",
  invite_failed: "No pudimos enviar la invitación. Intenta de nuevo en un momento.",
  link_failed: "No pudimos vincular la cuenta. Intenta de nuevo en un momento.",
};

function result(status: number, code: InvitationCode, message = MESSAGES[code]): InvitationResult {
  return { status, body: { ok: status < 300, code, message } };
}

function isAlreadyRegistered(error: { code?: string; status?: number; message?: string }) {
  return (
    error.code === "email_exists" ||
    error.code === "user_already_exists" ||
    /already (been )?registered/i.test(error.message ?? "")
  );
}

/**
 * Invita (o reinvita) a un colaborador. Pasos (etapa 4B):
 * 1) valida el cuerpo, 2) admin de la empresa (app_is_admin), 3) límite del plan,
 * 4) inviteUserByEmail con service role, 5) vincula con fn_link_invited_user usando la
 * sesión del admin, 6) si la vinculación falla, borra la cuenta recién creada.
 */
export async function handleInvitation(
  deps: InvitationDeps,
  raw: unknown,
): Promise<InvitationResult> {
  const log = deps.log ?? ((msg, extra) => console.error(`[invitations] ${msg}`, extra ?? ""));
  const parsed = invitationRequestSchema.safeParse(raw);
  if (!parsed.success) {
    return result(400, "invalid_body", parsed.error.issues[0]?.message ?? MESSAGES.invalid_body);
  }
  const { employeeId, role, scopeBranchId } = parsed.data;
  const { session } = deps;

  const { data: claims } = await session.auth.getClaims();
  if (!claims?.claims?.sub) return result(401, "not_authenticated");

  // RLS: un admin de otra empresa no ve el registro → 404 (no revela que existe).
  const { data: employee, error: empError } = await session
    .from("employees")
    .select("id, company_id, email, full_name, status, user_id")
    .eq("id", employeeId)
    .maybeSingle();
  if (empError) log("lectura de colaborador", empError);
  if (!employee) return result(404, "employee_not_found");

  const { data: isAdmin } = await session.rpc("app_is_admin", { p_company: employee.company_id });
  if (isAdmin !== true) return result(403, "forbidden");

  if (employee.status !== "active") return result(409, "employee_inactive");
  if (!employee.email) return result(422, "missing_email");

  if (scopeBranchId) {
    const { data: branch } = await session
      .from("branches")
      .select("id")
      .eq("id", scopeBranchId)
      .eq("company_id", employee.company_id)
      .maybeSingle();
    if (!branch) return result(422, "invalid_scope");
  }

  const isResend = employee.user_id !== null;

  if (!isResend) {
    // Verificación previa para no mandar correos que luego se revierten (la BD lo vuelve a validar).
    const [{ data: sub }, { count }] = await Promise.all([
      session
        .from("subscriptions")
        .select("max_employees")
        .eq("company_id", employee.company_id)
        .maybeSingle(),
      session
        .from("employees")
        .select("id", { count: "exact", head: true })
        .eq("company_id", employee.company_id)
        .eq("status", "active")
        .not("user_id", "is", null),
    ]);
    if (sub && (count ?? 0) + 1 > sub.max_employees) {
      return result(409, "employee_limit_reached");
    }
  }

  let admin: Client;
  try {
    admin = deps.getAdmin();
  } catch (e) {
    log("cliente admin no disponible", e instanceof Error ? e.message : e);
    return result(503, "service_unavailable");
  }

  const { data: invited, error: inviteError } = await admin.auth.admin.inviteUserByEmail(
    employee.email,
    {
      redirectTo: `${deps.appUrl}/bienvenida`,
      data: { full_name: employee.full_name },
    },
  );

  if (inviteError || !invited?.user) {
    if (inviteError && isAlreadyRegistered(inviteError)) {
      return isResend ? result(409, "already_active") : result(409, "account_exists");
    }
    if (inviteError?.status === 429) return result(429, "rate_limited");
    log("inviteUserByEmail", inviteError);
    return result(502, "invite_failed");
  }

  const userId = invited.user.id;

  if (isResend) {
    if (userId !== employee.user_id) {
      log("reenvío con usuario distinto", { userId, expected: employee.user_id });
      return result(409, "account_exists");
    }
    return result(200, "resent");
  }

  const { error: linkError } = await session.rpc("fn_link_invited_user", {
    p_user_id: userId,
    p_employee_id: employee.id,
    p_role: role,
    ...(scopeBranchId ? { p_scope_branch_id: scopeBranchId } : {}),
  });

  if (linkError) {
    // Deja el estado consistente: si la cuenta quedó sin empresa, se elimina.
    try {
      const { data: profile } = await admin
        .from("profiles")
        .select("company_id")
        .eq("id", userId)
        .maybeSingle();
      if (!profile?.company_id) {
        const { error: delError } = await admin.auth.admin.deleteUser(userId);
        if (delError) log("no se pudo revertir la cuenta invitada", delError);
      }
    } catch (e) {
      log("error al revertir", e);
    }
    const msg = linkError.message ?? "";
    if (msg.includes("employee_limit_reached")) return result(409, "employee_limit_reached");
    if (msg.includes("account_exists") || msg.includes("employee_already_linked")) {
      return result(409, "account_exists");
    }
    if (msg.includes("employee_inactive")) return result(409, "employee_inactive");
    if (msg.includes("employee_not_found")) return result(404, "employee_not_found");
    log("fn_link_invited_user", linkError);
    return result(500, "link_failed");
  }

  return result(201, "invited");
}
