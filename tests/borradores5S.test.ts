import { test } from 'node:test';
import assert from 'node:assert/strict';
import { armarEnvio, borradorDeEnviada, borradorNuevo, claveBorrador, puntosCaptura } from '../services/borradores5S.ts';
// @ts-ignore el simulador es JavaScript
import { ctx, reiniciar, ponerHoy, pedir } from '../scripts/simulador-hoja.mjs';
// @ts-ignore
import { cargarDemo } from '../scripts/datos-demo.mjs';

test('Críticos primero y sin P21', () => {
  assert.deepEqual(puntosCaptura('P').map(p => p.id), ['P01', 'P10', 'P04', 'P07', 'P14', 'P16', 'P17']);
});

test('El borrador es por tienda, área y semana', () => {
  assert.equal(claveBorrador('T', 'Bodega', '2027-01-04'), claveBorrador('T', 'Bodega', '2027-01-10'));
  assert.notEqual(claveBorrador('T', 'Bodega', '2027-01-10'), claveBorrador('T', 'Bodega', '2027-01-11'));
});

test('Pone responsable y fecha por omisión, y lo enviado se puede reabrir igual', () => {
  reiniciar(); cargarDemo(ctx); ponerHoy('2027-01-04');
  const area = pedir('s5Datos').areas.find((a: any) => a.area === 'Prebodega 01-A');
  const b = borradorNuevo(area, 'Itzel', '2027-01-04');
  puntosCaptura('P').forEach(p => { b.respuestas[p.id] = { resultado: 'Sí', comentario: 'sobra' }; });
  b.respuestas.P10 = { resultado: 'No', comentario: ' Sale 20 cm ', foto: 'data:image/jpeg;base64,/9j/4AAQ' };
  const envio = armarEnvio(b);
  assert.deepEqual(envio.respuestas.P01, { resultado: 'Sí' });
  assert.equal(envio.respuestas.P10.responsable, 'Mairani');
  assert.equal(envio.respuestas.P10.fechaCompromiso, '2027-01-06');

  const rec = pedir('s5GuardarArea', { envio });
  // Dos días después se corrige: la fecha compromiso original sigue siendo válida y la foto no se vuelve a subir.
  ponerHoy('2027-01-06');
  const otra = armarEnvio(borradorDeEnviada(area, rec, pedir('s5Datos').hallazgos, 'Itzel', '2027-01-06'));
  assert.equal(otra.fecha, '2027-01-04');
  assert.match(otra.respuestas.P10.foto!, /^https:\/\/drive/);
  otra.respuestas.P10.comentario = 'Sale 30 cm';
  pedir('s5GuardarArea', { envio: otra });
  const h = pedir('s5Datos').hallazgos;
  assert.equal(h.length, 1);
  assert.equal(h[0].comentario, 'Sale 30 cm');
});
