import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  PUNTOS_5S, puntosDe, puntosArea, calificacionArea, calificacionRecorrido, estadoSemana, faltantesArea,
  fechaCompromisoMax, responsableDeMueble, etiquetaArea, sumarDias, pendientes5S, type Resultado5S, type TipoArea,
} from '../services/calificacion5S.ts';
// Las pruebas de repetidos y guardado corren el Code.gs real sobre una hoja en memoria.
// @ts-ignore el simulador es JavaScript
import { ctx, reiniciar, ponerHoy, pedir } from '../scripts/simulador-hoja.mjs';
// @ts-ignore
import { cargarDemo } from '../scripts/datos-demo.mjs';

const MINA = 'Ferre Mina';
const FOTO = 'data:image/jpeg;base64,/9j/4AAQ';
const todoSi = (tipo: TipoArea) => Object.fromEntries(puntosDe(tipo).map(p => [p.id, 'Sí'])) as Record<string, Resultado5S>;

let consecutivo = 0;
/** Arma el envío de un área: todo "Sí" salvo lo indicado. */
function envio(tienda: string, area: string, tipo: TipoArea, fecha: string, distintos: Record<string, Resultado5S> = {}) {
  const respuestas: Record<string, any> = {};
  puntosDe(tipo).filter(p => p.id !== 'P21').forEach(p => {
    const resultado = distintos[p.id] || 'Sí';
    respuestas[p.id] = { resultado };
    if (resultado !== 'Sí') respuestas[p.id].comentario = `Detalle de ${p.id}`;
    if (resultado === 'No') Object.assign(respuestas[p.id], { foto: p.critico ? FOTO : '', responsable: 'Francisco', fechaCompromiso: fechaCompromisoMax(fecha, p.critico) });
  });
  return { envio: `envio-${++consecutivo}`, tienda, area, fecha, capturo: 'Itzel', responsable: '', respuestas };
}
const guardar = (e: any) => { ponerHoy(e.fecha); return pedir('s5GuardarArea', { envio: e }); };
const mezanine = (fecha: string, distintos: Record<string, Resultado5S> = {}) => guardar(envio(MINA, 'Mezanine', 'M', fecha, distintos));
const estadoMina = (semana: string, hoy = semana) =>
  estadoSemana(pedir('s5Datos').recorridos.filter((r: any) => r.tienda === MINA), 7, semana, hoy);
const hallazgos = () => pedir('s5Datos').hallazgos;
const resultado = (rec: any, punto: string, area = 'Mezanine') => rec.resultados.find((r: any) => r.area === area && r.punto === punto);

beforeEach(() => { reiniciar(); cargarDemo(ctx); });

// --- Pruebas mínimas pedidas (el número es el de la solicitud) ---

test('1. 21 puntos, 8 críticos; M 16, P 8, C 18, B 18', () => {
  assert.equal(PUNTOS_5S.length, 21);
  assert.equal(PUNTOS_5S.filter(p => p.critico).length, 8);
  assert.deepEqual((['M', 'P', 'C', 'B'] as TipoArea[]).map(t => puntosDe(t).length), [16, 8, 18, 18]);
});

test('2. Puntos posibles: 28, 12, 32 y 32', () => {
  assert.deepEqual((['M', 'P', 'C', 'B'] as TipoArea[]).map(t => puntosArea(t, todoSi(t)).posibles), [28, 12, 32, 32]);
});

test('3. Mezanine con solo P05 en No = 89.3', () => {
  const a = puntosArea('M', { ...todoSi('M'), P05: 'No' });
  assert.deepEqual(a, { posibles: 28, obtenidos: 25 });
  assert.equal(calificacionArea(a), 89.3);
});

test('4. Un lado con solo P10 en No = 75', () => {
  assert.equal(calificacionArea(puntosArea('P', { ...todoSi('P'), P10: 'No' })), 75);
});

