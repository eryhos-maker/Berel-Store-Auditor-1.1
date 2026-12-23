import React, { useState } from 'react';
import { Recorrido5S } from '../../types';

const corta = (f: string) => `${f.slice(8)}/${f.slice(5, 7)}`;

/** Una mini gráfica por tienda (0 a 100). Con 9 tiendas, una sola gráfica de líneas no se podría leer. */
const GraficaSemanas5S: React.FC<{ tiendas: string[]; recorridos: Recorrido5S[]; semanas: string[] }> = ({ tiendas, recorridos, semanas }) => {
  const [activa, setActiva] = useState<{ tienda: string; semana: string } | null>(null);
  const valor = (t: string, s: string) => recorridos.find(r => r.tienda === t && r.semana === s && r.estatus === 'Cerrado')?.calificacion ?? null;

  const conDatos = tiendas.filter(t => semanas.some(s => valor(t, s) !== null));
  if (!conDatos.length) return <p className="text-sm text-fdn-muted">Sin recorridos cerrados en estas 8 semanas.</p>;

  return (
    <div>
      <div className="grid gap-3 grid-cols-1 min-[480px]:grid-cols-2 min-[900px]:grid-cols-3">
        {conDatos.map(t => {
          const valores = semanas.map(s => ({ semana: s, v: valor(t, s) }));
          const elegida = activa?.tienda === t ? valores.find(x => x.semana === activa.semana)! : [...valores].reverse().find(x => x.v !== null);
          return (
            <figure key={t} className="rounded-xl border border-fdn-line p-3 min-w-0" onPointerLeave={() => setActiva(null)}>
              <figcaption className="flex justify-between items-baseline gap-2">
                <span className="font-bold text-sm truncate">{t}</span>
                <span className="text-xs text-fdn-muted whitespace-nowrap">
                  {elegida ? <>Sem. {corta(elegida.semana)}: <b className="text-base text-fdn-fg">{elegida.v ?? 'sin cerrar'}</b></> : 'Sin datos'}
                </span>
              </figcaption>
              <div className="relative h-24 mt-2 ml-7" aria-hidden="true">
                {[100, 50, 0].map(n => (
                  <span key={n} className="absolute inset-x-0 border-t border-fdn-line" style={{ bottom: `${n}%` }}>
                    <span className="absolute -left-7 -top-2 w-5 text-right text-[10px] text-fdn-muted">{n}</span>
                  </span>
                ))}
                <div className="absolute inset-0 grid grid-cols-8 gap-[2px]">
                  {valores.map(({ semana, v }) => (
                    <div key={semana} className="h-full flex items-end justify-center"
                      onPointerEnter={() => setActiva({ tienda: t, semana })} onPointerDown={() => setActiva({ tienda: t, semana })}>
                      {v === null
                        ? <span className="text-[10px] text-fdn-muted leading-none pb-0.5">–</span>
                        : <span className={`w-full max-w-[24px] rounded-t-[4px] ${activa?.tienda === t && activa.semana === semana ? 'bg-fdn-blue' : 'bg-fdn-blue-2'}`} style={{ height: `${v}%` }} />}
                    </div>
                  ))}
                </div>
              </div>
              <div className="ml-7 mt-1 flex justify-between text-[10px] text-fdn-muted" aria-hidden="true"><span>{corta(semanas[0])}</span><span>{corta(semanas[semanas.length - 1])}</span></div>
            </figure>
          );
        })}
      </div>
      <p className="text-xs text-fdn-muted mt-2">Cada barra es una semana (se nombra por su lunes). Un guion es semana sin recorrido cerrado.{conDatos.length < tiendas.length && ` Sin datos: ${tiendas.filter(t => !conDatos.includes(t)).join(', ')}.`}</p>
      <details className="mt-2 text-sm">
        <summary className="cursor-pointer font-bold text-fdn-blue min-h-[32px]">Ver en tabla</summary>
        <div className="overflow-x-auto">
          <table className="min-w-full text-sm tabular-nums">
            <thead><tr className="text-left text-xs text-fdn-muted border-b"><th className="py-2 pr-3">Tienda</th>{semanas.map(s => <th key={s} className="py-2 pr-3 text-right">{corta(s)}</th>)}</tr></thead>
            <tbody>{conDatos.map(t => (
              <tr key={t} className="border-b border-fdn-line"><th className="py-2 pr-3 text-left font-semibold whitespace-nowrap">{t}</th>{semanas.map(s => <td key={s} className="py-2 pr-3 text-right">{valor(t, s) ?? '–'}</td>)}</tr>
            ))}</tbody>
          </table>
        </div>
      </details>
    </div>
  );
};

export default GraficaSemanas5S;
