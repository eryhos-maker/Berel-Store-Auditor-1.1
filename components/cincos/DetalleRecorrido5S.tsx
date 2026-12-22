import React from 'react';
import { Datos5S, Recorrido5S } from '../../types';
import { calificacionArea, estaVencido, etiquetaArea, nombrePunto } from '../../services/calificacion5S';
import ImagenDrive from '../ImagenDrive';

const fecha = (f: string) => f.split('-').reverse().join('/');

/** Un recorrido completo: cada área con su calificación, sus fallas y el seguimiento. */
const DetalleRecorrido5S: React.FC<{ recorrido: Recorrido5S; datos: Datos5S; onCerrar: () => void }> = ({ recorrido: r, datos, onCerrar }) => {
  const areas = Array.from(new Set(r.resultados.map(x => x.area)));
  return (
    <section className="bg-white p-4 rounded-2xl border border-fdn-line shadow-fdn">
      <button onClick={onCerrar} className="min-h-[44px] font-bold text-fdn-blue">← Volver al historial</button>
      <h3 className="text-xl font-extrabold">{r.tienda} · {r.calificacion ?? '—'}</h3>
      <p className="text-sm text-fdn-muted">{r.folio} · {fecha(r.fecha)} · Capturó {r.capturo} · {r.estatus} · {r.criticosFallados} críticos fallados, {r.criticosRepetidos} repetidos</p>
      <div className="mt-3 divide-y divide-fdn-line">
        {areas.map(a => {
          const filas = r.resultados.filter(x => x.area === a);
          const cal = calificacionArea({ posibles: filas.reduce((s, x) => s + x.posibles, 0), obtenidos: filas.reduce((s, x) => s + x.obtenidos, 0) });
          const fallas = filas.filter(x => x.resultado === 'No');
          const noAplica = filas.filter(x => x.resultado === 'No aplica');
          return (
            <details key={a} className="py-1" open={fallas.length > 0 && areas.length < 3}>
              <summary className="cursor-pointer min-h-[44px] flex items-center justify-between gap-3">
                <span className="min-w-0"><b>{etiquetaArea(a, datos.areas.find(x => x.tienda === r.tienda && x.area === a)?.familia)}</b> <span className="text-sm text-fdn-muted">· {filas[0].responsable}</span></span>
                <span className="text-sm whitespace-nowrap">{fallas.length > 0 && <span className="text-fdn-error font-bold mr-3">{fallas.length} en No</span>}<b>{cal ?? 'No aplica'}</b></span>
              </summary>
              <div className="pb-3 space-y-2">
                {fallas.map(x => {
                  const h = datos.hallazgos.find(y => y.folio === r.folio && y.area === a && y.punto === x.punto);
                  return (
                    <div key={x.punto} className="rounded-xl bg-fdn-surface-2 p-3 text-sm">
                      <p className="font-bold">{nombrePunto(x.punto)}{x.critico && <span className="text-red-700"> · Crítico</span>}{x.repetido && <span className="text-fdn-warn"> · Repetido</span>}</p>
                      <p>{x.comentario || (h ? '' : 'Un hallazgo vencido volvió a fallar.')}</p>
                      {h && <p className="text-fdn-muted">Corrige {h.responsable} · Compromiso {fecha(h.fechaCompromiso)} · {estaVencido(h, datos.hoy) ? 'Vencido' : h.estatus}</p>}
                      {h?.cerro && <p className="text-fdn-ok font-semibold">Cerró {h.cerro} el {fecha(h.fechaCierre)}: {h.comentarioCierre}</p>}
                      {h && (h.foto || h.fotoCierre) && (
                        <div className="flex gap-3 mt-2">
                          {[['Antes', h.foto], ['Después', h.fotoCierre]].filter(f => f[1]).map(([n, src]) => (
                            <figure key={n}><ImagenDrive src={src} alt={`${n}: ${nombrePunto(x.punto)}`} className="w-32 h-32 object-cover rounded-lg border" /><figcaption className="text-xs text-fdn-muted">{n}</figcaption></figure>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
                {!fallas.length && <p className="text-sm text-fdn-ok font-semibold">Sin fallas.</p>}
                {noAplica.length > 0 && <p className="text-sm text-fdn-muted">No aplica: {noAplica.map(x => nombrePunto(x.punto) + (x.comentario ? ` (${x.comentario})` : '')).join(', ')}.</p>}
              </div>
            </details>
          );
        })}
      </div>
    </section>
  );
};

export default DetalleRecorrido5S;
