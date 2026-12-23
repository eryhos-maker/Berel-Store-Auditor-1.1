// Borradores del Recorrido 5S en el celular (IndexedDB, porque llevan fotos y no caben en localStorage).
import type { Area5S, Datos5S, EnvioArea5S, Hallazgo5S, Recorrido5S } from '../types.ts';
import { fechaCompromisoMax, puntosDe, PUNTO_AUTOMATICO, type Resultado5S, type TipoArea } from './calificacion5S.ts';
import { lunesDeSemana } from './calificacionMueble.ts';

export interface Respuesta5S {
  resultado?: Resultado5S;
  comentario?: string;
  foto?: string; // data:image al capturar; link de Drive si se está corrigiendo un área ya enviada
  responsable?: string; // vacío = el del área
  fechaCompromiso?: string; // vacío = la máxima
}

export interface Borrador5S {
  clave: string;
  envio: string; // identifica el envío: reintentar con el mismo no duplica
  estado: 'BORRADOR' | 'PENDIENTE'; // PENDIENTE = terminado, falta que llegue a la hoja
  error: string;
  tienda: string;
  area: string;
  tipo: TipoArea;
  fecha: string;
  capturo: string;
  responsable: string; // el del área
  respuestas: Record<string, Respuesta5S>;
}

/** El celular solo baja el detalle reciente; lo abierto siempre llega. */
export const DIAS_CELULAR = 60;

/** Hoy en México (AAAA-MM-DD), igual que el script de la hoja. */
export const hoyMexico = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Mexico_City', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());

export const claveBorrador = (tienda: string, area: string, fecha: string) => `${lunesDeSemana(fecha)}|${tienda}|${area}`;

/** Puntos que contesta la persona, críticos primero. */
export const puntosCaptura = (tipo: TipoArea) => {
  const lista = puntosDe(tipo).filter(p => p.id !== PUNTO_AUTOMATICO);
  return [...lista.filter(p => p.critico), ...lista.filter(p => !p.critico)];
};

export function borradorNuevo(area: Area5S, capturo: string, fecha: string): Borrador5S {
  return {
    clave: claveBorrador(area.tienda, area.area, fecha), envio: crypto.randomUUID(), estado: 'BORRADOR', error: '',
    tienda: area.tienda, area: area.area, tipo: area.tipo, fecha, capturo, responsable: area.responsable, respuestas: {},
  };
}

/** Para corregir un área ya enviada: parte de lo que está en la hoja. */
export function borradorDeEnviada(area: Area5S, rec: Recorrido5S, hallazgos: Hallazgo5S[], capturo: string, hoy: string): Borrador5S {
  const suyos = hallazgos.filter(h => h.folio === rec.folio && h.area === area.area);
  // Las fechas compromiso se midieron desde el día en que se capturó el área.
  const b = borradorNuevo(area, capturo, suyos[0]?.fecha || hoy);
  rec.resultados.filter(r => r.area === area.area && r.punto !== PUNTO_AUTOMATICO).forEach(r => {
    const h = suyos.find(x => x.punto === r.punto);
    b.respuestas[r.punto] = {
      resultado: r.resultado, comentario: r.comentario,
      ...(h && { foto: h.foto, responsable: h.responsable, fechaCompromiso: h.fechaCompromiso }),
    };
    b.responsable = area.responsable || r.responsable;
  });
  return b;
}

/** Lo que se manda a la hoja, con responsable y fecha ya resueltos. */
export function armarEnvio(b: Borrador5S): EnvioArea5S {
  const respuestas: EnvioArea5S['respuestas'] = {};
  puntosCaptura(b.tipo).forEach(p => {
    const r = b.respuestas[p.id];
    if (!r?.resultado) return;
    respuestas[p.id] = { resultado: r.resultado };
    if (r.resultado !== 'Sí') respuestas[p.id].comentario = (r.comentario || '').trim();
    if (r.resultado === 'No') {
      Object.assign(respuestas[p.id], {
        foto: r.foto || '', responsable: (r.responsable ?? b.responsable).trim(),
        fechaCompromiso: r.fechaCompromiso || fechaCompromisoMax(b.fecha, p.critico),
      });
    }
  });
  return { envio: b.envio, tienda: b.tienda, area: b.area, fecha: b.fecha, capturo: b.capturo, responsable: b.responsable, respuestas };
}

// ---------------------------------------------------------------- IndexedDB

let base: Promise<IDBDatabase> | null = null;
const abrir = () => {
  base ??= new Promise<IDBDatabase>((ok, falla) => {
    const s = indexedDB.open('recorrido-5s', 1);
    s.onupgradeneeded = () => {
      s.result.createObjectStore('borradores', { keyPath: 'clave' });
      s.result.createObjectStore('datos');
    };
    s.onsuccess = () => ok(s.result);
    s.onerror = () => falla(s.error);
  }).catch(e => { base = null; throw e; });
  return base;
};

async function operar<T>(almacen: string, modo: IDBTransactionMode, fn: (o: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await abrir();
  return new Promise<T>((ok, falla) => {
    const t = db.transaction(almacen, modo);
    const s = fn(t.objectStore(almacen));
    // Se espera a que la transacción termine: hasta entonces no está realmente guardado.
    t.oncomplete = () => ok(s.result);
    t.onabort = t.onerror = () => falla(t.error || s.error);
  });
}

export const Borradores5S = {
  todos: () => operar<Borrador5S[]>('borradores', 'readonly', o => o.getAll()),
  guardar: (b: Borrador5S) => operar('borradores', 'readwrite', o => o.put(b)),
  borrar: (clave: string) => operar('borradores', 'readwrite', o => o.delete(clave)),
  // Última copia de áreas y recorridos, para poder capturar aunque no haya señal.
  leerDatos: () => operar<Datos5S | undefined>('datos', 'readonly', o => o.get('ultimos')),
  guardarDatos: (d: Datos5S) => operar('datos', 'readwrite', o => o.put(d, 'ultimos')),
};
