import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { fechaCompromisoMax, noRealizados, puntosQueMasFallan } from '../services/calificacion5S.ts';
import { puntosCaptura } from '../services/borradores5S.ts';
import { COLUMNAS_CSV_5S, filasCSV5S, textoCSV5S } from '../services/csv5S.ts';
// @ts-ignore el simulador es JavaScript
import { ctx, reiniciar, ponerHoy, pedir } from '../scripts/simulador-hoja.mjs';
// @ts-ignore
import { cargarDemo } from '../scripts/datos-demo.mjs';

let n = 0;
const guardar = (tienda: string, area: string, tipo: any, fecha: string, nos: Record<string, string> = {}, cerrar = false) => {
  ponerHoy(fecha);
  const r = pedir('s5GuardarArea', { envio: { envio: `c${++n}`, tienda, area, fecha, capturo: 'Itzel', respuestas: Object.fromEntries(puntosCaptura(tipo).map(p => [p.id,
    nos[p.id] ? { resultado: 'No', comentario: nos[p.id], foto: 'data:image/jpeg;base64,/9j/4AAQ', responsable: 'Otra persona', fechaCompromiso: fechaCompromisoMax(fecha, p.critico) } : { resultado: 'Sí' }])) } });
  return cerrar ? pedir('s5Cerrar', { folio: r.folio }) : r;
};
/** Lector de CSV independiente, para comprobar que comillas, comas y saltos sobreviven. */
const leer = (t: string) => {
  const filas: string[][] = [['']]; let q = false;
  for (let i = 1; i < t.length; i++) {
    const c = t[i], f = filas[filas.length - 1];
    if (q) { if (c === '"' && t[i + 1] === '"') { f[f.length - 1] += '"'; i++; } else if (c === '"') q = false; else f[f.length - 1] += c; }
    else if (c === '"') q = true; else if (c === ',') f.push(''); else if (c === '\r') { i++; filas.push(['']); } else f[f.length - 1] += c;
  }
  return filas;
};
beforeEach(() => { reiniciar(); cargarDemo(ctx); });

test('12. CSV: 12 columnas exactas, comas, comillas y acentos', () => {
  const comentario = 'Cajón "azul", pasillo 3\nniño, ñ y ü';
  guardar('Centro de Color', 'Bodega', 'C', '2027-01-04', { P05: comentario }, true);
  const texto = textoCSV5S(filasCSV5S(pedir('s5Datos')));
  assert.equal(texto.charCodeAt(0), 0xFEFF);
  const filas = leer(texto);
  assert.equal(filas[0].join(','), 'fecha,tienda,área,s,punto,resultado,critico,repetido,responsable,fecha_compromiso,estatus,comentario');
  assert.equal(COLUMNAS_CSV_5S.length, 12);
  assert.equal(filas.length, 19); // encabezado + 18 puntos
  assert(filas.every(f => f.length === 12));
  assert.deepEqual(filas.find(f => f[4].startsWith('P05')),
    ['2027-01-04', 'Centro de Color', 'Bodega', 'Ordenar', 'P05 Pasillos libres', 'No', 'Sí', 'No', 'Encargado Centro de Color', '2027-01-06', 'Abierto', comentario]);
  assert.deepEqual(filas.find(f => f[4].startsWith('P06'))!.slice(5), ['Sí', 'No', 'No', 'Encargado Centro de Color', '', '', '']);
});

test('CSV: repetido, estatus y nombre de prebodega', () => {
  guardar('Ferre Mina', 'Prebodega 07-A', 'P', '2027-01-04', { P10: 'x' });
  guardar('Ferre Mina', 'Prebodega 07-A', 'P', '2027-01-11', { P10: '- cajas salidas' });
  const f = filasCSV5S(pedir('s5Datos')).filter(x => x[4].startsWith('P10') || x[4].startsWith('P21'));
  assert.deepEqual(f.map(x => [x[0], x[2], x[5], x[7], x[10], x[11]]), [
    ['2027-01-04', 'Prebodega 07-A', 'No', 'No', 'Reincidió', 'x'], ['2027-01-04', 'Prebodega 07-A', 'Sí', 'No', '', ''],
    ['2027-01-11', 'Prebodega 07-A', 'No', 'Sí', 'Abierto', 'cajas salidas'], ['2027-01-11', 'Prebodega 07-A', 'No', 'No', '', '']]);
});

