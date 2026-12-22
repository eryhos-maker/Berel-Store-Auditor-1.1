import React, { useEffect, useRef, useState } from 'react';
import { Datos5S, Hallazgo5S } from '../../types';
import { SheetsService } from '../../services/sheetsService';
import { comprimirFoto } from '../../services/fotos';
import { etiquetaArea, nombrePunto, pendientes5S } from '../../services/calificacion5S';
import { lunesDeSemana, mismoNombre } from '../../services/calificacionMueble';
import { Borradores5S, DIAS_CELULAR, hoyMexico } from '../../services/borradores5S';
import ImagenDrive from '../ImagenDrive';
import { SemaforoTiendas } from './Semaforo5S';
import { Icono, Seccion } from '../marca';

const unicos = (l: string[]) => Array.from(new Set(l.filter(Boolean))).sort((a, b) => a.localeCompare(b));
const fechaCorta = (f: string) => f.split('-').reverse().join('/');
const campo = 'mt-1 block w-full rounded-lg border border-fdn-campo bg-white p-2.5';

/** Pide la foto a la hoja hasta que se ve en pantalla: con muchos pendientes, pedirlas todas juntas tarda. */
const FotoHallazgo: React.FC<{ src: string; alt: string }> = ({ src, alt }) => {
  const caja = useRef<HTMLButtonElement>(null);
  const [visible, setVisible] = useState(false);
  const [grande, setGrande] = useState(false);
  useEffect(() => {
    const o = new IntersectionObserver(e => { if (e.some(x => x.isIntersecting)) { setVisible(true); o.disconnect(); } }, { rootMargin: '200px' });
    if (caja.current) o.observe(caja.current);
    return () => o.disconnect();
  }, []);
  return (
    <button ref={caja} type="button" onClick={() => setGrande(g => !g)} aria-label={grande ? 'Reducir foto' : 'Ampliar foto'}
      className={`${grande ? 'w-full order-last' : 'w-20 h-20'} flex-none rounded-lg border border-fdn-line bg-fdn-surface-2 overflow-hidden grid place-items-center`}>
      {visible && <ImagenDrive src={src} alt={alt} className={grande ? 'w-full h-auto' : 'w-20 h-20 object-cover'} />}
    </button>
  );
};

const FormaCierre: React.FC<{ hallazgo: Hallazgo5S; personas: string[]; onCerrado: (h: Hallazgo5S) => void; onCancelar: () => void }> = ({ hallazgo, personas, onCerrado, onCancelar }) => {
  const [cerro, setCerro] = useState(() => { try { return localStorage.getItem('5s-cerro') || ''; } catch { return ''; } });
  const [comentario, setComentario] = useState('');
  const [foto, setFoto] = useState('');
  const [ocupado, setOcupado] = useState<'' | 'foto' | 'guardar'>('');
  const [error, setError] = useState('');

  const tomarFoto = async (archivo?: File) => {
    if (!archivo) return;
    setOcupado('foto');
    try { setFoto(await comprimirFoto(archivo)); } catch (e) { setError((e as Error).message); } finally { setOcupado(''); }
  };
  const guardar = async () => {
    if (!cerro.trim() || !comentario.trim()) { setError('Falta quién cierra y qué se hizo.'); return; }
    setOcupado('guardar');
    setError('');
    try {
      const h = await SheetsService.cerrarHallazgo5S({ id: hallazgo.id, cerro: cerro.trim(), comentario: comentario.trim(), foto });
      try { localStorage.setItem('5s-cerro', cerro.trim()); } catch { /* no pasa nada */ }
      onCerrado(h);
    } catch (e) {
      setError(`No se guardó: ${(e as Error).message}`);
      setOcupado('');
    }
  };

  return (
    <div className="mt-3 rounded-xl border border-fdn-ok bg-fdn-ok-bg p-3 space-y-3">
      <label className="block text-sm">¿Quién lo cierra?
        <input list="personas-cierre" className={campo} value={cerro} onChange={e => { setCerro(e.target.value); setError(''); }} />
      </label>
      <label className="block text-sm">¿Qué se hizo?
        <textarea className={campo} rows={2} value={comentario} onChange={e => { setComentario(e.target.value); setError(''); }} />
      </label>
      <div className="flex items-center gap-3">
        {foto && <img src={foto} alt="Foto del después" className="h-20 w-20 object-cover rounded-lg border" />}
        <label className="flex-1 min-h-[48px] flex items-center justify-center gap-2 rounded-lg border-2 border-dashed border-fdn-ok bg-white text-fdn-ok font-semibold cursor-pointer">
          <Icono nombre="camara" tam={20} /> {ocupado === 'foto' ? 'Procesando foto…' : foto ? 'Cambiar foto' : 'Foto del después (opcional)'}
          <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={e => { tomarFoto(e.target.files?.[0]); e.target.value = ''; }} />
        </label>
      </div>
      {error && <p className="text-sm font-bold text-fdn-error" role="alert">{error}</p>}
      <div className="flex gap-2">
        <button type="button" onClick={onCancelar} disabled={ocupado === 'guardar'} className="min-h-[48px] px-4 font-semibold text-fdn-muted">Cancelar</button>
        <button type="button" onClick={guardar} disabled={!!ocupado} className="flex-1 min-h-[48px] rounded-xl bg-fdn-ok text-white font-bold disabled:opacity-60">
          {ocupado === 'guardar' ? 'Guardando…' : 'Guardar como corregido'}
        </button>
      </div>
      <datalist id="personas-cierre">{personas.map(n => <option key={n} value={n} />)}</datalist>
    </div>
  );
};

