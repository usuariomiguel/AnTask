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

// 8 veces · 8 veces al día · ocho veces · 8 times (a day) · x8 · 8x
const VECES = [
  { re: new RegExp("\\b(\\d{1,2}|" + PALABRAS + ")\\s+(?:veces|times)(?:\\s+(?:al\\s+d[ií]a|a\\s+day|per\\s+day|diarias))?(?=\\s|$|[.,;])", "i"), n: function (m) { return NUM[m[1].toLowerCase()] || parseInt(m[1], 10); } },
  { re: /(?:^|\s)[x×]\s?(\d{1,2})(?=\s|$|[.,;])/i, n: function (m) { return parseInt(m[1], 10); }, sinEspacio: true },
  { re: /(?:^|\s)(\d{1,2})\s?[x×](?=\s|$|[.,;])/i, n: function (m) { return parseInt(m[1], 10); }, sinEspacio: true },
];

/** Primer patrón que encaja, con su trozo exacto. */
function _buscar(texto, patrones, valido) {
  for (const p of patrones) {
    const m = texto.match(p.re);
    if (!m || m.index == null) continue;
    const n = p.n(m);
    if (!valido(n)) continue;
    let inicio = m.index;
    // Los patrones que empiezan con «(?:^|\s)» se llevan el espacio de delante.
    if (p.sinEspacio && /\s/.test(texto[inicio])) inicio++;
    return { n, inicio, fin: m.index + m[0].length };
  }
  return null;
}

/**
 * @param {string} raw
 * @returns {{name: string, everyNDays: number|null, veces: number|null, rangos: {tipo: "repetir"|"veces", inicio: number, fin: number}[]}}
 *   `everyNDays`: 1 es cada día; null, que no se dijo nada (queda diario).
 *   `veces`: veces al día (2 o más); null, que no se dijo nada (una).
 */
export function parseHabito(raw) {
  const texto = typeof raw === "string" ? raw : "";
  const rangos = [];
  const frec = _buscar(texto, PATRONES, function (n) { return Number.isFinite(n) && n >= 1; });
  if (frec) rangos.push({ tipo: "repetir", inicio: frec.inicio, fin: frec.fin });
  const vec = _buscar(texto, VECES, function (n) { return Number.isFinite(n) && n >= 2 && n <= 50; });
  if (vec && !(frec && vec.inicio < frec.fin && vec.fin > frec.inicio)) {
    rangos.push({ tipo: "veces", inicio: vec.inicio, fin: vec.fin });
  }
  rangos.sort(function (a, b) { return a.inicio - b.inicio; });
  let name = "", pos = 0;
  rangos.forEach(function (r) { name += texto.slice(pos, r.inicio) + " "; pos = r.fin; });
  name = (name + texto.slice(pos)).replace(/\s+/g, " ").trim();
  return {
    name,
    everyNDays: frec ? Math.min(frec.n, 365) : null,
    veces: rangos.some(function (r) { return r.tipo === "veces"; }) ? vec.n : null,
    rangos,
  };
}
