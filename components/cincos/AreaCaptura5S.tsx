import React, { useState } from 'react';
import { Hallazgo5S } from '../../types';
import { comprimirFoto } from '../../services/fotos';
import {
  faltantesArea, fechaCompromisoMax, etiquetaArea, Punto5S, Resultado5S, SIN_RESPONSABLE,
} from '../../services/calificacion5S';
import { armarEnvio, Borrador5S, puntosCaptura, Respuesta5S } from '../../services/borradores5S';
import ImagenDrive from '../ImagenDrive';
import { Icono } from '../marca';

interface Props {
  borrador: Borrador5S;
  familia: string;
  responsableCatalogo: string; // "" = se elige a mano
  personas: string[];
  anteriores: Hallazgo5S[]; // hallazgos sin corregir de recorridos anteriores en esta área
  onCambio: (fn: (b: Borrador5S) => Borrador5S) => void;
  onGuardar: () => void;
  onVolver: () => void;
}

const OPCIONES: { valor: Resultado5S; color: string }[] = [
  { valor: 'Sí', color: 'bg-green-600 border-green-600' },
  { valor: 'No', color: 'bg-red-700 border-red-700' },
  { valor: 'No aplica', color: 'bg-gray-600 border-gray-600' },
];
const campo = 'mt-1 block w-full rounded-lg border border-fdn-campo bg-white p-2.5';

