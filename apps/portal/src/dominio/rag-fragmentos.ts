/**
 * RAG ligero por fragmentos (chunks) para adjuntos y manuales largos en Jarvis.
 * Si el conjunto de documentos cabe dentro de `maxCaracteres`, se envía íntegro;
 * si lo supera, selecciona los fragmentos más relevantes según la consulta.
 */

export interface FragmentoDocumento {
  documento: string;
  indice: number;
  total: number;
  texto: string;
}

const STOPWORDS_ES = new Set([
  "de", "la", "el", "en", "y", "a", "los", "las", "del", "se", "por", "un", "una",
  "con", "para", "es", "al", "lo", "como", "mas", "más", "pero", "sus", "le", "ya",
  "o", "este", "esta", "estos", "estas", "si", "sí", "porque", "que", "qué", "cuál",
  "cual", "sobre", "entre", "sin", "todo", "toda", "todos", "muy", "me", "te", "nos",
]);

const normalizar = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s]/g, " ");

function tokens(s: string): string[] {
  return normalizar(s)
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOPWORDS_ES.has(w));
}

export function fragmentarTexto(
  texto: string,
  opts: { tamano?: number; solape?: number } = {},
): string[] {
  const tamano = Math.max(400, opts.tamano ?? 1800);
  const solape = Math.min(Math.floor(tamano / 2), Math.max(0, opts.solape ?? 250));
  const limpio = texto.replace(/\r\n/g, "\n").trim();
  if (!limpio) return [];
  if (limpio.length <= tamano) return [limpio];

  const parrafos = limpio.split(/\n{2,}/);
  const fragmentos: string[] = [];
  let actual = "";

  const empujar = (t: string) => {
    const x = t.trim();
    if (x) fragmentos.push(x);
  };

  for (const p of parrafos) {
    if (!actual) {
      if (p.length <= tamano) {
        actual = p;
      } else {
        for (let i = 0; i < p.length; i += tamano - solape) {
          empujar(p.slice(i, i + tamano));
        }
      }
      continue;
    }
    if (actual.length + 2 + p.length <= tamano) {
      actual = `${actual}\n\n${p}`;
    } else {
      empujar(actual);
      const cola = solape > 0 ? actual.slice(-solape).trim() : "";
      if (p.length <= tamano) {
        actual = cola && cola.length + 2 + p.length <= tamano ? `${cola}\n\n${p}` : p;
      } else {
        actual = "";
        for (let i = 0; i < p.length; i += tamano - solape) {
          empujar(p.slice(i, i + tamano));
        }
      }
    }
  }
  empujar(actual);
  return fragmentos;
}

export function seleccionarFragmentos(
  consulta: string,
  documentos: { nombre: string; texto: string }[],
  opts: { maxCaracteres?: number; maxFragmentos?: number; tamano?: number; solape?: number } = {},
): { nombre: string; texto: string; recortado: boolean }[] {
  const maxCaracteres = opts.maxCaracteres ?? 24_000;
  const maxFragmentos = opts.maxFragmentos ?? 12;
  const total = documentos.reduce((s, d) => s + d.texto.length, 0);
  if (total <= maxCaracteres) {
    return documentos.map((d) => ({ ...d, recortado: false }));
  }

  const qTokens = new Set(tokens(consulta));
  const todos: (FragmentoDocumento & { score: number })[] = [];

  for (const doc of documentos) {
    const partes = fragmentarTexto(doc.texto, { tamano: opts.tamano, solape: opts.solape });
    partes.forEach((texto, idx) => {
      const fTokens = tokens(texto);
      const unicos = new Set(fTokens);
      let coincidencias = 0;
      let frecuencia = 0;
      for (const qt of qTokens) {
        if (unicos.has(qt)) {
          coincidencias++;
          frecuencia += fTokens.filter((t) => t === qt).length;
        }
      }
      const boostTitulo = /^#|\n#/.test(texto) || idx === 0 ? 0.5 : 0;
      const score = coincidencias * 3 + Math.min(frecuencia, 6) * 0.5 + boostTitulo;
      todos.push({ documento: doc.nombre, indice: idx + 1, total: partes.length, texto, score });
    });
  }

  todos.sort((a, b) => b.score - a.score || a.indice - b.indice);
  const elegidos: FragmentoDocumento[] = [];
  let usados = 0;
  for (const f of todos) {
    if (elegidos.length >= maxFragmentos) break;
    if (usados + f.texto.length > maxCaracteres && elegidos.length > 0) continue;
    elegidos.push(f);
    usados += f.texto.length;
  }

  const porDoc = new Map<string, FragmentoDocumento[]>();
  for (const f of elegidos) {
    const arr = porDoc.get(f.documento) ?? [];
    arr.push(f);
    porDoc.set(f.documento, arr);
  }

  return [...porDoc.entries()].map(([nombre, fs]) => {
    fs.sort((a, b) => a.indice - b.indice);
    return {
      nombre,
      texto: fs.map((f) => `[Fragmento ${f.indice}/${f.total}]\n${f.texto}`).join("\n\n"),
      recortado: true,
    };
  });
}
