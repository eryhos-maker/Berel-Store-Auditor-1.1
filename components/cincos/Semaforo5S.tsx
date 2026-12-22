import React from 'react';
import { Datos5S } from '../../types';
import { estadoSemana, etiquetaArea, mensajeSemaforo, nombrePunto, Semaforo5S } from '../../services/calificacion5S';
import { SemaforoChip } from '../mueble/SemaforoChip';

/** Chip del semáforo; gris cuando todavía no hay nada que medir. */
export const Semaforo5SChip: React.FC<{ semaforo: Semaforo5S | null; grande?: boolean }> = ({ semaforo, grande }) =>
  semaforo ? <SemaforoChip semaforo={semaforo} grande={grande} /> : (
    <span className="inline-flex rounded-full font-bold px-3 py-1 text-sm bg-fdn-surface-2 text-fdn-muted whitespace-nowrap">Pendiente</span>
  );

/** Semáforo de cada tienda en una semana (lunes), con lo que lo mueve. */
export const SemaforoTiendas: React.FC<{ datos: Datos5S; semana: string; hoy: string }> = ({ datos, semana, hoy }) => {
  const tiendas = Array.from(new Set(datos.areas.map(a => a.tienda)));
  const sinIniciar = tiendas.filter(t => !datos.recorridos.some(r => r.tienda === t && r.semana <= semana));
  return (
    <div className="grid gap-2 grid-cols-1 min-[640px]:grid-cols-2">
      {tiendas.filter(t => !sinIniciar.includes(t)).map(t => {
        const recorridos = datos.recorridos.filter(r => r.tienda === t);
        const dias = datos.areas.find(a => a.tienda === t)!.frecuenciaDias;
        const e = estadoSemana(recorridos, dias, semana, hoy);
        const repetidos = (e.recorrido?.resultados || []).filter(r => r.critico && r.repetido);
        return (
          <article key={t} className="bg-white rounded-2xl border border-fdn-line shadow-fdn p-3.5 min-w-0">
            <div className="flex justify-between items-start gap-2">
              <div className="min-w-0">
                <h3 className="font-extrabold leading-tight">{t}</h3>
                <p className="text-sm text-fdn-muted">
                  {e.recorrido?.estatus === 'Cerrado' ? `Calificación ${e.recorrido.calificacion ?? '—'}` : e.recorrido ? 'Recorrido sin cerrar' : 'Sin recorrido esta semana'}
                </p>
              </div>
              <Semaforo5SChip semaforo={e.semaforo} />
            </div>
            {e.eventos > 0 && (
              <ul className="mt-2 text-sm space-y-0.5 list-disc pl-5">
                {e.noRealizado && <li>{dias <= 7 ? 'Recorrido de la semana sin cerrar' : `Más de ${dias} días sin recorrido cerrado`}</li>}
                {repetidos.map(r => <li key={r.area + r.punto}>Repetido: {nombrePunto(r.punto)} · {etiquetaArea(r.area)}</li>)}
              </ul>
            )}
            {mensajeSemaforo(e.semaforo) && (
              <p className={`mt-2 p-2 rounded-lg text-sm font-bold ${e.semaforo === 'ROJO' ? 'bg-fdn-error-bg text-fdn-error' : 'bg-fdn-warn-bg text-fdn-warn'}`}>{mensajeSemaforo(e.semaforo)}</p>
            )}
          </article>
        );
      })}
      {sinIniciar.length > 0 && <p className="min-[640px]:col-span-2 text-sm text-fdn-muted px-1"><b>Sin iniciar:</b> {sinIniciar.join(', ')}.</p>}
    </div>
  );
};
