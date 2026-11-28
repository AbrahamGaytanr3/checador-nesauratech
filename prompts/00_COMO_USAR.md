# Cómo usar los prompts

1. Usa **un prompt por sesión de trabajo**, en orden (01 → 10). Copia el archivo completo y pégalo en Claude Code.
2. Claude Code ya lee `CLAUDE.md` automáticamente. Si notas que ignora una regla, escribe: *"Relee CLAUDE.md y aplica la regla N."*
3. Al final de cada etapa Claude debe entregar el **Reporte de etapa** (formato en `CLAUDE.md` §8).
4. Valida con `docs/CHECKLIST_PRUEBAS.md`. Prueba tú mismo lo que diga “Cómo probarlo manualmente”.
5. Si todo está bien: `git add -A && git commit -m "Etapa NN: <nombre>"`.
6. Si algo falla, no avances. Usa el prompt de corrección:

```
El reporte de la etapa NN tiene estos problemas: <lista>.
Corrígelos sin avanzar a otra etapa. Vuelve a ejecutar lint, typecheck y pruebas,
y entrega de nuevo el Reporte de etapa completo con la salida real de los comandos.
```

## Prompt de verificación (úsalo cuando dudes de un “ya quedó”)

```
Antes de continuar, demuéstrame que lo que reportaste como terminado funciona de verdad:
1. Lista cada funcionalidad declarada como hecha y el archivo donde vive.
2. Para cada una, indica la prueba automatizada que la cubre y ejecútala.
3. Busca en el código TODO, FIXME, mock, fake, placeholder, datos fijos o "simulado" y reporta cada hallazgo.
No modifiques nada todavía; solo reporta.
```
