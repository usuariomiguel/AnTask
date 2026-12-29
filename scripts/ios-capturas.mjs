// Capturas para la ficha de la App Store, a partir de la app de verdad con
// datos de ejemplo (en español y en inglés).
//
// Tamaño: iPhone de 6,9" (1320 × 2868), el que pide App Store Connect; de
// ahí saca él solo los tamaños más pequeños. Se hacen en el navegador con
// el ancho de ese iPhone (440 × 956 a 3×).
//
// Necesita la app sirviéndose (npm run dev) y sale en
// docs/app-store/capturas/<idioma>/:
//
//   node scripts/ios-capturas.mjs [url]     (por defecto http://localhost:5173)

import { chromium } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { join } from "node:path";

const BASE = (process.argv[2] || "http://localhost:5173").replace(/\/$/, "") + "/index.html";
const SALIDA = join(process.cwd(), "docs", "app-store", "capturas");
const VIEWPORT = { width: 440, height: 956 };

/** YYYY-MM-DD a `n` días de hoy. */
function dia(n) {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}
/** Registro de un hábito: hecho en los días de `dias` (0 = hoy, -1 = ayer…). */
function registro(dias) {
  const log = {};
  for (const n of dias) log[dia(n)] = 1;
  return log;
}
let _n = 0;
const id = (p) => p + "-" + (++_n).toString(36);
const tarea = (text, extra = {}) => Object.assign({ id: id("t"), text, done: false, priority: null, dueDate: null, subtasks: [] }, extra);
const sub = (text, done = false) => ({ id: id("s"), text, done });

const hace = (dias) => new Date(Date.now() - dias * 86400000).toISOString();

