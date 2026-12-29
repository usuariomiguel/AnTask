// Genera el icono y la pantalla de arranque de la app de iPhone a partir
// de la hormiga (src/img/logo-hormiga.svg):
//
//   ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png
//     1024×1024, a sangre (iOS redondea las esquinas). Los mismos colores
//     que el icono de la web (public/icons/icon-maskable-512.png): fondo
//     marrón de #3a2216 a #311b10 y la hormiga en #a3b366, ocupando la
//     misma caja (del 25,8 % al 74 %).
//
//   ios/App/App/Assets.xcassets/Splash.imageset/splash-2732x2732*.png
//     2732×2732, claro y oscuro: el kraft de la pantalla de carga de la
//     web en el móvil (--surface-desk: #e7cf9b / #211a15) con la marca de
//     la hormiga en el centro, como #splash en index.html. Así el arranque
//     de iOS y la pantalla de carga de la web se suceden sin salto.
//
// Sin dependencias nuevas: dibuja con el Chromium de Playwright y codifica
// los PNG aquí mismo en RGB, sin canal alfa (la App Store rechaza iconos
// con transparencia).
//
//   npm run ios:iconos

import { chromium } from "@playwright/test";
import { readFileSync, writeFileSync } from "node:fs";
import { deflateSync, crc32 } from "node:zlib";

const ASSETS = "ios/App/App/Assets.xcassets/";
const svg = readFileSync("src/img/logo-hormiga.svg", "utf8");

/** PNG RGB de 8 bits a partir de los píxeles RGB (3 bytes cada uno). */
function png(ancho, alto, rgb) {
  const fila = ancho * 3;
  const filas = Buffer.alloc((fila + 1) * alto);
  for (let y = 0; y < alto; y++) {
    filas[y * (fila + 1)] = 0; // sin filtro
    rgb.copy(filas, y * (fila + 1) + 1, y * fila, (y + 1) * fila);
  }
  const trozo = (tipo, datos) => {
    const largo = Buffer.alloc(4); largo.writeUInt32BE(datos.length);
    const cuerpo = Buffer.concat([Buffer.from(tipo, "ascii"), datos]);
    const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(cuerpo) >>> 0);
    return Buffer.concat([largo, cuerpo, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(ancho, 0); ihdr.writeUInt32BE(alto, 4);
  ihdr[8] = 8; ihdr[9] = 2; // 8 bits, RGB
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    trozo("IHDR", ihdr),
    trozo("IDAT", deflateSync(filas, { level: 9 })),
    trozo("IEND", Buffer.alloc(0)),
  ]);
}

const navegador = await chromium.launch();
const pagina = await navegador.newPage();

/**
 * Dibuja en un canvas y devuelve sus píxeles. `op` describe la pieza:
 *  - tam: lado del canvas
 *  - fondo: [color arriba, color abajo] de todo el canvas
 *  - marca: opcional, la caja redondeada centrada { lado, radio, fondo: [arriba, abajo] }
 *  - hormiga: { color, caja: [desde, hasta] } en fracciones del canvas (o de la marca)
 */
