import type { Metadata } from "next";
import Link from "next/link";
import { StageNotice } from "@/components/layout/StageNotice";
import { Button, Field, Input, Select } from "@/components/ui";

export const metadata: Metadata = { title: "Registrar empresa" };

export default function RegistroPage() {
  return (
    <>
      <h1 className="text-2xl font-bold">Registrar mi empresa</h1>
      <p className="text-ink-muted mt-1 mb-6 text-sm">
        Crea tu cuenta de administrador y la primera sucursal.
      </p>
      <StageNotice stage="etapa 4 (alta de empresa)" what="registro de empresas" />
      <form className="flex flex-col gap-4">
        <fieldset className="flex flex-col gap-4">
          <legend className="text-ink-muted mb-2 text-sm font-semibold">Tus datos</legend>
          <Field label="Nombre completo">
            {(p) => <Input name="full_name" autoComplete="name" required {...p} />}
          </Field>
          <Field label="Correo electrónico">
            {(p) => <Input type="email" name="email" autoComplete="email" required {...p} />}
          </Field>
          <Field label="Contraseña" hint="Mínimo 10 caracteres.">
            {(p) => (
              <Input
                type="password"
                name="password"
                autoComplete="new-password"
                minLength={10}
                required
                {...p}
              />
            )}
          </Field>
        </fieldset>
        <fieldset className="flex flex-col gap-4">
          <legend className="text-ink-muted mb-2 text-sm font-semibold">Tu empresa</legend>
          <Field label="Nombre de la empresa">
            {(p) => <Input name="company_name" autoComplete="organization" required {...p} />}
          </Field>
          <Field label="Primera sucursal" hint="Puedes agregar más después.">
            {(p) => <Input name="branch_name" defaultValue="Matriz" required {...p} />}
          </Field>
          <Field label="Zona horaria">
            {(p) => (
              <Select name="timezone" defaultValue="America/Mexico_City" {...p}>
                <option value="America/Mexico_City">Centro (Ciudad de México)</option>
                <option value="America/Monterrey">Centro (Monterrey)</option>
                <option value="America/Cancun">Sureste (Cancún)</option>
                <option value="America/Mazatlan">Pacífico (Mazatlán)</option>
                <option value="America/Chihuahua">Chihuahua</option>
                <option value="America/Tijuana">Noroeste (Tijuana)</option>
              </Select>
            )}
          </Field>
        </fieldset>
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" name="accept" required className="accent-primary mt-1 size-4" />
          <span>
            Acepto el aviso de privacidad y los términos del servicio{" "}
            <span className="text-ink-muted">(texto pendiente de revisión legal)</span>.
          </span>
        </label>
        <Button type="submit" size="lg" disabled>
          Crear cuenta
        </Button>
      </form>
      <p className="text-ink-muted mt-6 text-center text-sm">
        ¿Ya tienes cuenta?{" "}
        <Link href="/login" className="text-primary font-medium hover:underline">
          Inicia sesión
        </Link>
      </p>
    </>
  );
}