const AreaCaptura5S: React.FC<Props> = ({ borrador: b, familia, responsableCatalogo, personas, anteriores, onCambio, onGuardar, onVolver }) => {
  const [procesando, setProcesando] = useState('');
  const [verFaltantes, setVerFaltantes] = useState(false);

  const puntos = puntosCaptura(b.tipo);
  const criticos = puntos.filter(p => p.critico);
  const menores = puntos.filter(p => !p.critico);
  const contestados = puntos.filter(p => b.respuestas[p.id]?.resultado).length;
  const menoresLibres = menores.filter(p => !b.respuestas[p.id]?.resultado).length;

  // Se valida lo mismo que se va a mandar.
  const envio = armarEnvio(b).respuestas;
  const faltan = faltantesArea(
    b.tipo, b.fecha,
    Object.fromEntries(Object.entries(envio).map(([k, r]) => [k, r.resultado])),
    Object.fromEntries(Object.entries(envio).map(([k, r]) => [k, r.comentario])),
    envio,
  );

  const cambiar = (id: string, cambio: Partial<Respuesta5S>) =>
    onCambio(x => ({ ...x, respuestas: { ...x.respuestas, [id]: { ...x.respuestas[id], ...cambio } } }));

  const demasBien = () => onCambio(x => {
    const respuestas = { ...x.respuestas };
    menores.forEach(p => { if (!respuestas[p.id]?.resultado) respuestas[p.id] = { ...respuestas[p.id], resultado: 'Sí' }; });
    return { ...x, respuestas };
  });

  const tomarFoto = async (id: string, archivo?: File) => {
    if (!archivo) return;
    setProcesando(id);
    try {
      cambiar(id, { foto: await comprimirFoto(archivo) });
    } catch (e) {
      alert((e as Error).message);
    } finally {
      setProcesando('');
    }
  };

  const guardar = () => {
    if (!faltan.length) { onGuardar(); return; }
    setVerFaltantes(true);
    document.getElementById(`punto-${faltan[0].slice(0, 3)}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const punto = (p: Punto5S) => {
    const r = b.respuestas[p.id] || {};
    const falta = verFaltantes && faltan.find(f => f.startsWith(p.id));
    const previo = anteriores.find(h => h.punto === p.id);
    const maxima = fechaCompromisoMax(b.fecha, p.critico);
    return (
      <div key={p.id} id={`punto-${p.id}`} className={`p-4 ${falta ? 'bg-fdn-error-bg' : ''}`}>
        <p className="text-[12.8px] font-bold text-fdn-muted">
          {p.id} · {p.nombre}
          {p.critico && <span className="ml-2 text-[11px] font-bold text-red-700 bg-red-50 border border-red-200 rounded px-1.5 py-0.5">CRÍTICO</span>}
        </p>
        <p className="text-base font-semibold text-fdn-fg mt-0.5">{p.pregunta}</p>
        {p.ayuda?.[b.tipo] && <p className="text-sm text-fdn-blue-ink mt-1">{p.ayuda[b.tipo]}</p>}
        {previo && (
          <p className="mt-2 rounded-lg bg-fdn-warn-bg text-fdn-warn text-sm p-2">
            <b>{previo.estatus === 'Vencido' ? 'Vencido' : 'Sin corregir'} del recorrido anterior:</b> {previo.comentario}
          </p>
        )}
        <div className="grid grid-cols-3 gap-2 mt-3">
          {OPCIONES.map(o => (
            <button
              key={o.valor} type="button" aria-pressed={r.resultado === o.valor} onClick={() => cambiar(p.id, { resultado: o.valor })}
              className={`min-h-[56px] rounded-xl text-base font-bold border-2 ${r.resultado === o.valor ? `${o.color} text-white shadow` : 'bg-white border-fdn-line text-fdn-muted'}`}
            >
              {o.valor}
            </button>
          ))}
        </div>

        {r.resultado === 'No aplica' && (
          <textarea
            className={`${campo} mt-3`} rows={2} value={r.comentario || ''} onChange={e => cambiar(p.id, { comentario: e.target.value })}
            placeholder={p.critico ? '¿Por qué no aplica? (obligatorio)' : 'Comentario (opcional)'}
          />
        )}
        {r.resultado === 'No' && (
          <div className="mt-3 rounded-lg border border-red-200 bg-red-50 p-3 space-y-3">
            <div className="flex items-center gap-3">
              {r.foto && (r.foto.startsWith('data:')
                ? <img src={r.foto} alt={`Foto ${p.id}`} className="h-20 w-20 object-cover rounded-lg border" />
                : <ImagenDrive src={r.foto} alt={`Foto ${p.id}`} className="h-20 w-20 object-cover rounded-lg border" />)}
              <label className="flex-1 min-h-[48px] flex items-center justify-center gap-2 rounded-lg border-2 border-dashed border-red-300 bg-white text-red-800 font-semibold cursor-pointer">
                <Icono nombre="camara" tam={20} />
                {procesando === p.id ? 'Procesando foto…' : r.foto ? 'Cambiar foto' : p.critico ? 'Tomar foto (obligatoria)' : 'Tomar foto (opcional)'}
                <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={e => { tomarFoto(p.id, e.target.files?.[0]); e.target.value = ''; }} />
              </label>
            </div>
            <label className="block text-sm text-fdn-fg">¿Qué se encontró?
              <textarea className={campo} rows={2} value={r.comentario || ''} onChange={e => cambiar(p.id, { comentario: e.target.value })} />
            </label>
            <div className="grid grid-cols-1 min-[480px]:grid-cols-2 gap-3">
              <label className="block text-sm text-fdn-fg">Responsable de corregir
                <input list="personas-5s" className={campo} value={r.responsable ?? b.responsable} placeholder={SIN_RESPONSABLE}
                  onChange={e => cambiar(p.id, { responsable: e.target.value })} />
              </label>
              <label className="block text-sm text-fdn-fg">Fecha compromiso
                <input type="date" className={campo} min={b.fecha} max={maxima} value={r.fechaCompromiso || maxima}
                  onChange={e => cambiar(p.id, { fechaCompromiso: e.target.value })} />
                <span className="text-xs text-fdn-muted">Se puede adelantar, no atrasar.</span>
              </label>
            </div>
          </div>
        )}
        {falta && <p className="mt-2 text-sm font-bold text-fdn-error">{falta.slice(5).replace(/^f/, 'F')}</p>}
      </div>
    );
  };

  const titulo = 'text-[12.8px] uppercase tracking-[.09em] font-extrabold text-fdn-blue-ink';
  const tarjeta = 'bg-white mx-2 mt-4 overflow-hidden rounded-2xl border border-fdn-line shadow-fdn';

  return (
    <div className="max-w-2xl mx-auto pb-32">
      <div className="sticky top-0 z-30 bg-white border-b border-fdn-line px-4 py-3 shadow-fdn">
        <p className="text-xs text-fdn-muted">{b.tienda}</p>
        <div className="flex justify-between items-baseline gap-3">
          <h2 className="font-extrabold text-[17px] leading-tight min-w-0">{etiquetaArea(b.area, familia)}</h2>
          <span className="text-sm font-bold text-fdn-muted tabular-nums whitespace-nowrap">{contestados} de {puntos.length}</span>
        </div>
      </div>

      <div className="mx-2 mt-4 px-2 text-sm text-fdn-fg">
        {responsableCatalogo ? <p>Responsable del área: <b>{responsableCatalogo}</b></p> : (
          <label className="block font-semibold">{SIN_RESPONSABLE}. Elige quién corrige esta área:
            <input list="personas-5s" className={campo} value={b.responsable} placeholder="Nombre" onChange={e => { const v = e.target.value; onCambio(x => ({ ...x, responsable: v })); }} />
          </label>
        )}
      </div>

      <section className={tarjeta}>
        <h3 className={`${titulo} px-4 pt-3`}>Críticos</h3>
        <div className="divide-y divide-fdn-line">{criticos.map(punto)}</div>
      </section>

      <section className={tarjeta}>
        <h3 className={`${titulo} px-4 pt-3`}>Menores</h3>
        <div className="p-4 pb-2">
          <button type="button" onClick={demasBien} disabled={!menoresLibres}
            className="w-full min-h-[52px] rounded-xl border-2 border-green-600 text-green-700 bg-fdn-ok-bg font-bold text-base disabled:opacity-50">
            {menoresLibres ? `Los demás están bien (${menoresLibres})` : 'Menores contestados'}
          </button>
          <p className="text-xs text-fdn-muted mt-1.5">Marca "Sí" en los que falten. Puedes corregir cualquiera.</p>
        </div>
        <div className="divide-y divide-fdn-line">{menores.map(punto)}</div>
        <p className="px-4 py-3 text-sm text-fdn-muted border-t border-fdn-line">P21 · Vencidos corregidos: lo contesta la app al guardar.</p>
      </section>
      <datalist id="personas-5s">{personas.map(n => <option key={n} value={n} />)}</datalist>

      <div className="fixed bottom-0 inset-x-0 bg-white border-t border-fdn-line p-3 z-30">
        <div className="max-w-2xl mx-auto flex gap-3">
          <button type="button" onClick={onVolver} className="px-4 py-3 rounded-xl text-fdn-muted font-semibold">Volver</button>
          <button type="button" onClick={guardar} disabled={!!procesando} className="flex-1 min-h-[52px] rounded-xl bg-fdn-red text-white text-lg font-bold shadow disabled:opacity-60">
            {faltan.length ? `Guardar área (faltan ${faltan.length})` : 'Guardar área'}
          </button>
        </div>
      </div>
    </div>
  );
};

export default AreaCaptura5S;
