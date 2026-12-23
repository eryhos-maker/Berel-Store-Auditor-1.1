// Recorrido 5S de bodegas: checklist, calificación, eventos y semáforo.
// Sin dependencias de pantalla para poder probarlo con `npm test`.
// El checklist también vive en apps-script/Code.gs (PUNTOS_5S); una prueba revisa que sean iguales.
import { mismoNombre } from './calificacionMueble.ts';

export type TipoArea = 'M' | 'P' | 'C' | 'B'; // mezanine, prebodega (cada lado), Centro de Color, Bereles
export type Resultado5S = 'Sí' | 'No' | 'No aplica';
export type Semaforo5S = 'VERDE' | 'AMARILLO' | 'ROJO';
export type Ese = 'Clasificar' | 'Ordenar' | 'Limpiar' | 'Estandarizar' | 'Disciplina';

export interface Punto5S {
  id: string;
  s: Ese;
  nombre: string;
  pregunta: string;
  areas: TipoArea[];
  critico: boolean;
  ayuda?: Partial<Record<TipoArea, string>>;
}

const P = (id: string, s: Ese, nombre: string, pregunta: string, areas: string, critico = false, ayuda?: Punto5S['ayuda']): Punto5S =>
  ({ id, s, nombre, pregunta, areas: areas.split('') as TipoArea[], critico, ayuda });

export const PUNTOS_5S: Punto5S[] = [
  P('P01', 'Clasificar', 'Dañado separado', '¿La mercancía dañada está separada de la buena?', 'MPCB', true),
  P('P02', 'Clasificar', 'Dañado y merma en su espacio', '¿Lo dañado y la merma están dentro de su espacio señalado?', 'MCB', false,
    { M: 'Tramo de mueble asignado para dañado y merma' }),
  P('P03', 'Clasificar', 'Garantías y devoluciones', '¿Las garantías y devoluciones están solo en su espacio?', 'CB', false,
    { C: 'Revisar sus muebles en la zona de oficinas' }),
  P('P04', 'Clasificar', 'Sin basura ni cartón', '¿Está libre de basura y cartón vacío?', 'MPCB'),
  P('P05', 'Ordenar', 'Pasillos libres', '¿Los pasillos están libres de cajas y mercancía?', 'MCB', true),
  P('P06', 'Ordenar', 'Nada en el suelo', '¿Toda la mercancía está sobre tarima o anaquel, nada directo en el suelo?', 'MCB'),
  P('P07', 'Ordenar', 'Familia correcta', '¿Solo hay mercancía de la familia que se exhibe abajo?', 'P'),
  P('P08', 'Ordenar', 'Un producto por estiba', '¿Cada estiba tiene un solo producto?', 'MCB'),
  P('P09', 'Ordenar', 'Estibas derechas', '¿Las estibas están derechas y sin cajas aplastadas abajo?', 'MCB', true),
  P('P10', 'Ordenar', 'Cajas dentro del mueble', '¿Todas las cajas están dentro del mueble, sin sobresalir del borde?', 'P', true),
  P('P11', 'Ordenar', 'Solventes en su zona', '¿El thinner, los solventes y los aerosoles están solo en su zona asignada?', 'MCB', true),
  P('P12', 'Ordenar', 'Rotación de pintura', 'En 3 pinturas al azar, ¿la fecha más vieja está al frente para salir primero?', 'CB', true),
  P('P13', 'Limpiar', 'Cajas sin polvo', 'Al pasar el dedo por 3 cajas, ¿sale sin polvo?', 'MCB'),
  P('P14', 'Limpiar', 'Sin polvo a la vista', 'Desde el pasillo, ¿se ve sin polvo ni telarañas?', 'P'),
  P('P15', 'Limpiar', 'Sin derrames', '¿El piso está sin derrames de aceite, pintura o solvente?', 'MCB', true),
  P('P16', 'Estandarizar', 'Letrero visible', '¿Tiene letrero visible con su número o familia?', 'MPCB'),
  P('P17', 'Estandarizar', 'Cajas identificadas', '¿Todas las cajas tienen su código o descripción a la vista?', 'MPCB'),
  P('P18', 'Estandarizar', 'Extintor libre', '¿El extintor está a la vista y sin nada enfrente?', 'MCB', true),
  P('P19', 'Estandarizar', 'Extintor vigente', '¿La etiqueta del extintor marca carga vigente?', 'MCB'),
  P('P20', 'Disciplina', 'Escalera en su lugar', '¿La escalera está en su lugar asignado?', 'MCB'),
  P('P21', 'Disciplina', 'Vencidos corregidos', '¿Los hallazgos vencidos ya están corregidos?', 'MPCB'),
];