test('5. Ferre Mina = 94.2, igual en la app y en el script', () => {
  const lados = Array.from({ length: 28 }, (_, i) => ({ tipo: 'P' as const, ...puntosArea('P', i ? todoSi('P') : { ...todoSi('P'), P10: 'No' }) }));
  const mez = { tipo: 'M' as const, ...puntosArea('M', { ...todoSi('M'), P05: 'No' }) };
  assert.equal(calificacionRecorrido([mez, ...lados]), 94.2);

  let rec = mezanine('2027-01-04', { P05: 'No' });
  const areas = pedir('s5Datos').areas.filter((a: any) => a.tienda === MINA && a.tipo === 'P');
  assert.throws(() => pedir('s5Cerrar', { folio: rec.folio }), /Faltan 28 áreas/);
  areas.forEach((a: any, i: number) => guardar(envio(MINA, a.area, 'P', '2027-01-04', i ? {} : { P10: 'No' })));
  rec = pedir('s5Cerrar', { folio: rec.folio });
  assert.equal(rec.calificacion, 94.2);
  assert.equal(rec.estatus, 'Cerrado');
  assert.equal(rec.criticosFallados, 2);
  assert.match(rec.folio, /^5S-20270104-0001$/);
  // Cerrar otra vez no cambia nada.
  assert.deepEqual(pedir('s5Cerrar', { folio: rec.folio }), rec);
});

test('6. P05 falla el 4 y el 11 de enero: 1 evento, amarillo', () => {
  mezanine('2027-01-04', { P05: 'No' });
  const rec = mezanine('2027-01-11', { P05: 'No' });
  assert.equal(resultado(rec, 'P05').repetido, true);
  const e = estadoMina('2027-01-11');
  assert.equal(e.eventos, 1);
  assert.equal(e.semaforo, 'AMARILLO');
});

test('7. Además se repite P18: 2 eventos, rojo', () => {
  mezanine('2027-01-04', { P05: 'No', P18: 'No' });
  mezanine('2027-01-11', { P05: 'No', P18: 'No' });
  const e = estadoMina('2027-01-11');
  assert.equal(e.eventos, 2);
  assert.equal(e.semaforo, 'ROJO');
});

test('8. No, Sí, No: no es repetido', () => {
  mezanine('2027-01-04', { P05: 'No' });
  mezanine('2027-01-11');
  const rec = mezanine('2027-01-18', { P05: 'No' });
  assert.equal(resultado(rec, 'P05').repetido, false);
  assert.equal(rec.criticosRepetidos, 0);
  assert.equal(hallazgos()[0].estatus, 'Corregido');
  assert.equal(hallazgos()[0].fechaCierre, '2027-01-11');
  assert.equal(hallazgos()[0].cerro, 'Itzel');
});

test('9. Un menor repetido se marca pero no mueve el semáforo', () => {
  mezanine('2027-01-04', { P20: 'No' });
  const rec = mezanine('2027-01-11', { P20: 'No' });
  assert.equal(resultado(rec, 'P20').repetido, true);
  assert.equal(estadoMina('2027-01-11').eventos, 0);
});

test('10. P05 en mezanine y luego en Centro de Color: no es repetido', () => {
  mezanine('2027-01-04', { P05: 'No' });
  const rec = guardar(envio('Centro de Color', 'Bodega', 'C', '2027-01-11', { P05: 'No' }));
  assert.equal(resultado(rec, 'P05', 'Bodega').repetido, false);
});

test('11. Reintentar un guardado no duplica nada, ni las fotos', () => {
  mezanine('2027-01-04', { P05: 'No' });
  const e = envio(MINA, 'Mezanine', 'M', '2027-01-11', { P05: 'No', P04: 'No' });
  const uno = guardar(e);
  const antes = pedir('s5Datos');
  assert.deepEqual(guardar(e), uno);
  assert.deepEqual(pedir('s5Datos'), antes);
  assert.equal(antes.recorridos.length, 2);
  assert.equal(uno.resultados.length, 16);
  assert.equal(antes.hallazgos.length, 3);
});

// --- Reglas de apoyo ---

