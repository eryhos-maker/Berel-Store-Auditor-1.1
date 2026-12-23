import React, { useEffect, useState } from 'react';
import { AreaCatalogo5S } from '../../types';
import { SheetsService } from '../../services/sheetsService';
import { etiquetaArea } from '../../services/calificacion5S';

const TIPOS = { M: 'Mezanine', P: 'Prebodega (un lado)', C: 'Bodega de Centro de Color', B: 'Berel' } as const;
const NUEVA: AreaCatalogo5S = { id: '', tienda: '', area: '', tipo: 'B', mueble: '', captura: '', responsable: '', responsableMapa: '', frecuenciaDias: 7, activo: true };
const campo = 'mt-1 block w-full rounded-[10px] border border-fdn-campo bg-white p-3 text-base disabled:bg-fdn-surface-2 disabled:text-fdn-muted';
const etiqueta = 'block text-sm font-semibold text-fdn-fg';
const unicos = (l: string[]) => Array.from(new Set(l.filter(Boolean)));

/** Edición de S5_Areas: quién captura, quién corrige, frecuencia, altas y bajas. */
const CatalogoAreas5S: React.FC<{ onCambio: () => void }> = ({ onCambio }) => {
  const [areas, setAreas] = useState<AreaCatalogo5S[] | null>(null);
  const [error, setError] = useState('');
  const [edit, setEdit] = useState<AreaCatalogo5S | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [errorForm, setErrorForm] = useState('');
  const [aviso, setAviso] = useState('');

  const cargar = () => {
    setError('');
    SheetsService.getAreas5S().then(setAreas).catch(e => setError((e as Error).message));
  };
  useEffect(cargar, []);

  const cambiar = (c: Partial<AreaCatalogo5S>) => setEdit(e => (e ? { ...e, ...c } : e));
  const guardar = async () => {
    if (!edit) return;
    setGuardando(true);
    setErrorForm('');
    try {
      setAreas(await SheetsService.guardarArea5SCatalogo(edit));
      setAviso(`Se guardó ${edit.tienda} · ${edit.area}.`);
      setEdit(null);
      onCambio();
    } catch (e) {
      setErrorForm((e as Error).message);
    } finally {
      setGuardando(false);
    }
  };

  if (error) {
    return (
      <div className="bg-white p-6 text-center rounded-2xl border border-fdn-line shadow-fdn">
        <p className="text-fdn-error font-semibold mb-3">{error}</p>
        <button onClick={cargar} className="min-h-[44px] px-4 rounded-xl bg-fdn-red text-white font-extrabold">Reintentar</button>
      </div>
    );
  }
  if (!areas) return <p className="text-center text-fdn-muted py-10 animate-pulse">Cargando áreas…</p>;
  const tiendas = unicos(areas.map(a => a.tienda));
  const personas = unicos(areas.flatMap(a => [a.captura, a.responsable, a.responsableMapa]));

  return (
    <div className="space-y-4">
      <section className="bg-white p-4 rounded-2xl border border-fdn-line shadow-fdn flex flex-wrap justify-between items-center gap-3">
        <p className="text-sm text-fdn-muted max-w-[60ch]">Lo ya capturado conserva el responsable que tenía. El de las prebodegas sale del mapa de muebles: se cambia en "Muebles y responsables".</p>
        <button onClick={() => { setErrorForm(''); setAviso(''); setEdit({ ...NUEVA }); }} className="min-h-[44px] px-4 rounded-xl bg-fdn-red hover:bg-fdn-red-ink text-white font-extrabold">Agregar área</button>
        {aviso && <p className="w-full text-sm font-semibold text-fdn-ok bg-fdn-ok-bg rounded-[10px] p-3" role="status">{aviso}</p>}
      </section>
      {tiendas.map(t => {
        const suyas = areas.filter(a => a.tienda === t);
        return (
          <section key={t} className="bg-white p-4 rounded-2xl border border-fdn-line shadow-fdn">
            <h3 className="font-extrabold">{t}</h3>
            <p className="text-sm text-fdn-muted">Captura {suyas[0].captura} · cada {suyas[0].frecuenciaDias} días</p>
            <ul className="mt-2 divide-y divide-fdn-line">
              {suyas.map(a => (
                <li key={a.id} className={`flex items-center justify-between gap-3 min-h-[48px] ${a.activo ? '' : 'opacity-60'}`}>
                  <span className="min-w-0 text-sm"><b>{etiquetaArea(a.area)}</b>{!a.activo && ' (inactiva)'}<br />
                    <span className="text-fdn-muted">{(a.tipo === 'P' ? a.responsableMapa : a.responsable) || 'Sin responsable'}</span></span>
                  <button onClick={() => { setErrorForm(''); setAviso(''); setEdit({ ...a }); }} className="min-h-[44px] px-3 font-bold text-fdn-blue" aria-label={`Editar ${t} ${a.area}`}>Editar</button>
                </li>
              ))}
            </ul>
          </section>
        );
      })}

      {edit && (
        <div className="fixed inset-0 z-50 bg-[rgba(22,33,58,.6)] flex items-end min-[700px]:items-center justify-center" role="dialog" aria-modal="true">
          <div className="bg-white w-full max-w-[560px] max-h-[92vh] overflow-auto rounded-t-2xl min-[700px]:rounded-2xl p-4 space-y-3">
            <h3 className="text-xl font-extrabold">{edit.id ? `${edit.tienda} · ${edit.area}` : 'Agregar área'}</h3>
            {!edit.id && (
              <>
                <label className={etiqueta}>Tienda *<input list="tiendas-5s" className={campo} value={edit.tienda} onChange={e => {
                  const ya = areas.find(a => a.tienda === e.target.value);
                  cambiar({ tienda: e.target.value, ...(ya && { captura: ya.captura, frecuenciaDias: ya.frecuenciaDias }) });
                }} /></label>
                <label className={etiqueta}>Tipo de área *
                  <select className={campo} value={edit.tipo} onChange={e => cambiar({ tipo: e.target.value as AreaCatalogo5S['tipo'] })}>{Object.entries(TIPOS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
                </label>
                <label className={etiqueta}>Nombre del área *<input className={campo} value={edit.area} placeholder={edit.tipo === 'P' ? 'Prebodega 15-A' : 'Bodega'} onChange={e => cambiar({ area: e.target.value })} />
                  <span className="text-xs font-normal text-fdn-muted">Después no se puede cambiar: con el nombre se detectan los repetidos.</span></label>
              </>
            )}
            {edit.tipo === 'P' ? (
              <label className={etiqueta}>Mueble de abajo *<input className={campo} value={edit.mueble} placeholder="M-15A" onChange={e => cambiar({ mueble: e.target.value.toUpperCase() })} />
                <span className="text-xs font-normal text-fdn-muted">Responsable según el mapa: {edit.responsableMapa || 'se busca al guardar'}</span></label>
            ) : (
              <label className={etiqueta}>Responsable de corregir<input list="personas-cat5s" className={campo} value={edit.responsable} onChange={e => cambiar({ responsable: e.target.value })} /></label>
            )}
            <div className="grid grid-cols-2 gap-3">
              <label className={etiqueta}>Quién captura *<input list="personas-cat5s" className={campo} value={edit.captura} onChange={e => cambiar({ captura: e.target.value })} /></label>
              <label className={etiqueta}>Frecuencia *
                <select className={campo} value={edit.frecuenciaDias} onChange={e => cambiar({ frecuenciaDias: Number(e.target.value) })}><option value={7}>Cada lunes</option><option value={15}>Cada 15 días</option></select>
              </label>
            </div>
            <p className="text-xs text-fdn-muted">Quién captura y la frecuencia se aplican a toda la tienda.</p>
            <label className="flex items-center gap-3 min-h-[44px] font-semibold"><input type="checkbox" className="w-5 h-5" checked={edit.activo} onChange={e => cambiar({ activo: e.target.checked })} /> Activa (aparece en el recorrido)</label>
            {errorForm && <p className="text-sm font-semibold text-fdn-error bg-fdn-error-bg rounded-[10px] p-3" role="alert">{errorForm}</p>}
            <div className="flex gap-3 pt-1">
              <button onClick={() => setEdit(null)} disabled={guardando} className="min-h-[48px] px-4 rounded-xl bg-fdn-surface-2 font-extrabold">Cancelar</button>
              <button onClick={guardar} disabled={guardando} className="flex-1 min-h-[48px] rounded-xl bg-fdn-red hover:bg-fdn-red-ink text-white font-extrabold disabled:opacity-60">{guardando ? 'Guardando…' : 'Guardar área'}</button>
            </div>
          </div>
        </div>
      )}
      <datalist id="tiendas-5s">{tiendas.map(t => <option key={t} value={t} />)}</datalist>
      <datalist id="personas-cat5s">{personas.map(t => <option key={t} value={t} />)}</datalist>
    </div>
  );
};

export default CatalogoAreas5S;