/** P21 lo contesta el script de la hoja, no la persona. */
export const PUNTO_AUTOMATICO = 'P21';

export const puntosDe = (tipo: TipoArea) => PUNTOS_5S.filter(p => p.areas.includes(tipo));
export const valorPunto = (critico: boolean) => (critico ? 3 : 1);

const redondear1 = (n: number) => Math.round((n + Number.EPSILON) * 10) / 10;

export interface PuntosArea { posibles: number; obtenidos: number }

/** "No aplica" y lo que falta por contestar no cuentan. */
export function puntosArea(tipo: TipoArea, respuestas: Record<string, Resultado5S | undefined>): PuntosArea {
  let posibles = 0;
  let obtenidos = 0;
  puntosDe(tipo).forEach(p => {
    const r = respuestas[p.id];
    if (r !== 'Sí' && r !== 'No') return;
    posibles += valorPunto(p.critico);
    if (r === 'Sí') obtenidos += valorPunto(p.critico);
  });
  return { posibles, obtenidos };
}

/** Calificación de un área con 1 decimal; null si todo fue "No aplica". */
export const calificacionArea = ({ posibles, obtenidos }: PuntosArea): number | null =>
  posibles ? redondear1((obtenidos / posibles) * 100) : null;

/**
 * Calificación del recorrido. Con mezanine y prebodegas: 50% y 50%; si no, promedio de sus áreas.
 * Redondea solo al final. Un área toda en "No aplica" no entra.
 */
export function calificacionRecorrido(areas: (PuntosArea & { tipo: TipoArea })[]): number | null {
  const promedio = (lista: typeof areas) => {
    const validas = lista.filter(a => a.posibles > 0);
    return validas.length ? validas.reduce((s, a) => s + (a.obtenidos / a.posibles) * 100, 0) / validas.length : null;
  };
  const pre = promedio(areas.filter(a => a.tipo === 'P'));
  const resto = promedio(areas.filter(a => a.tipo !== 'P'));
  if (pre !== null && resto !== null) return redondear1(pre * 0.5 + resto * 0.5);
  const unico = pre ?? resto;
  return unico === null ? null : redondear1(unico);
}

// ---------------------------------------------------------------- fechas (AAAA-MM-DD)

export function sumarDias(fecha: string, dias: number): string {
  const [a, m, d] = fecha.split('-').map(Number);
  return new Date(Date.UTC(a, m - 1, d + dias)).toISOString().slice(0, 10);
}
const diasEntre = (desde: string, hasta: string) => Math.round((Date.parse(hasta) - Date.parse(desde)) / 86400000);
const lunesDe = (fecha: string) => sumarDias(fecha, -((new Date(`${fecha}T00:00:00Z`).getUTCDay() + 6) % 7));

/** Fecha compromiso máxima: crítico, 2 días después; menor, el domingo de esa semana. */
export const fechaCompromisoMax = (fecha: string, critico: boolean) =>
  critico ? sumarDias(fecha, 2) : sumarDias(lunesDe(fecha), 6);

export const estaVencido = (h: { estatus: string; fechaCompromiso: string }, hoy: string) =>
  (h.estatus === 'Abierto' || h.estatus === 'Vencido') && !!h.fechaCompromiso && h.fechaCompromiso < hoy;

// ---------------------------------------------------------------- captura

export interface Hallazgo5SCaptura { foto?: string; responsable?: string; fechaCompromiso?: string }