test('El checklist del script es igual al de la app', () => {
  assert.deepEqual(JSON.parse(JSON.stringify(ctx.PUNTOS_5S)), PUNTOS_5S.map(p => [p.id, p.s, p.areas.join(''), p.critico]));
});

test('setup crea 37 áreas una sola vez y respeta lo editado', () => {
  const areas = pedir('s5Datos').areas;
  assert.equal(areas.length, 37);
  assert.equal(areas.filter((a: any) => a.responsable === 'Mairani').length, 17);
  assert.equal(areas.filter((a: any) => a.responsable === 'Esteban').length, 11);
  assert.equal(areas.find((a: any) => a.tienda === 'Berel Zinacantepec').responsable, 'Encargado Berel Zinacantepec');
  ctx.actualizarFila_('S5_Areas', 'ID', 'FM-MEZ', { Responsable: 'Otra persona' });
  ctx.setup();
  assert.equal(pedir('s5Datos').areas.length, 37);
  assert.equal(pedir('s5Datos').areas[0].responsable, 'Otra persona');
});

test('Si cambia el mapa, el historial conserva su responsable', () => {
  guardar(envio(MINA, 'Prebodega 01-A', 'P', '2027-01-04'));
  ctx.actualizarFila_('MM_Vendedores', 'Nómina', 'V1', { Supervisor: 'Esteban' });
  const d = pedir('s5Datos');
  assert.equal(d.recorridos[0].resultados[0].responsable, 'Mairani');
  assert.equal(d.areas.find((a: any) => a.area === 'Prebodega 01-A').responsable, 'Esteban');
});

test('Sin titular en el mapa: queda sin responsable y se puede elegir a mano', () => {
  ctx.actualizarFila_('MM_Vendedores', 'Nómina', 'V1', { Activo: 'No' });
  assert.equal(pedir('s5Datos').areas.find((a: any) => a.area === 'Prebodega 01-A').responsable, '');
  const rec = guardar({ ...envio(MINA, 'Prebodega 01-A', 'P', '2027-01-04'), responsable: 'Mairani' });
  assert.equal(rec.resultados[0].responsable, 'Mairani');
});

test('Vencido que vuelve a fallar: P21 en No, el anterior reincidió y el nuevo queda ligado', () => {
  mezanine('2027-01-04', { P05: 'No' });
  const rec = mezanine('2027-01-11', { P05: 'No' });
  assert.equal(resultado(rec, 'P21').resultado, 'No');
  const [viejo, nuevo] = hallazgos();
  assert.equal(viejo.estatus, 'Reincidió');
  assert.equal(nuevo.hallazgoAnterior, viejo.id);
  assert.equal(hallazgos().length, 2); // P21 no genera hallazgo
});

test('Corregido entre un recorrido y otro: sigue siendo repetido, pero P21 sale en Sí', () => {
  mezanine('2027-01-04', { P05: 'No' });
  ctx.actualizarFila_('S5_Hallazgos', 'ID', hallazgos()[0].id, { Estatus: 'Corregido' });
  const rec = mezanine('2027-01-11', { P05: 'No' });
  assert.equal(resultado(rec, 'P05').repetido, true);
  assert.equal(resultado(rec, 'P21').resultado, 'Sí');
});

test('Marcar corregido desde Pendientes: guarda quién y cuándo, reintentar no cambia nada', () => {
  mezanine('2027-01-04', { P05: 'No' });
  const id = hallazgos()[0].id;
  ponerHoy('2027-01-08');
  assert.equal(hallazgos()[0].estatus, 'Vencido');
  assert.throws(() => pedir('s5CerrarHallazgo', { cierre: { id, cerro: 'Francisco', comentario: '' } }), /Falta quién/);
  const cierre = { id, cerro: 'Francisco', comentario: 'Se movió, "todo"', foto: FOTO };
  const h = pedir('s5CerrarHallazgo', { cierre });
  assert.deepEqual([h.estatus, h.fechaCierre, h.cerro, h.comentarioCierre], ['Corregido', '2027-01-08', 'Francisco', 'Se movió, "todo"']);
  assert.match(h.fotoCierre, /^https:/);
  assert.deepEqual(pedir('s5CerrarHallazgo', { cierre }), h);
  assert.throws(() => pedir('s5CerrarHallazgo', { cierre: { ...cierre, cerro: 'Itzel' } }), /Ya lo cerró Francisco/);
  // Corregido a tiempo, pero vuelve a fallar: sigue siendo repetido y evento.
  assert.equal(mezanine('2027-01-11', { P05: 'No' }).criticosRepetidos, 1);
});