async function dibujar(op) {
  const datos = await pagina.evaluate(async ({ op, svg }) => {
    const c = document.createElement("canvas");
    c.width = c.height = op.tam;
    const x = c.getContext("2d");
    const degradado = (y0, y1, [a, b]) => { const g = x.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, a); g.addColorStop(1, b); return g; };
    x.fillStyle = degradado(0, op.tam, op.fondo);
    x.fillRect(0, 0, op.tam, op.tam);

    // Dónde va la hormiga: en todo el canvas o dentro de la marca.
    let marco = { x: 0, y: 0, lado: op.tam };
    if (op.marca) {
      const l = op.marca.lado, o = (op.tam - l) / 2;
      marco = { x: o, y: o, lado: l };
      x.fillStyle = degradado(o, o + l, op.marca.fondo);
      x.beginPath();
      x.roundRect(o, o, l, l, op.marca.radio * l);
      x.fill();
    }

    // La hormiga del SVG, pintada del color pedido. Primero se mide dónde
    // cae de verdad dentro de su viewBox y luego se escala para que ocupe
    // la caja pedida, centrada.
    const coloreado = svg.replace(/fill="#[0-9a-fA-F]{3,6}"/, 'fill="' + op.hormiga.color + '"');
    const img = new Image();
    img.src = "data:image/svg+xml;base64," + btoa(unescape(encodeURIComponent(coloreado)));
    await img.decode();
    const M = 1000, m = document.createElement("canvas");
    m.width = m.height = M;
    const mx = m.getContext("2d");
    mx.drawImage(img, 0, 0, M, M);
    const px = mx.getImageData(0, 0, M, M).data;
    let x0 = M, y0 = M, x1 = 0, y1 = 0;
    for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) {
      if (px[(j * M + i) * 4 + 3] > 128) { x0 = Math.min(x0, i); y0 = Math.min(y0, j); x1 = Math.max(x1, i); y1 = Math.max(y1, j); }
    }
    const [desde, hasta] = op.hormiga.caja;
    const objetivo = (hasta - desde) * marco.lado;
    const escala = objetivo / Math.max(x1 - x0, y1 - y0);
    const lado = M * escala;
    const cx = marco.x + marco.lado / 2, cy = marco.y + marco.lado / 2;
    const ox = cx - ((x0 + x1) / 2) * escala, oy = cy - ((y0 + y1) / 2) * escala;
    x.drawImage(img, ox, oy, lado, lado);

    // Los píxeles salen en RGB (sin alfa) y en base64: como lista de
    // números, los 30 millones del arranque tardaban minutos en llegar.
    const rgba = x.getImageData(0, 0, op.tam, op.tam).data;
    const rgb = new Uint8Array((rgba.length / 4) * 3);
    for (let i = 0, j = 0; i < rgba.length; i += 4, j += 3) {
      rgb[j] = rgba[i]; rgb[j + 1] = rgba[i + 1]; rgb[j + 2] = rgba[i + 2];
    }
    return await new Promise(function (listo) {
      const lector = new FileReader();
      lector.onload = function () { listo(String(lector.result).split(",")[1]); };
      lector.readAsDataURL(new Blob([rgb]));
    });
  }, { op, svg });
  return png(op.tam, op.tam, Buffer.from(datos, "base64"));
}

// El icono: a sangre, como el maskable de la web.
const icono = await dibujar({
  tam: 1024,
  fondo: ["#3a2216", "#311b10"],
  hormiga: { color: "#a3b366", caja: [0.258, 0.74] },
});
writeFileSync(ASSETS + "AppIcon.appiconset/AppIcon-512@2x.png", icono);

// El arranque: kraft + la marca (caja redondeada con la hormiga), como la
// pantalla de carga de la web en el móvil. La marca de 280 px en 2732 se
// ve de unos 96 pt en un iPhone grande, lo mismo que .splash-icon.
const arranques = {
  "": { kraft: ["#e7cf9b", "#e7cf9b"], marca: ["#f9ecd9", "#f3e5ce"], hormiga: "#6f7851" },
  "-dark": { kraft: ["#211a15", "#211a15"], marca: ["#3b2115", "#311c10"], hormiga: "#a4b365" },
};
for (const [sufijo, c] of Object.entries(arranques)) {
  const imagen = await dibujar({
    tam: 2732,
    fondo: c.kraft,
    marca: { lado: 280, radio: 0.225, fondo: c.marca },
    hormiga: { color: c.hormiga, caja: [0.184, 0.813] },
  });
  // Tres copias, una por escala, como las deja Capacitor.
  for (const n of ["", "-1", "-2"]) writeFileSync(ASSETS + "Splash.imageset/splash-2732x2732" + sufijo + n + ".png", imagen);
}

await navegador.close();
console.log("Icono y arranque generados en " + ASSETS);