const DATOS = {
  es: {
    nombre: "Lucía",
    listas: [
      { id: "__inbox__", name: "Inbox", tasks: [
        tarea("Comprar el regalo de cumpleaños de Marta", { dueDate: dia(0), priority: "medium" }),
        tarea("Revisar la factura de la luz"),
        tarea("Leer el capítulo 4 de «Sapiens»"),
        tarea("Llamar al seguro del coche", { dueDate: dia(2) }),
      ] },
      { id: "l-trabajo", name: "Trabajo", color: "#6f7851", tasks: [
        tarea("Preparar la presentación del primer trimestre", { dueDate: dia(0), priority: "high", subtasks: [sub("Gráficos de ventas", true), sub("Resumen para dirección"), sub("Ensayar con el equipo")] }),
        tarea("Responder a Pablo sobre el presupuesto", { dueDate: dia(-1), priority: "high" }),
        tarea("Reunión con el equipo de diseño", { dueDate: dia(0), reminderAt: dia(0) + "T10:30" }),
        tarea("Actualizar la hoja de gastos", { dueDate: dia(3) }),
        tarea("Ordenar el escritorio del ordenador", { done: true }),
      ] },
      { id: "l-casa", name: "Casa", color: "#b5713f", tasks: [
        tarea("Regar las plantas", { dueDate: dia(0), recurDays: 3 }),
        tarea("Pedir cita con el dentista", { dueDate: dia(1) }),
        tarea("Llevar el coche al taller", { dueDate: dia(5), priority: "low" }),
        tarea("Cambiar las bombillas del pasillo"),
      ] },
      { id: "l-viaje", name: "Viaje a Lisboa", color: "#4f7a8a", tasks: [
        tarea("Reservar el hotel en Alfama", { priority: "high", dueDate: dia(4) }),
        tarea("Mirar vuelos para marzo"),
        tarea("Lista de restaurantes", { subtasks: [sub("Time Out Market", true), sub("Cervejaria Ramiro"), sub("Pastéis de Belém")] }),
      ] },
    ],
    habitos: [
      { name: "Beber agua", icon: "💧", color: "#4f7a8a", timesPerDay: 4, log: { [dia(0)]: 2, [dia(-1)]: 4, [dia(-2)]: 3, [dia(-3)]: 4, [dia(-4)]: 4 } },
      { name: "Leer 20 minutos", icon: "📚", color: "#b5713f", log: registro([-1, -2, -3, -5, -6]) },
      { name: "Salir a caminar", icon: "🚶", color: "#6f7851", log: registro([0, -1, -3, -4, -6]) },
    ],
    notas: [
      { title: "Ideas para Lisboa", body: "Subir al mirador de Santa Luzia al atardecer.\nTranvía 28 temprano, antes de que se llene.\nProbar las sardinas en Alfama.", listId: "l-viaje", pinned: false },
      { title: "Wifi de casa", body: "Red: Casa-5G\nLa clave está en la pegatina del router.", listId: "l-casa", pinned: false },
      { title: "Lista de la compra", body: "Leche de avena\nPan de centeno\nTomates\nCafé en grano\nHuevos", listId: null, pinned: false },
      { title: "Libros pendientes", body: "«El infinito en un junco»\n«Proyecto Hail Mary»\n«Hábitos atómicos»", listId: null, pinned: false },
      { title: "Reunión del lunes", body: "Repasar objetivos del trimestre.\nPreguntar por el nuevo proyecto.\nFechas de vacaciones.", listId: "l-trabajo", pinned: false },
      { title: "Regalo para Marta", body: "Le encantan las plantas y el café. ¿Una cafetera italiana?", listId: null, pinned: false },
    ],
    captura: "Pagar el alquiler cada mes p1 #casa",
  },
  en: {
    nombre: "Lucy",
    listas: [
      { id: "__inbox__", name: "Inbox", tasks: [
        tarea("Buy Marta's birthday present", { dueDate: dia(0), priority: "medium" }),
        tarea("Check the electricity bill"),
        tarea("Read chapter 4 of “Sapiens”"),
        tarea("Call the car insurance", { dueDate: dia(2) }),
      ] },
      { id: "l-trabajo", name: "Work", color: "#6f7851", tasks: [
        tarea("Prepare the Q1 presentation", { dueDate: dia(0), priority: "high", subtasks: [sub("Sales charts", true), sub("Summary for the board"), sub("Rehearse with the team")] }),
        tarea("Reply to Paul about the budget", { dueDate: dia(-1), priority: "high" }),
        tarea("Meeting with the design team", { dueDate: dia(0), reminderAt: dia(0) + "T10:30" }),
        tarea("Update the expenses sheet", { dueDate: dia(3) }),
        tarea("Tidy up the desktop", { done: true }),
      ] },
      { id: "l-casa", name: "Home", color: "#b5713f", tasks: [
        tarea("Water the plants", { dueDate: dia(0), recurDays: 3 }),
        tarea("Book a dentist appointment", { dueDate: dia(1) }),
        tarea("Take the car to the garage", { dueDate: dia(5), priority: "low" }),
        tarea("Replace the hallway light bulbs"),
      ] },
      { id: "l-viaje", name: "Trip to Lisbon", color: "#4f7a8a", tasks: [
        tarea("Book the hotel in Alfama", { priority: "high", dueDate: dia(4) }),
        tarea("Look for flights in March"),
        tarea("Restaurant list", { subtasks: [sub("Time Out Market", true), sub("Cervejaria Ramiro"), sub("Pastéis de Belém")] }),
      ] },
    ],
    habitos: [
      { name: "Drink water", icon: "💧", color: "#4f7a8a", timesPerDay: 4, log: { [dia(0)]: 2, [dia(-1)]: 4, [dia(-2)]: 3, [dia(-3)]: 4, [dia(-4)]: 4 } },
      { name: "Read 20 minutes", icon: "📚", color: "#b5713f", log: registro([-1, -2, -3, -5, -6]) },
      { name: "Go for a walk", icon: "🚶", color: "#6f7851", log: registro([0, -1, -3, -4, -6]) },
    ],
    notas: [
      { title: "Lisbon ideas", body: "Sunset at the Santa Luzia viewpoint.\nTram 28 early, before it gets crowded.\nTry the sardines in Alfama.", listId: "l-viaje", pinned: false },
      { title: "Home wifi", body: "Network: Home-5G\nThe password is on the router sticker.", listId: "l-casa", pinned: false },
      { title: "Shopping list", body: "Oat milk\nRye bread\nTomatoes\nCoffee beans\nEggs", listId: null, pinned: false },
      { title: "Books to read", body: "“The Dream of the Celt”\n“Project Hail Mary”\n“Atomic Habits”", listId: null, pinned: false },
      { title: "Monday meeting", body: "Review the quarter goals.\nAsk about the new project.\nHoliday dates.", listId: "l-trabajo", pinned: false },
      { title: "Present for Marta", body: "She loves plants and coffee. A moka pot?", listId: null, pinned: false },
    ],
    captura: "Pay the rent every month p1 #home",
  },
};