test('Un hallazgo que reincidió ya no se cierra: se cierra el nuevo', () => {
  mezanine('2027-01-04', { P05: 'No' });
  mezanine('2027-01-11', { P05: 'No' });
  assert.throws(() => pedir('s5CerrarHallazgo', { cierre: { id: hallazgos()[0].id, cerro: 'X', comentario: 'x' } }), /más nuevo/);
});

test('Pendientes: vencidos, luego críticos, luego fecha', () => {
  const h = (id: string, estatus: string, critico: boolean, fechaCompromiso: string) => ({ id, estatus, critico, fechaCompromiso });
  const l = [h('a', 'Abierto', false, '2027-01-17'), h('b', 'Abierto', true, '2027-01-14'), h('c', 'Abierto', true, '2027-01-13'),
    h('d', 'Abierto', false, '2027-01-10'), h('e', 'Vencido', true, '2027-01-11'), h('f', 'Corregido', true, '2027-01-01'), h('g', 'Reincidió', true, '2027-01-01')];
  assert.equal(pendientes5S(l, '2027-01-12').map(x => x.id).join(''), 'edcba');
});

test('No aplica en el recorrido anterior: no es repetido y el hallazgo sigue abierto', () => {
  mezanine('2027-01-04', { P05: 'No' });
  mezanine('2027-01-11', { P05: 'No aplica' });
  assert.equal(hallazgos()[0].estatus, 'Vencido');
  assert.equal(resultado(mezanine('2027-01-18', { P05: 'No' }), 'P05').repetido, false);
});

test('Corregir un área con el recorrido abierto deja todo como si se hubiera capturado bien', () => {
  mezanine('2027-01-04', { P05: 'No', P18: 'No' });
  mezanine('2027-01-11', { P05: 'No' }); // P18 quedó corregido
  const rec = mezanine('2027-01-11', { P18: 'No' }); // era al revés
  const h = hallazgos();
  assert.equal(h.find((x: any) => x.folio !== rec.folio && x.punto === 'P05').estatus, 'Corregido');
  assert.equal(h.find((x: any) => x.folio !== rec.folio && x.punto === 'P18').estatus, 'Reincidió');
  assert.equal(h.length, 3);
  assert.equal(rec.resultados.length, 16);
  assert.equal(rec.criticosRepetidos, 1);
});

test('Un solo recorrido por tienda y semana; cerrado ya no se cambia', () => {
  const uno = guardar(envio('Berel Tepeji', 'Bodega', 'B', '2027-01-05'));
  assert.equal(guardar(envio('Berel Tepeji', 'Bodega', 'B', '2027-01-08', { P04: 'No' })).folio, uno.folio);
  pedir('s5Cerrar', { folio: uno.folio });
  assert.throws(() => guardar(envio('Berel Tepeji', 'Bodega', 'B', '2027-01-09')), /ya está cerrado/);
});

test('El script rechaza lo que falta', () => {
  const con = (cambio: any) => { const e = envio(MINA, 'Mezanine', 'M', '2027-01-04', { P05: 'No' }); Object.assign(e.respuestas.P05, cambio); return () => guardar(e); };
  assert.throws(con({ foto: '' }), /falta la foto/);
  assert.throws(con({ comentario: ' ' }), /falta el comentario/);
  assert.throws(con({ responsable: 'Sin responsable' }), /falta el responsable/);
  assert.throws(con({ fechaCompromiso: '2027-01-07' }), /fecha compromiso/);
  assert.throws(con({ resultado: 'No aplica', comentario: '' }), /necesita comentario/);
  assert.equal(pedir('s5Datos').recorridos.length, 0);
});