const Pendientes5S: React.FC = () => {
  const [datos, setDatos] = useState<Datos5S | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [tienda, setTienda] = useState('');
  const [responsable, setResponsable] = useState('');
  const [tipo, setTipo] = useState('');
  const [cerrando, setCerrando] = useState('');
  const [listo, setListo] = useState('');

  const cargar = async () => {
    setCargando(true);
    setError('');
    try {
      const d = await SheetsService.getDatos5S(DIAS_CELULAR);
      setDatos(d);
      Borradores5S.guardarDatos(d).catch(console.error);
    } catch (e) {
      const m = (e as Error).message;
      setError(/Acción desconocida/.test(m) ? 'Esta hoja todavía no tiene el módulo 5S: falta actualizar su script y publicarlo.' : m);
    } finally {
      setCargando(false);
    }
  };
  useEffect(() => {
    // Mientras contesta la hoja se muestra la última copia del celular.
    Borradores5S.leerDatos().then(d => { if (d) setDatos(x => x || d); }).catch(console.error);
    cargar();
  }, []);

  if (!datos) {
    return cargando ? <p className="text-center text-fdn-muted py-16 animate-pulse">Cargando pendientes…</p> : (
      <div className="max-w-md mx-auto p-6 text-center">
        <p className="text-red-700 font-semibold mb-4">{error}</p>
        <button onClick={cargar} className="bg-fdn-blue text-white font-bold py-3 px-6 rounded-xl">Reintentar</button>
      </div>
    );
  }

  const hoy = hoyMexico();
  const todos = pendientes5S(datos.hallazgos, hoy);
  const lista = todos.filter(h => (!tienda || h.tienda === tienda) && (!responsable || mismoNombre(h.responsable, responsable)) &&
    (!tipo || h.critico === (tipo === 'critico')));
  const vencidos = lista.filter(h => h.estatus === 'Vencido').length;
  const personas = unicos(datos.areas.flatMap(a => [a.responsable, a.captura]));
  const familia = (h: Hallazgo5S) => datos.areas.find(a => a.tienda === h.tienda && a.area === h.area)?.familia;

  return (
    <div className="max-w-2xl mx-auto px-4 pb-16">
      {error && (
        <div className="mt-4 p-3 rounded-xl bg-fdn-surface-2 text-sm flex items-center justify-between gap-3">
          <span>{error} Estás viendo la última copia de este celular.</span>
          <button type="button" onClick={cargar} className="min-h-[44px] px-4 rounded-xl bg-white border border-fdn-line font-bold">Reintentar</button>
        </div>
      )}
      <Seccion titulo="Semáforo de esta semana" />
      <SemaforoTiendas datos={datos} semana={lunesDeSemana(hoy)} hoy={hoy} />

      <Seccion titulo="Pendientes" />
      <div className="grid grid-cols-1 min-[480px]:grid-cols-3 gap-2">
        <label className="text-sm">Tienda
          <select className={campo} value={tienda} onChange={e => setTienda(e.target.value)}>
            <option value="">Todas</option>{unicos(todos.map(h => h.tienda)).map(t => <option key={t}>{t}</option>)}
          </select>
        </label>
        <label className="text-sm">Responsable
          <select className={campo} value={responsable} onChange={e => setResponsable(e.target.value)}>
            <option value="">Todos</option>{unicos(todos.map(h => h.responsable)).map(t => <option key={t}>{t}</option>)}
          </select>
        </label>
        <label className="text-sm">Tipo
          <select className={campo} value={tipo} onChange={e => setTipo(e.target.value)}>
            <option value="">Todos</option><option value="critico">Críticos</option><option value="menor">Menores</option>
          </select>
        </label>
      </div>
      <p className="my-3 font-extrabold" aria-live="polite">
        {lista.length} {lista.length === 1 ? 'pendiente' : 'pendientes'}{vencidos > 0 && <span className="text-fdn-error"> · {vencidos} {vencidos === 1 ? 'vencido' : 'vencidos'}</span>}
        {cargando && <span className="ml-2 text-xs font-normal text-fdn-muted animate-pulse">Actualizando…</span>}
      </p>
      {listo && <p className="mb-3 p-3 rounded-xl bg-fdn-ok-bg text-fdn-ok text-sm font-bold" role="status">{listo}</p>}
      {!lista.length && <p className="py-8 text-center text-fdn-muted">{todos.length ? 'Nada pendiente con esos filtros.' : 'No hay hallazgos pendientes.'}</p>}

      <div className="space-y-3">
        {lista.map(h => (
          <article key={h.id} className={`bg-white rounded-2xl border shadow-fdn p-3.5 ${h.estatus === 'Vencido' ? 'border-red-300' : 'border-fdn-line'}`}>
            <div className="flex flex-wrap gap-1.5 mb-2 text-[11.8px] font-bold">
              <span className={`px-2 py-0.5 rounded-md ${h.estatus === 'Vencido' ? 'bg-red-700 text-white' : 'bg-fdn-blue-bg text-fdn-blue-ink'}`}>{h.estatus}</span>
              {h.critico && <span className="px-2 py-0.5 rounded-md bg-red-50 border border-red-200 text-red-700">Crítico</span>}
              {h.repetido && <span className="px-2 py-0.5 rounded-md bg-fdn-warn-bg text-fdn-warn">Repetido</span>}
            </div>
            <div className="flex flex-wrap gap-3">
              {h.foto && <FotoHallazgo src={h.foto} alt={`Foto de ${nombrePunto(h.punto)}`} />}
              <div className="flex-1 min-w-[180px]">
                <h3 className="font-extrabold leading-tight">{nombrePunto(h.punto)}</h3>
                <p className="text-sm text-fdn-muted">{h.tienda} · {etiquetaArea(h.area, familia(h))}</p>
                <p className="mt-1 break-words">{h.comentario}</p>
              </div>
            </div>
            <p className="mt-2 text-sm">Responsable: <b>{h.responsable}</b></p>
            <p className={`text-sm ${h.estatus === 'Vencido' ? 'text-fdn-error font-bold' : ''}`}>Fecha compromiso: {fechaCorta(h.fechaCompromiso)}</p>
            {cerrando === h.id ? (
              <FormaCierre hallazgo={h} personas={personas} onCancelar={() => setCerrando('')} onCerrado={nuevo => {
                const d = { ...datos, hallazgos: datos.hallazgos.map(x => (x.id === nuevo.id ? nuevo : x)) };
                setDatos(d);
                Borradores5S.guardarDatos(d).catch(console.error);
                setCerrando('');
                setListo(`Corregido: ${nombrePunto(h.punto)} · ${h.area}.`);
              }} />
            ) : (
              <button type="button" onClick={() => { setCerrando(h.id); setListo(''); }} className="mt-3 w-full min-h-[48px] rounded-xl border-2 border-fdn-ok text-fdn-ok font-bold">Marcar corregido</button>
            )}
          </article>
        ))}
      </div>
    </div>
  );
};

export default Pendientes5S;