/** Lo que falta para poder guardar un área (vacío = se puede guardar). */
export function faltantesArea(
  tipo: TipoArea, fecha: string,
  respuestas: Record<string, Resultado5S | undefined>,
  comentarios: Record<string, string | undefined>,
  hallazgos: Record<string, Hallazgo5SCaptura | undefined>,
): string[] {
  const faltan: string[] = [];
  puntosDe(tipo).filter(p => p.id !== PUNTO_AUTOMATICO).forEach(p => {
    const r = respuestas[p.id];
    if (!r) { faltan.push(`${p.id}: falta contestar`); return; }
    const sinLlenar: string[] = [];
    if ((r === 'No' || (r === 'No aplica' && p.critico)) && !comentarios[p.id]?.trim()) sinLlenar.push('comentario');
    if (r === 'No') {
      const h = hallazgos[p.id] || {};
      if (p.critico && !h.foto) sinLlenar.push('foto');
      if (!h.responsable?.trim() || mismoNombre(h.responsable, SIN_RESPONSABLE)) sinLlenar.push('responsable');
      if (!h.fechaCompromiso || h.fechaCompromiso < fecha || h.fechaCompromiso > fechaCompromisoMax(fecha, p.critico)) {
        sinLlenar.push('fecha compromiso válida');
      }
    }
    if (sinLlenar.length) faltan.push(`${p.id}: falta ${sinLlenar.join(', ')}`);
  });
  return faltan;
}

export const SIN_RESPONSABLE = 'Sin responsable';

// ---------------------------------------------------------------- eventos y semáforo

export interface RecorridoResumen {
  semana: string; // lunes
  fecha: string;
  estatus: string; // Abierto o Cerrado
  cerrado: string; // fecha y hora en que se cerró
  criticosRepetidos: number;
}

export interface EstadoSemana<R extends RecorridoResumen = RecorridoResumen> {
  semana: string;
  recorrido: R | null; // el que manda en esa semana
  criticosRepetidos: number;
  noRealizado: boolean;
  pendiente: boolean; // lunes o martes, todavía sin cerrar
  eventos: number;
  semaforo: Semaforo5S | null; // null = todavía no hay nada que medir
}

export const semaforoDeEventos = (eventos: number): Semaforo5S =>
  eventos === 0 ? 'VERDE' : eventos === 1 ? 'AMARILLO' : 'ROJO';

export const mensajeSemaforo = (s: Semaforo5S | null) =>
  s === 'ROJO' ? 'Interviene el Gerente' : s === 'AMARILLO' ? 'Llevar explicación y plan a la junta del miércoles' : '';

const masReciente = <R extends RecorridoResumen>(lista: R[]) =>
  lista.reduce<R | null>((m, r) => (!m || r.fecha > m.fecha ? r : m), null);

/**
 * Estado de UNA tienda en una semana (lunes). `recorridos` trae solo los de esa tienda.
 * - Semanales: debe cerrarse en su semana; desde el miércoles, si no está cerrado, es evento
 *   (se quita si se cierra antes de que termine la semana).
 * - Cada 15 días: conserva los eventos de su última visita cerrada; pasar de 15 días sin cerrar otra es evento.
 */
export function estadoSemana<R extends RecorridoResumen>(
  recorridos: R[], frecuenciaDias: number, semana: string, hoy: string,
): EstadoSemana<R> {
  const primero = recorridos.reduce((m, r) => (!m || r.fecha < m ? r.fecha : m), '');
  const domingo = sumarDias(semana, 6);
  if (!primero || lunesDe(primero) > semana || semana > hoy) {
    return { semana, recorrido: null, criticosRepetidos: 0, noRealizado: false, pendiente: false, eventos: 0, semaforo: null };
  }

  let recorrido: R | null;
  let noRealizado = false;
  let pendiente = false;
  if (frecuenciaDias <= 7) {
    recorrido = masReciente(recorridos.filter(r => r.semana === semana));
    const cerrado = recorrido?.estatus === 'Cerrado' && (recorrido.cerrado || recorrido.fecha).slice(0, 10) <= domingo;
    const yaCuenta = hoy >= sumarDias(semana, 2); // miércoles
    noRealizado = !cerrado && yaCuenta;
    pendiente = !cerrado && !yaCuenta;
  } else {
    const corte = hoy < domingo ? hoy : domingo;
    recorrido = masReciente(recorridos.filter(r => r.estatus === 'Cerrado' && r.fecha <= corte));
    noRealizado = diasEntre(recorrido?.fecha || primero, corte) > frecuenciaDias;
  }
  const criticosRepetidos = recorrido?.criticosRepetidos || 0;
  const eventos = criticosRepetidos + (noRealizado ? 1 : 0);
  const sinDato = eventos === 0 && recorrido?.estatus !== 'Cerrado';
  return { semana, recorrido, criticosRepetidos, noRealizado, pendiente, eventos, semaforo: sinDato ? null : semaforoDeEventos(eventos) };
}

