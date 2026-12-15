import { describe, expect, it } from "vitest";
import { avisoPrivacidad } from "@/lib/legal/aviso-privacidad";
import { terminosServicio } from "@/lib/legal/terminos-servicio";

const textos = (d: typeof avisoPrivacidad) =>
  [
    d.title,
    ...d.intro,
    ...d.blocks.flatMap((b) =>
      "text" in b ? [b.text] : "items" in b ? b.items : [...b.head, ...b.rows.flat()],
    ),
  ].join("\n");

describe("textos legales publicados", () => {
  for (const [nombre, doc] of [
    ["aviso de privacidad", avisoPrivacidad],
    ["términos", terminosServicio],
  ] as const) {
    it(`${nombre}: sin marcas de borrador ni notas internas`, () => {
      const t = textos(doc);
      expect(t).not.toMatch(/PENDIENTE|\[POR DEFINIR\]|por confirmar|deberá validarse|abogado/);
      expect(t).toContain("NesAura Tech");
    });
  }

  it("el soporte y la autoridad coinciden con lo definido", () => {
    expect(textos(terminosServicio)).toContain("soporte.nesauratech@gmail.com");
    expect(textos(terminosServicio)).toContain("excepto días festivos");
    expect(textos(avisoPrivacidad)).toContain("Secretaría Anticorrupción y Buen Gobierno");
  });
});
