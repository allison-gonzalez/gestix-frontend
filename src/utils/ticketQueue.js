// Cola de tickets creados sin conexión. Los datos se guardan en localStorage y el archivo
// adjunto (si hay) en IndexedDB, porque localStorage no sirve para archivos. Se envía al volver internet.
import { ticketService } from '../services';

const KEY = 'gestix_tickets_pendientes';
const EVENT = 'gestix:pendientes';
let enviando = false;

// ── Adjuntos en IndexedDB ─────────────────────────────────────────────
const DB_ADJUNTOS = 'gestix-adjuntos';
const STORE_ADJUNTOS = 'archivos';

function abrirAdjuntos() {
  return new Promise((resolve, reject) => {
    if (!('indexedDB' in window)) { reject(new Error('Sin IndexedDB')); return; }
    const req = indexedDB.open(DB_ADJUNTOS, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE_ADJUNTOS);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function operarAdjunto(modo, hacer) {
  const db = await abrirAdjuntos();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_ADJUNTOS, modo);
    const req = hacer(tx.objectStore(STORE_ADJUNTOS));
    tx.oncomplete = () => { db.close(); resolve(req?.result); };
    tx.onerror = () => { db.close(); reject(tx.error); };
    tx.onabort = () => { db.close(); reject(tx.error); };
  });
}

const guardarAdjunto = (localId, archivo) => operarAdjunto('readwrite', (st) => st.put(archivo, localId));
const leerAdjunto = (localId) => operarAdjunto('readonly', (st) => st.get(localId));
const borrarAdjunto = (localId) => operarAdjunto('readwrite', (st) => st.delete(localId)).catch(() => {});

export function getPendientes() {
  try {
    return JSON.parse(localStorage.getItem(KEY)) || [];
  } catch (err) {
    return [];
  }
}

function guardar(lista) {
  localStorage.setItem(KEY, JSON.stringify(lista));
  window.dispatchEvent(new Event(EVENT));
}

export function onPendientesChange(callback) {
  window.addEventListener(EVENT, callback);
  return () => window.removeEventListener(EVENT, callback);
}

// Background Sync: le pide al navegador que avise al service worker cuando haya conexión.
// Si el navegador no lo soporta, el envío se hace con el evento "online" de la página.
export async function registrarSync() {
  try {
    const registro = await navigator.serviceWorker?.ready;
    if (registro && 'sync' in registro) {
      await registro.sync.register('sync-tickets');
    }
  } catch (err) {
    // sin soporte o sin permiso: se usa el evento "online"
  }
}

export async function agregarPendiente(ticket, archivo = null) {
  const localId = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  let adjuntoGuardado = false;
  if (archivo) {
    try {
      await guardarAdjunto(localId, archivo); // primero el archivo, para que nunca falte al enviar
      adjuntoGuardado = true;
    } catch (err) {
      adjuntoGuardado = false; // sin IndexedDB: el ticket se guarda igual, sin el adjunto
    }
  }
  const item = {
    ...ticket,
    localId,
    creadoEn: new Date().toISOString(),
    adjunto: adjuntoGuardado ? { nombre: archivo.name, tamano: archivo.size } : null,
    adjuntoPerdido: !!archivo && !adjuntoGuardado,
  };
  guardar([...getPendientes(), item]);
  registrarSync();
  return item;
}

export function quitarPendiente(localId) {
  guardar(getPendientes().filter((p) => p.localId !== localId));
  borrarAdjunto(localId);
}

async function aFormData(p) {
  const data = new FormData();
  data.append('titulo', p.titulo);
  data.append('descripcion', p.descripcion);
  data.append('prioridad', p.prioridad);
  data.append('categoria_id', p.categoria_id);
  if (p.usuario_autor_id) data.append('usuario_autor_id', p.usuario_autor_id);
  if (p.departamento_id) data.append('departamento_id', p.departamento_id);
  if (p.etiquetas && String(p.etiquetas).trim()) data.append('etiquetas', p.etiquetas);
  if (p.adjunto) {
    try {
      const archivo = await leerAdjunto(p.localId);
      if (archivo) data.append('archivo', archivo, p.adjunto.nombre);
    } catch (err) {
      // si no se puede leer el archivo, el ticket se envía sin él
    }
  }
  return data;
}

// Envía los pendientes uno por uno. Se detiene si vuelve a fallar la conexión.
export async function enviarPendientes(autorId) {
  if (enviando) return { enviados: 0, restantes: getPendientes().length };
  enviando = true;
  let enviados = 0;
  try {
    const propios = getPendientes().filter((p) => String(p.usuario_autor_id) === String(autorId));
    for (const p of propios) {
      try {
        await ticketService.create(await aFormData(p));
        quitarPendiente(p.localId);
        enviados += 1;
      } catch (err) {
        if (!err.response) break; // sigue sin internet
        // el servidor lo rechazó: se deja en la lista con su mensaje para que el usuario lo revise
        guardar(getPendientes().map((x) => (
          x.localId === p.localId ? { ...x, error: err.response?.data?.error || 'El servidor rechazó el ticket' } : x
        )));
      }
    }
  } finally {
    enviando = false;
  }
  return { enviados, restantes: getPendientes().length };
}
