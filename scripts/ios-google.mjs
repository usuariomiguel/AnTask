// Configura el login de Google en el proyecto de iOS a partir de
// GoogleService-Info.plist (el archivo que da Firebase al registrar la app
// de iOS). Se ejecuta solo después de cada `npx cap sync` (ver el script
// «capacitor:sync:after» de package.json) y se puede lanzar a mano con
// `npm run ios:google`.
//
// Hace dos cosas, y solo si hacen falta (ejecutarlo dos veces no duplica):
//  1. Añade el plist al proyecto de Xcode (Copy Bundle Resources): dejarlo
//     en la carpeta no basta, este proyecto usa referencias de archivo.
//  2. Registra en Info.plist el esquema de URL REVERSED_CLIENT_ID, que
//     Google Sign-In necesita para volver a la app tras iniciar sesión.
//
// Sin el plist no hace nada: la app compila igual y el plugin solo avisa
// de que Firebase no está configurado.
//
//   node scripts/ios-google.mjs [carpeta-del-repo]

import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";

const raiz = process.argv[2] || process.cwd();
const APP = join(raiz, "ios", "App", "App");
const PLIST_GOOGLE = join(APP, "GoogleService-Info.plist");
const INFO = join(APP, "Info.plist");
const PBX = join(raiz, "ios", "App", "App.xcodeproj", "project.pbxproj");
const NOMBRE = "GoogleService-Info.plist";
// Ids fijos (24 hex) para las dos entradas del proyecto de Xcode.
const ID_ARCHIVO = "A7C0F1E2D3B4A5968778695B";
const ID_RECURSO = "A7C0F1E2D3B4A5968778695A";

/** Valor de una clave <key>…</key><string>…</string> de un plist XML. */
function valor(plist, clave) {
  const m = plist.match(new RegExp("<key>" + clave + "</key>\\s*<string>([^<]*)</string>"));
  return m ? m[1].trim() : null;
}

/** Info.plist con el esquema de URL de Google, si no lo tenía. */
export function conEsquemaUrl(info, esquema) {
  if (info.includes("<string>" + esquema + "</string>")) return info;
  const bloque =
    "\t<key>CFBundleURLTypes</key>\n\t<array>\n\t\t<dict>\n\t\t\t<key>CFBundleURLSchemes</key>\n" +
    "\t\t\t<array>\n\t\t\t\t<string>" + esquema + "</string>\n\t\t\t</array>\n\t\t</dict>\n\t</array>\n";
  if (info.includes("<key>CFBundleURLTypes</key>")) {
    // Ya hay esquemas (de otra cosa): se añade el nuestro a la misma lista.
    return info.replace(/(<key>CFBundleURLTypes<\/key>\s*<array>)/,
      "$1\n\t\t<dict>\n\t\t\t<key>CFBundleURLSchemes</key>\n\t\t\t<array>\n\t\t\t\t<string>" + esquema + "</string>\n\t\t\t</array>\n\t\t</dict>");
  }
  const fin = info.lastIndexOf("</dict>");
  if (fin < 0) throw new Error("Info.plist sin </dict> final");
  return info.slice(0, fin) + bloque + info.slice(fin);
}

/** project.pbxproj con el plist como recurso de la app, si no lo tenía. */
export function conPlistEnProyecto(pbx) {
  if (pbx.includes(ID_ARCHIVO)) return pbx;
  const inserta = (texto, ancla, linea, quien) => {
    const i = texto.indexOf(ancla);
    if (i < 0) throw new Error("project.pbxproj: no encuentro " + quien);
    const fin = i + ancla.length;
    return texto.slice(0, fin) + "\n" + linea + texto.slice(fin);
  };
  let s = pbx;
  s = inserta(s, "/* Begin PBXBuildFile section */",
    "\t\t" + ID_RECURSO + " /* " + NOMBRE + " in Resources */ = {isa = PBXBuildFile; fileRef = " + ID_ARCHIVO + " /* " + NOMBRE + " */; };", "PBXBuildFile");
  s = inserta(s, "/* Begin PBXFileReference section */",
    "\t\t" + ID_ARCHIVO + " /* " + NOMBRE + " */ = {isa = PBXFileReference; lastKnownFileType = text.plist.xml; path = \"" + NOMBRE + "\"; sourceTree = \"<group>\"; };", "PBXFileReference");
  // En el grupo de la app, junto a Info.plist.
  const info = s.match(/\n(\t+)([0-9A-F]{24}) \/\* Info\.plist \*\/,/);
  if (!info) throw new Error("project.pbxproj: no encuentro Info.plist en su grupo");
  s = s.replace(info[0], info[0] + "\n" + info[1] + ID_ARCHIVO + " /* " + NOMBRE + " */,");
  // En la fase «Copy Bundle Resources».
  const fase = s.indexOf("/* Begin PBXResourcesBuildPhase section */");
  const files = s.indexOf("files = (", fase);
  if (fase < 0 || files < 0) throw new Error("project.pbxproj: no encuentro la fase de recursos");
  const tras = files + "files = (".length;
  s = s.slice(0, tras) + "\n\t\t\t\t" + ID_RECURSO + " /* " + NOMBRE + " in Resources */," + s.slice(tras);
  return s;
}

function main() {
  if (!existsSync(PBX)) return; // sin proyecto de iOS: nada que hacer
  if (!existsSync(PLIST_GOOGLE)) {
    console.log("[ios-google] Falta ios/App/App/" + NOMBRE + ": el login de Google en el iPhone no funcionará hasta añadirlo (ver docs/APP-IOS.md).");
    return;
  }
  const google = readFileSync(PLIST_GOOGLE, "utf8");
  const esquema = valor(google, "REVERSED_CLIENT_ID");
  if (!esquema) throw new Error(NOMBRE + " no tiene REVERSED_CLIENT_ID: ¿es el de una app de iOS?");
  const bundle = valor(google, "BUNDLE_ID");
  const appId = JSON.parse(readFileSync(join(raiz, "capacitor.config.json"), "utf8")).appId;
  if (bundle && bundle !== appId) {
    console.warn("[ios-google] Ojo: " + NOMBRE + " es de «" + bundle + "» y la app es «" + appId + "». Regístrala en Firebase con el mismo identificador.");
  }
  const info = readFileSync(INFO, "utf8"), infoNuevo = conEsquemaUrl(info, esquema);
  if (infoNuevo !== info) writeFileSync(INFO, infoNuevo);
  const pbx = readFileSync(PBX, "utf8"), pbxNuevo = conPlistEnProyecto(pbx);
  if (pbxNuevo !== pbx) writeFileSync(PBX, pbxNuevo);
  console.log("[ios-google] Listo: " + (infoNuevo !== info ? "esquema de URL añadido; " : "") + (pbxNuevo !== pbx ? "plist añadido al proyecto; " : "") + "nada más que hacer.");
}

main();