/** localStorage de una persona que ya usa la app, con estos datos. */
function semilla(lang, tema) {
  const d = DATOS[lang];
  const ahora = new Date().toISOString();
  return {
    "anso-projects": JSON.stringify(d.listas.map((l) => Object.assign({ createdAt: hace(30), sectionId: null, icon: "", color: "" }, l))),
    "anso-active-project": "__inbox__",
    "antrack-habits": JSON.stringify(d.habitos.map((h, i) => Object.assign({ id: "h" + i, schedule: "daily", everyNDays: null, timesPerDay: null, createdAt: hace(40), archived: false }, h))),
    "antrack-notas": JSON.stringify(d.notas.map((n, i) => Object.assign({ id: "n" + i, archived: false, createdAt: hace(10 - i), updatedAt: hace(i) }, n))),
    "antrack-profile": JSON.stringify({ name: d.nombre }),
    "mis-tareas-theme": tema,
    "antrack_lang": lang,
    "antrack-onboarded": "1",
    "antask-onboarded": "1",
    "antrack-semilla": "[]",
    "antrack-novedades": "2026-12-habitos",
    "antask_consent": JSON.stringify({ analytics: false, ts: Date.now() }),
    "anso-meta": JSON.stringify({ lastSavedAt: ahora }),
  };
}

const navegador = await chromium.launch();

/** Página nueva con los datos y el tema dados, ya cargada. */
async function abrir(lang, tema) {
  const ctx = await navegador.newContext({
    viewport: VIEWPORT, deviceScaleFactor: 3, isMobile: true, hasTouch: true,
    locale: lang === "es" ? "es-ES" : "en-US",
  });
  const valores = semilla(lang, tema);
  await ctx.addInitScript((v) => {
    if (sessionStorage.getItem("capturas-sembrado")) return;
    for (const [k, val] of Object.entries(v)) localStorage.setItem(k, val);
    sessionStorage.setItem("capturas-sembrado", "1");
  }, valores);
  const p = await ctx.newPage();
  await p.goto(BASE);
  await p.waitForSelector("#bnav-today-btn", { state: "visible" });
  await p.waitForTimeout(1200);
  return p;
}

async function captura(p, lang, nombre) {
  await p.waitForTimeout(700);
  const ruta = join(SALIDA, lang, nombre + ".png");
  await p.screenshot({ path: ruta });
  console.log("  " + ruta);
}

for (const lang of ["es", "en"]) {
  mkdirSync(join(SALIDA, lang), { recursive: true });
  console.log(lang + ":");

  // 1. Hoy, en claro.
  let p = await abrir(lang, "light");
  await p.click("#bnav-today-btn");
  await captura(p, lang, "1-hoy");

  // 2. Una lista con subtareas y prioridades.
  await p.evaluate(() => window.showProfileMenu && window.showProfileMenu());
  await p.waitForTimeout(500);
  await p.click('.pmenu-row[data-goto="l-trabajo"]');
  await captura(p, lang, "2-lista");

  // 3. Captura rápida entendiendo la frase.
  await p.click("#bnav-today-btn");
  await p.evaluate(() => window.openQuickCapture && window.openQuickCapture());
  await p.waitForTimeout(500);
  await p.keyboard.type(DATOS[lang].captura, { delay: 15 });
  await captura(p, lang, "3-captura");
  await p.context().close();

  // 4. Notas.
  p = await abrir(lang, "light");
  await p.click("#bnav-notas-btn");
  await captura(p, lang, "4-notas");
  await p.context().close();

  // 5. Los hábitos de hoy, en oscuro.
  p = await abrir(lang, "dark");
  await p.click("#bnav-today-btn");
  await p.waitForTimeout(400);
  await p.click("[data-hoy-tab='habits']");
  await captura(p, lang, "5-habitos-oscuro");
  await p.context().close();
}

await navegador.close();