test('faltantesArea avisa lo mismo en el celular', () => {
  const r = { ...todoSi('P'), P10: 'No', P07: 'No' } as Record<string, Resultado5S>;
  const f = faltantesArea('P', '2027-01-04', r, { P07: 'x' }, { P07: { responsable: 'Mairani', fechaCompromiso: '2027-01-10' } });
  assert.deepEqual(f, ['P10: falta comentario, foto, responsable, fecha compromiso válida']);
});

test('Área toda en No aplica no entra al promedio', () => {
  assert.equal(calificacionRecorrido([{ tipo: 'M', posibles: 0, obtenidos: 0 }, { tipo: 'P', posibles: 12, obtenidos: 9 }]), 75);
  assert.equal(calificacionRecorrido([{ tipo: 'C', posibles: 0, obtenidos: 0 }]), null);
});

const rec = (fecha: string, cerrado = fecha, criticosRepetidos = 0) => ({
  semana: sumarDias(fecha, -((new Date(`${fecha}T00:00:00Z`).getUTCDay() + 6) % 7)), fecha, estatus: cerrado ? 'Cerrado' : 'Abierto', cerrado, criticosRepetidos,
});

test('Semanal no hecho: pendiente lunes y martes, evento desde el miércoles, se quita al cerrar en la semana', () => {
  const l = [rec('2027-01-04')];
  assert.equal(estadoSemana(l, 7, '2027-01-11', '2027-01-12').pendiente, true);
  assert.equal(estadoSemana(l, 7, '2027-01-11', '2027-01-12').semaforo, null);
  assert.equal(estadoSemana(l, 7, '2027-01-11', '2027-01-13').semaforo, 'AMARILLO');
  assert.equal(estadoSemana([...l, rec('2027-01-11', '2027-01-14')], 7, '2027-01-11', '2027-01-15').semaforo, 'VERDE');
  assert.equal(estadoSemana([...l, rec('2027-01-11', '')], 7, '2027-01-11', '2027-01-20').noRealizado, true);
  assert.equal(estadoSemana(l, 7, '2026-12-28', '2027-01-13').semaforo, null); // antes del primero no cuenta
});

test('Bereles: 15 días exactos está bien, 16 es evento, y conserva su última visita', () => {
  const l = [rec('2027-01-04', '2027-01-04', 1)];
  assert.equal(estadoSemana(l, 15, '2027-01-11', '2027-01-12').semaforo, 'AMARILLO');
  assert.equal(estadoSemana(l, 15, '2027-01-18', '2027-01-19').eventos, 1);
  assert.equal(estadoSemana(l, 15, '2027-01-18', '2027-01-20').eventos, 2);
  assert.equal(estadoSemana([...l, rec('2027-01-21')], 15, '2027-01-18', '2027-01-21').semaforo, 'VERDE');
});

test('Fechas compromiso, responsable y nombre del área', () => {
  assert.equal(fechaCompromisoMax('2027-01-04', true), '2027-01-06');
  assert.equal(fechaCompromisoMax('2027-01-04', false), '2027-01-10');
  assert.equal(fechaCompromisoMax('2027-01-10', false), '2027-01-10');
  assert.equal(responsableDeMueble('M-7A', [{ numero: 'M-7A', titular: 'Fátima' }], [{ nombre: 'fatima', supervisor: 'Esteban' }]), 'Esteban');
  assert.equal(responsableDeMueble('M-9Z', [], []), '');
  assert.equal(etiquetaArea('Prebodega 07-A', 'TORNILLERÍA'), 'Prebodega 7 · Lado A · Tornillería');
  assert.equal(etiquetaArea('Mezanine'), 'Mezanine');
});
