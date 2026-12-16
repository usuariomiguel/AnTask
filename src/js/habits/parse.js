// ═══════════════════════════════════════════════════════════════
// Lenguaje natural para dar de alta un hábito
//
// Lo que entiende la captura rápida de hábitos: «Leer cada día»,
// «Regar las plantas cada 3 días», «Limpiar el baño cada semana».
// Devuelve el nombre sin lo reconocido y dónde estaba lo reconocido,
// para resaltarlo en el campo mientras se escribe.
// ═══════════════════════════════════════════════════════════════

const NUM_ES = { dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10 };
const NUM_EN = { two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
const NUM = Object.assign({}, NUM_ES, NUM_EN);

const PALABRAS = Object.keys(NUM).join("|");

// Orden: lo más largo primero, o «cada día» se comería el «cada» de
// «cada 3 días».
const PATRONES = [
  // cada 3 días · cada tres dias · every 3 days
  { re: new RegExp("\\b(?:cada|every)\\s+(\\d{1,3}|" + PALABRAS + ")\\s+(?:d[ií]as|days)\\b", "i"), n: function (m) { return NUM[m[1].toLowerCase()] || parseInt(m[1], 10); } },
  // un día sí y otro no · every other day · día sí día no
  { re: /\b(?:un\s+)?d[ií]a\s+s[ií]\s+(?:y\s+)?(?:otro|d[ií]a)\s+no\b|\bevery\s+other\s+day\b/i, n: function () { return 2; } },
  // cada semana · semanal · every week · weekly
  { re: /\b(?:cada\s+semana|semanal(?:mente)?|every\s+week|weekly)\b/i, n: function () { return 7; } },
  // cada día · todos los días · a diario · diario · every day · daily
  { re: /\b(?:cada\s+d[ií]a|todos\s+los\s+d[ií]as|a\s+diario|diario|diariamente|every\s+day|daily)\b/i, n: function () { return 1; } },
];

/**
 * @param {string} raw
 * @returns {{name: string, everyNDays: number|null, rangos: {tipo: "repetir", inicio: number, fin: number}[]}}
 *   `everyNDays`: 1 es cada día; null, que no se dijo nada (queda diario).
 */
export function parseHabito(raw) {
  const texto = typeof raw === "string" ? raw : "";
  for (const p of PATRONES) {
    const m = texto.match(p.re);
    if (!m || m.index == null) continue;
    const n = p.n(m);
    if (!Number.isFinite(n) || n < 1) continue;
    const inicio = m.index, fin = m.index + m[0].length;
    const name = (texto.slice(0, inicio) + " " + texto.slice(fin)).replace(/\s+/g, " ").trim();
    return { name, everyNDays: Math.min(n, 365), rangos: [{ tipo: "repetir", inicio, fin }] };
  }
  return { name: texto.replace(/\s+/g, " ").trim(), everyNDays: null, rangos: [] };
}
