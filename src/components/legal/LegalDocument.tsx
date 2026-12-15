import type { ReactNode } from "react";
import type { LegalBlock, LegalDoc } from "@/lib/legal/types";

// Convierte correos y direcciones web del texto en enlaces.
const TOKEN = /([\w.+-]+@[\w-]+(?:\.[\w-]+)+|https?:\/\/[^\s,;)]+)/g;

function Linkify({ text }: { text: string }): ReactNode {
  return text.split(TOKEN).map((part, i) => {
    if (i % 2 === 0) return part;
    const href = part.includes("@") ? `mailto:${part}` : part;
    return (
      <a key={i} href={href} className="text-primary underline">
        {part}
      </a>
    );
  });
}

function Block({ b }: { b: LegalBlock }) {
  switch (b.t) {
    case "h2":
      return <h2 className="text-ink mt-8 text-lg font-semibold">{b.text}</h2>;
    case "h3":
      return <h3 className="text-ink mt-5 text-base font-semibold">{b.text}</h3>;
    case "p":
      return (
        <p className="text-ink mt-3 text-sm leading-relaxed">
          <Linkify text={b.text} />
        </p>
      );
    case "ul":
    case "ol": {
      const List = b.t === "ul" ? "ul" : "ol";
      return (
        <List
          className={`text-ink mt-3 space-y-1.5 pl-5 text-sm leading-relaxed ${
            b.t === "ul" ? "list-disc" : "list-decimal"
          }`}
        >
          {b.items.map((it, i) => (
            <li key={i}>
              <Linkify text={it} />
            </li>
          ))}
        </List>
      );
    }
    case "table":
      return (
        <div className="border-line mt-3 overflow-x-auto rounded-lg border">
          <table className="w-full text-left text-sm">
            <thead className="bg-primary-light text-ink">
              <tr>
                {b.head.map((h, i) => (
                  <th key={i} className="px-3 py-2 font-semibold">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {b.rows.map((r, i) => (
                <tr key={i} className="border-line border-t">
                  {r.map((c, j) => (
                    <td key={j} className="text-ink px-3 py-2">
                      {c}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
  }
}

export function LegalDocument({ doc }: { doc: LegalDoc }) {
  const [, ...lines] = doc.intro;
  return (
    <article>
      <h1 className="text-2xl font-bold">{doc.title}</h1>
      {lines.map((l, i) => (
        <p key={i} className="text-ink-muted mt-1 text-sm">
          {l}
        </p>
      ))}
      {doc.blocks.map((b, i) => (
        <Block key={i} b={b} />
      ))}
    </article>
  );
}
