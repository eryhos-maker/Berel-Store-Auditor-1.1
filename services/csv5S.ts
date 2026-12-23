// CSV del Recorrido 5S para el tablero de Gerencia. Las columnas y su orden son un acuerdo: no cambiarlas.
import type { Datos5S } from '../types.ts';
import { estaVencido, noRealizados, nombrePunto } from './calificacion5S.ts';

export const COLUMNAS_CSV_5S = ['fecha', 'tienda', 'área', 's', 'punto', 'resultado', 'critico', 'repetido', 'responsable', 'fecha_compromiso', 'estatus', 'comentario'];

export interface FiltroCSV { desde?: string; hasta?: string; tienda?: string }

const siNo = (v: boolean) => (v ? 'Sí' : 'No');
// Excel toma como fórmula lo que empieza con = + - @; en un comentario ("- cajas tiradas") solo estorba.
const limpio = (t: string) => t.replace(/^[\s=+\-@]+/, '').trim();

export function filasCSV5S(datos: Datos5S, { desde = '', hasta = '', tienda = '' }: FiltroCSV = {}): string[][] {
  const orden = new Map(datos.areas.map((a, i) => [`${a.tienda}|${a.area}`, i]));
  const hallazgos = new Map(datos.hallazgos.map(h => [`${h.folio}|${h.area}|${h.punto}`, h]));
  const filas: { orden: number; fila: string[] }[] = [];

  datos.recorridos.forEach(r => r.resultados.forEach(x => {
    const h = hallazgos.get(`${r.folio}|${x.area}|${x.punto}`);
    filas.push({
      orden: orden.get(`${r.tienda}|${x.area}`) ?? 9999,
      fila: [r.fecha, r.tienda, x.area, x.s, nombrePunto(x.punto), x.resultado, siNo(x.critico), siNo(x.repetido), x.responsable,
        h?.fechaCompromiso || '', h ? (estaVencido(h, datos.hoy) ? 'Vencido' : h.estatus) : '', limpio(x.comentario)],
    });
  }));

  Array.from(new Set(datos.areas.map(a => a.tienda))).forEach(t => {
    const area = datos.areas.find(a => a.tienda === t)!;
    noRealizados(datos.recorridos.filter(r => r.tienda === t), area.frecuenciaDias, datos.hoy).forEach(n => {
      // No hay área evaluada: responde quien debía hacer el recorrido.
      filas.push({ orden: -1, fila: [n.fecha, t, 'General', 'Disciplina', 'P00 Recorrido no realizado', 'No', 'Sí', 'No', area.captura, '', '', ''] });
    });
  });

  return filas
    .filter(({ fila: [f, t] }) => (!desde || f >= desde) && (!hasta || f <= hasta) && (!tienda || t === tienda))
    .sort((a, b) => a.fila[0].localeCompare(b.fila[0]) || a.fila[1].localeCompare(b.fila[1]) || a.orden - b.orden || a.fila[4].localeCompare(b.fila[4]))
    .map(x => x.fila);
}

/** Texto CSV en UTF-8 con la marca que Excel necesita para leer bien los acentos. */
export function textoCSV5S(filas: string[][]): string {
  const celda = (v: string) => (/[",\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  return '\uFEFF' + [COLUMNAS_CSV_5S, ...filas].map(f => f.map(celda).join(',')).join('\r\n');
}
