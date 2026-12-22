import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Area5S, Datos5S, Recorrido5S } from '../../types';
import { SheetsService } from '../../services/sheetsService';
import { calificacionArea, estadoSemana, etiquetaArea, mensajeSemaforo } from '../../services/calificacion5S';
import { lunesDeSemana, mismoNombre } from '../../services/calificacionMueble';
import {
  armarEnvio, Borrador5S, borradorDeEnviada, borradorNuevo, Borradores5S, claveBorrador, DIAS_CELULAR, hoyMexico,
} from '../../services/borradores5S';
import AreaCaptura5S from './AreaCaptura5S';
import { Semaforo5SChip } from './Semaforo5S';
import { Icono, Seccion } from '../marca';

const unicos = (l: string[]) => Array.from(new Set(l.filter(Boolean)));
const fechaCorta = (f: string) => f.split('-').reverse().join('/');
const recordar = (k: string, v: string) => { try { localStorage.setItem(`5s-${k}`, v); } catch { /* sin espacio: no pasa nada */ } };
const recordado = (k: string) => { try { return localStorage.getItem(`5s-${k}`) || ''; } catch { return ''; } };
const sinConexion = (e: unknown) => !!(e as { sinConexion?: boolean }).sinConexion;

const Captura5S: React.FC<{ onSalir: () => void; onPendientes: () => void }> = ({ onSalir, onPendientes }) => {
  const [datos, setDatos] = useState<Datos5S | null>(null);
  const [aviso, setAviso] = useState(''); // no se pudo actualizar, pero hay copia en el celular
  const [cargando, setCargando] = useState(true);
  const [borradores, setBorradores] = useState<Record<string, Borrador5S>>({});
  const [errorCelular, setErrorCelular] = useState(false);
  const [enviando, setEnviando] = useState('');
  const [capturo, setCapturo] = useState(() => recordado('capturo'));
  const [tienda, setTienda] = useState(() => recordado('tienda'));
  const [abierto, setAbierto] = useState<Borrador5S | null>(null); // punto de partida del área abierta
  const [cerrando, setCerrando] = useState(false);
  const [errorCerrar, setErrorCerrar] = useState('');

  // La versión de "ref" es la buena: los envíos siguen en segundo plano mientras se captura otra área.
  const refBor = useRef<Record<string, Borrador5S>>({});
  const refDatos = useRef<Datos5S | null>(null);
  const sucios = useRef(new Set<string>());
  const reloj = useRef<ReturnType<typeof setTimeout>>();
  const ocupado = useRef(false);
  const recibidos = useRef<{ rec: Recorrido5S; t: number }[]>([]);

  const hoy = hoyMexico();
  const semana = lunesDeSemana(hoy);

  // ---------------------------------------------------------------- guardar en el celular

  const bajar = async () => {
    clearTimeout(reloj.current);
    const claves = Array.from(sucios.current);
    sucios.current.clear();
    try {
      await Promise.all(claves.map(c => (refBor.current[c] ? Borradores5S.guardar(refBor.current[c]) : Borradores5S.borrar(c))));
      if (claves.length) setErrorCelular(false);
    } catch (e) {
      console.error(e);
      claves.forEach(c => sucios.current.add(c));
      setErrorCelular(true);
    }
  };

  const poner = (clave: string, b: Borrador5S | null) => {
    const sig = { ...refBor.current };
    if (b) sig[clave] = b; else delete sig[clave];
    refBor.current = sig;
    setBorradores(sig);
    sucios.current.add(clave);
    clearTimeout(reloj.current);
    reloj.current = setTimeout(bajar, 250);
  };

  const ponerDatos = (d: Datos5S) => {
    refDatos.current = d;
    setDatos(d);
    Borradores5S.guardarDatos(d).catch(console.error);
  };
  const integrar = (d: Datos5S, rec: Recorrido5S): Datos5S => ({ ...d, recorridos: [...d.recorridos.filter(r => r.folio !== rec.folio), rec] });
  const recibir = (rec: Recorrido5S) => {
    recibidos.current.push({ rec, t: Date.now() });
    if (refDatos.current) ponerDatos(integrar(refDatos.current, rec));
  };

  // ---------------------------------------------------------------- hoja

  const actualizar = async () => {
    const inicio = Date.now();
    setCargando(true);
    try {
      const d = await SheetsService.getDatos5S(DIAS_CELULAR);
      // Lo que se envió mientras llegaba esta respuesta es más nuevo que ella.
      ponerDatos(recibidos.current.filter(x => x.t >= inicio).reduce((x, y) => integrar(x, y.rec), d));
      setAviso('');
    } catch (e) {
      const m = (e as Error).message;
      setAviso(/Acción desconocida/.test(m) ? 'Esta hoja todavía no tiene el módulo 5S: falta actualizar su script y publicarlo.' : m);
    } finally {
      setCargando(false);
    }
  };

  /** Manda lo pendiente de uno en uno. Reintentar no duplica: cada borrador conserva su número de envío. */
  const enviarPendientes = async () => {
    if (ocupado.current) return;
    ocupado.current = true;
    const intentados = new Set<string>();
    let huboEnvio = false;
    try {
      for (;;) {
        const b = Object.values(refBor.current).find(x => x.estado === 'PENDIENTE' && !intentados.has(x.envio));
        if (!b) break;
        intentados.add(b.envio);
        setEnviando(b.clave);
        try {
          recibir(await SheetsService.guardarArea5S(armarEnvio(b)));
          huboEnvio = true;
          // Si mientras tanto se corrigió, el borrador nuevo se queda.
          if (refBor.current[b.clave]?.envio === b.envio) poner(b.clave, null);
        } catch (e) {
          if (refBor.current[b.clave]?.envio === b.envio) poner(b.clave, { ...b, error: sinConexion(e) ? '' : (e as Error).message });
          if (sinConexion(e)) break;
        }
      }
    } finally {
      ocupado.current = false;
      setEnviando('');
    }
    if (huboEnvio) actualizar(); // trae los hallazgos nuevos
  };

  useEffect(() => {
    let vivo = true;
    (async () => {
      try {
        const [lista, copia] = await Promise.all([Borradores5S.todos(), Borradores5S.leerDatos()]);
        if (!vivo) return;
        refBor.current = { ...Object.fromEntries(lista.map(b => [b.clave, b])), ...refBor.current };
        setBorradores(refBor.current);
        if (copia && !refDatos.current) { refDatos.current = copia; setDatos(copia); }
        navigator.storage?.persist?.().catch(() => {}); // pide que el celular no borre los borradores
      } catch (e) {
        console.error(e);
        setErrorCelular(true);
      }
      if (!vivo) return;
      await actualizar();
      if (vivo) enviarPendientes();
    })();
    const ocultar = () => { if (document.visibilityState === 'hidden') bajar(); };
    const reintento = setInterval(() => { if (navigator.onLine) enviarPendientesSinRechazo(); }, 30000);
    window.addEventListener('online', enviarPendientes);
    window.addEventListener('pagehide', bajar);
    document.addEventListener('visibilitychange', ocultar);
    return () => {
      vivo = false;
      clearInterval(reintento);
      window.removeEventListener('online', enviarPendientes);
      window.removeEventListener('pagehide', bajar);
      document.removeEventListener('visibilitychange', ocultar);
      bajar();
    };
  }, []);
  // El reintento automático no insiste con lo que la hoja ya rechazó.
  const enviarPendientesSinRechazo = () => {
    if (Object.values(refBor.current).some(b => b.estado === 'PENDIENTE' && !b.error)) enviarPendientes();
  };

  // ---------------------------------------------------------------- área abierta

  const areaDe = (t: string, a: string) => datos?.areas.find(x => x.tienda === t && x.area === a);
  const recorridoDe = (t: string) => datos?.recorridos.find(r => r.tienda === t && r.semana === semana);

  const abrirArea = (area: Area5S) => {
    const rec = recorridoDe(area.tienda);
    const enviada = rec?.resultados.some(r => r.area === area.area);
    setAbierto(borradores[claveBorrador(area.tienda, area.area, hoy)] ||
      (rec && enviada ? borradorDeEnviada(area, rec, datos!.hallazgos, capturo, hoy) : borradorNuevo(area, capturo, hoy)));
    window.scrollTo(0, 0);
  };
  const volver = () => { bajar(); setAbierto(null); window.scrollTo(0, 0); };

  if (abierto && datos) {
    const actual = borradores[abierto.clave] || abierto;
    const area = areaDe(actual.tienda, actual.area);
    const folio = datos.recorridos.find(r => r.tienda === actual.tienda && r.semana === lunesDeSemana(actual.fecha))?.folio;
    return (
      <AreaCaptura5S
        borrador={actual}
        familia={area?.familia || ''}
        responsableCatalogo={area?.responsable || ''}
        personas={unicos(datos.areas.flatMap(a => [a.responsable, a.captura]))}
        anteriores={datos.hallazgos.filter(h => h.tienda === actual.tienda && h.area === actual.area && h.folio !== folio && (h.estatus === 'Abierto' || h.estatus === 'Vencido'))}
        onCambio={fn => {
          const antes = refBor.current[abierto.clave] || abierto;
          // Si ya se había mandado, el cambio es un envío distinto.
          poner(abierto.clave, { ...fn(antes), estado: 'BORRADOR', error: '', envio: antes.estado === 'PENDIENTE' ? crypto.randomUUID() : antes.envio });
        }}
        onGuardar={async () => {
          // Sin cambios sobre lo que ya está en la hoja: no hay nada que mandar.
          if (refBor.current[abierto.clave]) {
            poner(abierto.clave, { ...refBor.current[abierto.clave], estado: 'PENDIENTE', error: '' });
            await bajar();
            enviarPendientes();
          }
          volver();
        }}
        onVolver={volver}
      />
    );
  }

  // ---------------------------------------------------------------- lista

  if (!datos) {
    return cargando ? <p className="text-center text-fdn-muted py-16 animate-pulse">Cargando áreas…</p> : (
      <div className="max-w-md mx-auto p-6 text-center">
        <p className="text-red-700 font-semibold mb-4">{aviso}</p>
        <button onClick={actualizar} className="bg-fdn-blue text-white font-bold py-3 px-6 rounded-xl">Reintentar</button>
      </div>
    );
  }

  const personas = unicos(datos.areas.map(a => a.captura));
  const suyas = datos.areas.filter(a => mismoNombre(a.captura, capturo));
  const tiendas = unicos(suyas.map(a => a.tienda));
  const areas = suyas.filter(a => a.tienda === tienda);
  const rec = recorridoDe(tienda);
  const lista = Object.values(borradores);
  const porEnviar = lista.filter(b => b.estado === 'PENDIENTE');
  const atorados = lista.filter(b => b.error || (b.estado === 'BORRADOR' && lunesDeSemana(b.fecha) !== semana));

  const estadoArea = (a: Area5S): { tipo: 'HECHA' | 'POR_ENVIAR' | 'BORRADOR' | 'PENDIENTE'; calificacion?: number | null } => {
    const b = borradores[claveBorrador(a.tienda, a.area, hoy)];
    if (b) return { tipo: b.estado === 'PENDIENTE' ? 'POR_ENVIAR' : 'BORRADOR' };
    const filas = recorridoDe(a.tienda)?.resultados.filter(r => r.area === a.area) || [];
    if (!filas.length) return { tipo: 'PENDIENTE' };
    return { tipo: 'HECHA', calificacion: calificacionArea({ posibles: filas.reduce((s, r) => s + r.posibles, 0), obtenidos: filas.reduce((s, r) => s + r.obtenidos, 0) }) };
  };
  const avance = (t: string) => {
    const l = suyas.filter(a => a.tienda === t).map(estadoArea);
    return { hechas: l.filter(e => e.tipo === 'HECHA' || e.tipo === 'POR_ENVIAR').length, enviadas: l.filter(e => e.tipo === 'HECHA').length, total: l.length };
  };

  const cerrar = async () => {
    if (!rec || !confirm(`¿Cerrar el recorrido de ${tienda}? Después ya no se puede cambiar.`)) return;
    setCerrando(true);
    setErrorCerrar('');
    try {
      recibir(await SheetsService.cerrarRecorrido5S(rec.folio));
      window.scrollTo(0, 0);
    } catch (e) {
      setErrorCerrar((e as Error).message);
    } finally {
      setCerrando(false);
    }
  };

  const boton = (a: Area5S, texto: string) => {
    const e = estadoArea(a);
    const s = {
      HECHA: { c: 'bg-fdn-ok-bg border-fdn-ok', t: 'text-fdn-ok', x: `✓ ${e.calificacion ?? 'No aplica'}` },
      POR_ENVIAR: { c: 'bg-fdn-warn-bg border-fdn-warn', t: 'text-fdn-warn', x: enviando === claveBorrador(a.tienda, a.area, hoy) ? 'Enviando…' : 'Pendiente de enviar' },
      BORRADOR: { c: 'bg-fdn-blue-bg border-fdn-blue-2', t: 'text-fdn-blue-ink', x: 'A medias' },
      PENDIENTE: { c: 'bg-white border-fdn-line', t: 'text-fdn-muted', x: 'Pendiente' },
    }[e.tipo];
    return (
      <button key={a.id} type="button" onClick={() => abrirArea(a)} className={`text-left rounded-xl border-[1.5px] p-3 min-h-[72px] min-w-0 ${s.c}`}>
        <span className="block font-extrabold text-[15px] leading-tight">{texto}</span>
        {a.familia && <span className="block text-xs text-fdn-muted truncate font-sans">{etiquetaArea(a.area, a.familia).split(' · ')[2]}</span>}
        <span className={`block text-sm font-bold ${s.t}`}>{s.x}</span>
      </button>
    );
  };

  const a = avance(tienda);
  const cerrado = rec?.estatus === 'Cerrado';
  const estado = cerrado ? estadoSemana(datos.recorridos.filter(r => r.tienda === tienda), areas[0]?.frecuenciaDias || 7, semana, hoy) : null;
  const prebodegas = areas.filter(x => x.tipo === 'P');

  return (
    <div className="max-w-2xl mx-auto px-4 pb-16">
      {/* Avisos */}
      <div className="space-y-2 mt-4" aria-live="polite">
        {errorCelular && <p className="p-3 rounded-xl bg-fdn-error-bg text-fdn-error text-sm font-bold">Este celular no está guardando el borrador. No cierres la app hasta que se envíe todo.</p>}
        {porEnviar.length > 0 && (
          <div className="p-3 rounded-xl bg-fdn-warn-bg text-fdn-warn text-sm font-bold flex items-center justify-between gap-3">
            <span>Pendiente de enviar: {porEnviar.length} {porEnviar.length === 1 ? 'área' : 'áreas'}. Está guardado en este celular.</span>
            <button type="button" onClick={enviarPendientes} disabled={!!enviando} className="min-h-[44px] px-4 rounded-xl bg-white border border-fdn-warn whitespace-nowrap disabled:opacity-60">
              {enviando ? 'Enviando…' : 'Reintentar'}
            </button>
          </div>
        )}
        {aviso && <p className="p-3 rounded-xl bg-fdn-surface-2 text-fdn-fg text-sm">{aviso} Puedes seguir capturando con los datos guardados en el celular.</p>}
        {atorados.map(b => (
          <div key={b.clave} className="p-3 rounded-xl bg-white border border-fdn-line text-sm">
            <p className="font-bold">{b.tienda} · {b.area} · {fechaCorta(b.fecha)}</p>
            <p className="text-fdn-error">{b.error || 'Se quedó a medias en otra semana.'}</p>
            <div className="flex gap-4 mt-1">
              <button type="button" className="min-h-[44px] font-bold text-fdn-blue" onClick={() => { setAbierto(b); window.scrollTo(0, 0); }}>Abrir</button>
              <button type="button" className="min-h-[44px] font-bold text-fdn-error" onClick={() => { if (confirm(`¿Descartar la captura de ${b.area}? Se borra de este celular.`)) poner(b.clave, null); }}>Descartar</button>
            </div>
          </div>
        ))}
      </div>

      <Seccion titulo="¿Quién captura?" />
      <div className="flex flex-wrap gap-2">
        {personas.map(p => (
          <button key={p} type="button" aria-pressed={mismoNombre(p, capturo)}
            onClick={() => { setCapturo(p); recordar('capturo', p); setTienda(''); recordar('tienda', ''); }}
            className={`min-h-[48px] px-5 rounded-xl border-2 font-bold ${mismoNombre(p, capturo) ? 'bg-fdn-blue border-fdn-blue text-white' : 'bg-white border-fdn-line'}`}>
            {p}
          </button>
        ))}
      </div>

      {tiendas.length > 0 && <Seccion titulo="Tienda" />}
      <div className="grid gap-2 grid-cols-1 min-[480px]:grid-cols-2">
        {tiendas.map(t => {
          const av = avance(t);
          const r = recorridoDe(t);
          return (
            <button key={t} type="button" aria-pressed={t === tienda} onClick={() => { setTienda(t); recordar('tienda', t); setErrorCerrar(''); }}
              className={`min-h-[52px] px-4 py-2 rounded-xl border-2 text-left flex justify-between items-center gap-2 bg-white ${t === tienda ? 'border-fdn-blue' : 'border-fdn-line'}`}>
              <span className="font-bold">{t}</span>
              <span className={`text-sm font-bold whitespace-nowrap ${r?.estatus === 'Cerrado' ? 'text-fdn-ok' : 'text-fdn-muted'}`}>{r?.estatus === 'Cerrado' ? 'Cerrado' : `${av.hechas} de ${av.total}`}</span>
            </button>
          );
        })}
      </div>

      {areas.length > 0 && cerrado && rec && estado && (
        <>
          <Seccion titulo="Recorrido cerrado" />
          <section className="bg-white rounded-2xl border border-fdn-line shadow-fdn p-4">
            <div className="flex justify-between items-start gap-3">
              <div>
                <p className="text-sm text-fdn-muted">{tienda} · {fechaCorta(rec.fecha)}</p>
                <p className="text-4xl font-black">{rec.calificacion ?? '—'}<span className="text-base font-semibold text-fdn-muted"> / 100</span></p>
              </div>
              <Semaforo5SChip semaforo={estado.semaforo} grande />
            </div>
            {mensajeSemaforo(estado.semaforo) && <p className="mt-3 p-3 rounded-xl bg-fdn-warn-bg text-fdn-warn font-bold">{mensajeSemaforo(estado.semaforo)}</p>}
            <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
              {[['Críticos fallados', rec.criticosFallados], ['Críticos repetidos', rec.criticosRepetidos],
                ['Menores repetidos', rec.resultados.filter(r => r.repetido && !r.critico).length]].map(([n, v]) => (
                <div key={n} className="rounded-xl bg-fdn-surface-2 p-2 flex flex-col-reverse"><dt className="text-xs text-fdn-muted">{n}</dt><dd className="text-xl font-black">{v}</dd></div>
              ))}
            </dl>
            <p className="mt-3 text-sm text-fdn-muted">Folio {rec.folio} · Capturó {rec.capturo}</p>
          </section>
          <button type="button" onClick={onPendientes} className="mt-4 w-full min-h-[52px] rounded-xl bg-fdn-blue text-white font-bold">Ver pendientes 5S</button>
          <button type="button" onClick={onSalir} className="mt-2 w-full min-h-[52px] rounded-xl bg-fdn-surface-2 font-bold">Volver al inicio</button>
        </>
      )}

      {areas.length > 0 && !cerrado && (
        <>
          <Seccion titulo="Áreas" />
          <div className="flex justify-between items-baseline mb-2">
            <p className="font-extrabold text-lg">{a.hechas} de {a.total}</p>
            {cargando && <span className="text-xs text-fdn-muted animate-pulse">Actualizando…</span>}
          </div>
          <div className="h-2 bg-fdn-line rounded-full overflow-hidden mb-3">
            <div className="h-2 bg-fdn-ok" style={{ width: `${(a.hechas / a.total) * 100}%` }} />
          </div>
          <div className="grid gap-2 mb-2">{areas.filter(x => x.tipo !== 'P').map(x => boton(x, x.area))}</div>
          {prebodegas.length > 0 && (
            <>
              <h3 className="mt-4 mb-2 font-extrabold">Prebodegas</h3>
              <div className="grid grid-cols-2 gap-2">{prebodegas.map(x => boton(x, etiquetaArea(x.area).replace('Prebodega ', '')))}</div>
            </>
          )}
          {errorCerrar && <p className="mt-4 p-3 rounded-xl bg-fdn-error-bg text-fdn-error text-sm font-bold">No se cerró: {errorCerrar}</p>}
          <button type="button" onClick={cerrar} disabled={cerrando || a.enviadas < a.total}
            className="mt-5 w-full min-h-[56px] rounded-xl bg-fdn-red text-white text-lg font-bold shadow disabled:bg-fdn-surface-2 disabled:text-fdn-muted disabled:shadow-none">
            {cerrando ? 'Cerrando…' : a.enviadas < a.total ? `Cerrar recorrido (faltan ${a.total - a.enviadas})` : 'Cerrar recorrido'}
          </button>
        </>
      )}
      {!capturo && <p className="mt-6 text-center text-fdn-muted"><Icono nombre="bodega" className="mx-auto mb-1" />Elige quién captura para ver sus tiendas.</p>}
    </div>
  );
};

export default Captura5S;