// ---------------------------------------------------------------- áreas

/** Supervisor del titular del mueble. "" si no se encuentra. */
export function responsableDeMueble(
  numero: string,
  muebles: { numero: string; titular: string }[],
  vendedores: { nombre: string; supervisor: string }[],
): string {
  const titular = muebles.find(m => m.numero === numero)?.titular;
  return vendedores.find(v => mismoNombre(v.nombre, titular))?.supervisor || '';
}

/** "Prebodega 07-A" + "TORNILLERIA" → "Prebodega 7 · Lado A · Tornilleria". Las demás áreas quedan igual. */
export function etiquetaArea(area: string, familia = ''): string {
  const m = /^Prebodega 0*(\d+)-([AB])$/.exec(area);
  if (!m) return area;
  const f = familia.trim().replace(/\s+/g, ' ').toLowerCase();
  return [`Prebodega ${m[1]}`, `Lado ${m[2]}`, f && f[0].toUpperCase() + f.slice(1)].filter(Boolean).join(' · ');
}

/** "P05" → "P05 Pasillos libres". */
export const nombrePunto = (id: string) => `${id} ${PUNTOS_5S.find(p => p.id === id)?.nombre || ''}`.trim();

/** Hallazgos sin corregir: vencidos primero, luego críticos, luego por fecha compromiso. */
export function pendientes5S<H extends { estatus: string; fechaCompromiso: string; critico: boolean }>(hallazgos: H[], hoy: string): H[] {
  return hallazgos
    .filter(h => h.estatus === 'Abierto' || h.estatus === 'Vencido')
    .map(h => ({ ...h, estatus: estaVencido(h, hoy) ? 'Vencido' : 'Abierto' }))
    .sort((a, b) => Number(b.estatus === 'Vencido') - Number(a.estatus === 'Vencido') || Number(b.critico) - Number(a.critico) ||
      a.fechaCompromiso.localeCompare(b.fechaCompromiso));
}

/**
 * Recorridos no hechos de UNA tienda, con la misma regla que el semáforo. Uno por semana en las semanales;
 * en las de cada 15 días, uno por cada vez que se pasó el plazo (no se repite mientras siga sin visita).
 */
export function noRealizados(recorridos: RecorridoResumen[], frecuenciaDias: number, hoy: string): { semana: string; fecha: string }[] {
  const primero = recorridos.reduce((m, r) => (!m || r.fecha < m ? r.fecha : m), '');
  const lista: { semana: string; fecha: string }[] = [];
  if (!primero) return lista;
  for (let s = lunesDe(primero); s <= hoy; s = sumarDias(s, 7)) {
    const e = estadoSemana(recorridos, frecuenciaDias, s, hoy);
    if (!e.noRealizado) continue;
    // Semanal: el lunes que tocaba. Cada 15 días: el día en que se pasó el plazo.
    const fecha = frecuenciaDias <= 7 ? s : sumarDias(e.recorrido?.fecha || primero, frecuenciaDias + 1);
    if (lista[lista.length - 1]?.fecha !== fecha) lista.push({ semana: s, fecha });
  }
  return lista;
}

/** Los puntos que más salen "No" (sin contar P21, que es automático). */
export function puntosQueMasFallan(resultados: { punto: string; resultado: string }[], cuantos = 5) {
  const cuenta = new Map<string, { punto: string; fallas: number; evaluados: number }>();
  resultados.forEach(r => {
    if (r.punto === PUNTO_AUTOMATICO || r.resultado === 'No aplica') return;
    const c = cuenta.get(r.punto) || { punto: r.punto, fallas: 0, evaluados: 0 };
    c.evaluados++;
    if (r.resultado === 'No') c.fallas++;
    cuenta.set(r.punto, c);
  });
  return Array.from(cuenta.values()).filter(c => c.fallas)
    .sort((a, b) => b.fallas - a.fallas || b.fallas / b.evaluados - a.fallas / a.evaluados || a.punto.localeCompare(b.punto))
    .slice(0, cuantos);
}
