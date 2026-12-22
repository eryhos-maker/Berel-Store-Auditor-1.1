import React, { useEffect, useState } from 'react';
import { Datos5S, Recorrido5S } from '../../types';
import { SheetsService } from '../../services/sheetsService';
import { nombrePunto, puntosQueMasFallan, sumarDias } from '../../services/calificacion5S';
import { filasCSV5S, textoCSV5S } from '../../services/csv5S';
import CatalogoAreas5S from './CatalogoAreas5S';
import DetalleRecorrido5S from './DetalleRecorrido5S';
import GraficaSemanas5S from './GraficaSemanas5S';
import { SemaforoTiendas } from './Semaforo5S';

const fecha = (f: string) => f.split('-').reverse().join('/');
const tarjeta = 'bg-white p-4 rounded-2xl border border-fdn-line shadow-fdn';
const titulo = 'text-sm font-bold text-fdn-blue-ink uppercase tracking-wide mb-3';
const campo = 'mt-1 block w-full rounded-md border border-fdn-campo p-2 text-sm bg-fdn-bg';

const Consola5S: React.FC = () => {
  const [datos, setDatos] = useState<Datos5S | null>(null);
  const [error, setError] = useState('');
  const [vista, setVista] = useState<'RESUMEN' | 'HISTORIAL' | 'AREAS'>('RESUMEN');
  const [semana, setSemana] = useState('');
  const [tienda, setTienda] = useState('');
  const [desde, setDesde] = useState('');
  const [hasta, setHasta] = useState('');
  const [abierto, setAbierto] = useState<Recorrido5S | null>(null);

  const cargar = () => {
    setError('');
    SheetsService.getDatos5S().then(d => { setDatos(d); setSemana(s => s || d.semana); }).catch(e => {
      const m = (e as Error).message;
      setError(/Acción desconocida/.test(m) ? 'Esta hoja todavía no tiene el módulo 5S: falta actualizar su script y publicarlo.' : m);
    });
  };
  useEffect(cargar, []);

  if (error) {
    return (
      <div className={`${tarjeta} text-center`}>
        <p className="text-red-700 font-semibold mb-3">{error}</p>
        <button onClick={cargar} className="bg-fdn-blue text-white px-4 py-2 rounded">Reintentar</button>
      </div>
    );
  }
  if (!datos) return <p className="text-center text-fdn-muted py-10 animate-pulse">Cargando recorridos…</p>;

  const tiendas = Array.from(new Set([...datos.areas.map(a => a.tienda), ...datos.recorridos.map(r => r.tienda)]));
  const primera = datos.recorridos.reduce((m, r) => (r.semana < m ? r.semana : m), datos.semana);
  const semanas: string[] = [];
  for (let s = datos.semana; s >= primera; s = sumarDias(s, -7)) semanas.push(s);
  const ocho = Array.from({ length: 8 }, (_, i) => sumarDias(semana, (i - 7) * 7));
  const enPeriodo = datos.recorridos.filter(r => r.semana >= ocho[0] && r.semana <= semana && (!tienda || r.tienda === tienda));
  const peores = puntosQueMasFallan(enPeriodo.flatMap(r => r.resultados));

  const historial = datos.recorridos
    .filter(r => (!tienda || r.tienda === tienda) && (!desde || r.fecha >= desde) && (!hasta || r.fecha <= hasta))
    .sort((a, b) => b.fecha.localeCompare(a.fecha) || b.folio.localeCompare(a.folio));
  const filas = vista === 'HISTORIAL' ? filasCSV5S(datos, { desde, hasta, tienda }) : [];

  const exportar = () => {
    const url = URL.createObjectURL(new Blob([textoCSV5S(filas)], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `Recorrido_5S_${desde || 'inicio'}_a_${hasta || datos.hoy}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const filtroTienda = (
    <label className="text-xs text-fdn-fg">Tienda
      <select className={campo} value={tienda} onChange={e => setTienda(e.target.value)}><option value="">Todas</option>{tiendas.map(t => <option key={t}>{t}</option>)}</select>
    </label>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap justify-between gap-2">
        <div className="flex gap-1 bg-fdn-surface-2 rounded-xl p-1">
          {([['RESUMEN', 'Resumen'], ['HISTORIAL', 'Historial y CSV'], ['AREAS', 'Áreas']] as const).map(([id, texto]) => (
            <button key={id} aria-pressed={vista === id} onClick={() => { setVista(id); setAbierto(null); }} className={`min-h-[40px] px-3 rounded-lg text-sm font-bold ${vista === id ? 'bg-white shadow-fdn' : 'text-fdn-muted'}`}>{texto}</button>
          ))}
        </div>
        {vista !== 'AREAS' && <button onClick={cargar} className="text-sm border border-fdn-campo bg-white px-3 min-h-[40px] rounded-lg">Actualizar</button>}
      </div>

      {vista === 'RESUMEN' && (
        <>
          <section className={`${tarjeta} grid grid-cols-2 gap-3`}>
            <label className="text-xs text-fdn-fg">Semana
              <select className={campo} value={semana} onChange={e => setSemana(e.target.value)}>{semanas.map(s => <option key={s} value={s}>{fecha(s).slice(0, 5)} al {fecha(sumarDias(s, 6))}</option>)}</select>
            </label>
            {filtroTienda}
          </section>
          <section>
            <h3 className={titulo}>Semáforo y calificación</h3>
            <SemaforoTiendas datos={tienda ? { ...datos, areas: datos.areas.filter(a => a.tienda === tienda) } : datos} semana={semana} hoy={datos.hoy} />
          </section>
          <section className={tarjeta}>
            <h3 className={titulo}>Calificación · últimas 8 semanas</h3>
            <GraficaSemanas5S tiendas={tienda ? [tienda] : tiendas} recorridos={datos.recorridos} semanas={ocho} />
          </section>
          <section className={tarjeta}>
            <h3 className={titulo}>Los 5 puntos que más fallan · últimas 8 semanas</h3>
            {peores.length ? (
              <ol className="space-y-3">
                {peores.map(p => (
                  <li key={p.punto}>
                    <div className="flex justify-between gap-3 text-sm"><span className="font-semibold">{nombrePunto(p.punto)}</span><span className="whitespace-nowrap"><b>{p.fallas}</b> <span className="text-fdn-muted">de {p.evaluados} revisiones</span></span></div>
                    <div className="h-3 mt-1"><div className="h-3 rounded-r-[4px] bg-fdn-blue-2" style={{ width: `${(p.fallas / peores[0].fallas) * 100}%` }} /></div>
                  </li>
                ))}
              </ol>
            ) : <p className="text-sm text-fdn-muted">Sin fallas en este periodo.</p>}
          </section>
        </>
      )}

      {vista === 'HISTORIAL' && abierto && <DetalleRecorrido5S recorrido={abierto} datos={datos} onCerrar={() => setAbierto(null)} />}
      {vista === 'HISTORIAL' && !abierto && (
        <section className={tarjeta}>
          <div className="grid grid-cols-2 min-[720px]:grid-cols-4 gap-3 items-end">
            <label className="text-xs text-fdn-fg">Desde<input type="date" className={campo} value={desde} onChange={e => setDesde(e.target.value)} /></label>
            <label className="text-xs text-fdn-fg">Hasta<input type="date" className={campo} value={hasta} onChange={e => setHasta(e.target.value)} /></label>
            {filtroTienda}
            <button onClick={exportar} disabled={!filas.length} className="min-h-[44px] rounded-lg bg-fdn-blue text-white font-bold text-sm px-3 disabled:opacity-50">Exportar CSV ({filas.length} filas)</button>
          </div>
          <h3 className={`${titulo} mt-5`}>Recorridos ({historial.length})</h3>
          {!historial.length && <p className="text-sm text-fdn-muted py-4 text-center">No hay recorridos con esos filtros.</p>}
          <ul className="divide-y divide-fdn-line">
            {historial.map(r => (
              <li key={r.folio}>
                <button onClick={() => { setAbierto(r); window.scrollTo(0, 0); }} className="w-full min-h-[60px] py-2 flex justify-between items-center gap-3 text-left">
                  <span className="min-w-0"><b>{r.tienda}</b><br /><span className="text-sm text-fdn-muted font-sans">{fecha(r.fecha)} · {r.capturo} · {r.folio}</span></span>
                  <span className="text-right whitespace-nowrap"><b className="text-lg">{r.calificacion ?? '—'}</b><br />
                    <span className="text-sm text-fdn-muted font-sans">{r.estatus === 'Abierto' ? 'Sin cerrar' : `${r.criticosFallados} críticos · ${r.criticosRepetidos} repetidos`}</span></span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {vista === 'AREAS' && <CatalogoAreas5S onCambio={cargar} />}
    </div>
  );
};

export default Consola5S;