test('CSV: recorrido no hecho y filtros', () => {
  guardar('Centro de Color', 'Bodega', 'C', '2027-01-04', {}, true);
  guardar('Berel Tepeji', 'Bodega', 'B', '2027-01-05', {}, true);
  ponerHoy('2027-01-12');
  assert.equal(filasCSV5S(pedir('s5Datos')).filter(f => f[4].startsWith('P00')).length, 0);
  ponerHoy('2027-02-10');
  const d = pedir('s5Datos');
  const p00 = filasCSV5S(d).filter(f => f[4].startsWith('P00'));
  assert.deepEqual(p00.filter(f => f[1] === 'Berel Tepeji').map(f => f[0]), ['2027-01-21']); // una sola vez
  assert.deepEqual(p00.filter(f => f[1] === 'Centro de Color').map(f => f[0]), ['2027-01-11', '2027-01-18', '2027-01-25', '2027-02-01', '2027-02-08']);
  assert.deepEqual(p00[0], ['2027-01-11', 'Centro de Color', 'General', 'Disciplina', 'P00 Recorrido no realizado', 'No', 'Sí', 'No', 'Itzel', '', '', '']);
  assert.equal(filasCSV5S(d, { desde: '2027-01-05', hasta: '2027-01-31', tienda: 'Centro de Color' }).length, 3);
});

test('No hechos: el que se cierra tarde en la semana no aparece', () => {
  const r = (fecha: string, semana: string, cerrado: string) => ({ fecha, semana, cerrado, estatus: cerrado ? 'Cerrado' : 'Abierto', criticosRepetidos: 0 });
  assert.deepEqual(noRealizados([r('2027-01-04', '2027-01-04', '2027-01-08 10:00:00'), r('2027-01-11', '2027-01-11', '')], 7, '2027-01-18').map(x => x.fecha), ['2027-01-11']);
  assert.deepEqual(noRealizados([], 7, '2027-01-18'), []);
});

test('Los 5 que más fallan: sin P21 ni No aplica', () => {
  const x = (punto: string, resultado: string) => ({ punto, resultado });
  assert.deepEqual(puntosQueMasFallan([x('P21', 'No'), x('P05', 'No'), x('P05', 'Sí'), x('P04', 'No'), x('P04', 'No aplica'), x('P06', 'Sí')]),
    [{ punto: 'P04', fallas: 1, evaluados: 1 }, { punto: 'P05', fallas: 1, evaluados: 2 }]);
});

test('Catálogo de áreas: editar, dar de baja y agregar', () => {
  const area = (nombre: string) => pedir('s5Areas').find((a: any) => a.area === nombre && a.tienda === 'Ferre Mina');
  pedir('s5AreaGuardar', { area: { ...area('Mezanine'), responsable: 'Nuevo', captura: 'Suplente', area: 'Otro nombre' } });
  assert.equal(area('Mezanine').responsable, 'Nuevo'); // el nombre no cambió
  assert.equal(area('Prebodega 14-B').captura, 'Suplente'); // toda la tienda
  pedir('s5AreaGuardar', { area: { ...area('Prebodega 14-B'), activo: false } });
  assert.equal(area('Prebodega 14-B').activo, false);
  assert.equal(pedir('s5Datos').areas.length, 36);
  const nueva = { id: '', tienda: 'berel tepeji', area: 'Patio', tipo: 'B', mueble: '', captura: 'Gabriel', responsable: 'X', frecuenciaDias: 15, activo: true };
  assert.equal(pedir('s5AreaGuardar', { area: nueva }).at(-1).tienda, 'Berel Tepeji');
  assert.throws(() => pedir('s5AreaGuardar', { area: nueva }), /Ya existe/);
  assert.throws(() => pedir('s5AreaGuardar', { area: { ...nueva, tipo: 'P', area: 'Prebodega 15', mueble: 'M-15A' } }), /se nombra así/);
  assert.throws(() => pedir('s5AreaGuardar', { area: { ...nueva, area: 'Z', frecuenciaDias: 30 } }), /7 o 15/);
});

test('El celular baja solo lo reciente, pero lo abierto siempre llega', () => {
  guardar('Centro de Color', 'Bodega', 'C', '2026-10-05', { P05: 'viejo' }, true);
  ponerHoy('2027-01-04');
  const d = pedir('s5Datos', { dias: 60 });
  assert.equal(d.recorridos[0].resultados.length, 0);
  assert.equal(d.hallazgos.length, 1);
  assert.equal(pedir('s5Datos').recorridos[0].resultados.length, 18);
});
