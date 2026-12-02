#!/usr/bin/env bash
# Etapa 7: busca secretos en el repositorio y en el bundle del cliente (.next/static).
# Uso: npm run build && bash scripts/scan-secrets.sh
set -uo pipefail
cd "$(dirname "$0")/.."
FAIL=0

# 1) Patrones de claves en archivos versionados (se excluyen lockfile y este script).
PATTERN='sb_secret_[A-Za-z0-9_-]{10,}|eyJ[A-Za-z0-9_-]{20,}\.eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{10,}|-----BEGIN [A-Z ]*PRIVATE KEY-----|SUPABASE_SERVICE_ROLE_KEY\s*=\s*[^\s$"<]+'
echo "== 1. Repositorio (git grep) =="
if git grep -nIE "$PATTERN" -- . ':!package-lock.json' ':!scripts/scan-secrets.sh' ':!docs/REPORTE_SEGURIDAD.md' ':!.env.example'; then
  echo "❌ Posibles secretos en archivos versionados"; FAIL=1
else
  echo "✅ Sin patrones de secretos en archivos versionados"
fi

echo "== 2. .env.local fuera del control de versiones =="
if git ls-files --error-unmatch .env.local >/dev/null 2>&1; then echo "❌ .env.local está versionado"; FAIL=1; else echo "✅ .env.local no está versionado"; fi
echo "== 2b. Historial de git (claves reales con forma sb_secret_<20+ caracteres> o JWT) =="
if git rev-list --all | xargs -n 50 git grep -IlE 'sb_secret_[A-Za-z0-9_-]{20,}|eyJ[A-Za-z0-9_-]{20,}\.eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{10,}' -- . ':!package-lock.json' 2>/dev/null | head -3 | grep .; then
  echo "❌ Posible clave en el historial"; FAIL=1
else
  echo "✅ Sin claves con forma real en el historial"
fi

echo "== 3. Bundle del cliente (.next/static) =="
if [[ ! -d .next/static ]]; then echo "⚠️ No existe .next/static: ejecuta npm run build primero"; exit 2; fi
if grep -rlE "SUPABASE_SERVICE_ROLE_KEY|sb_secret_[A-Za-z0-9_-]{20,}" .next/static; then
  echo "❌ El bundle del cliente menciona la clave de servicio"; FAIL=1
else
  echo "✅ SUPABASE_SERVICE_ROLE_KEY y claves sb_secret_ ausentes de .next/static ($(find .next/static -type f | wc -l) archivos)"
fi
# Si hay una clave real en el entorno, también se busca su valor literal (sin imprimirla).
for v in SUPABASE_SERVICE_ROLE_KEY; do
  val="${!v:-}"
  if [[ -n "$val" ]]; then
    if grep -rqF -- "$val" .next/static; then echo "❌ Valor de $v dentro del bundle"; FAIL=1; else echo "✅ Valor de $v no aparece en el bundle"; fi
  fi
done
exit $FAIL
