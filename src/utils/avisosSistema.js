// Avisos del sistema (notificaciones del navegador).
// Se muestran cuando llega una notificación por Socket.IO y la pestaña no está a la vista.
// Importante: esto NO es Web Push. Solo funciona mientras Gestix está abierto (aunque sea en segundo
// plano). Para avisar con la app cerrada hace falta que el servidor envíe mensajes Push (VAPID).

const CLAVE = 'gestix_avisos_sistema';

export const avisosSoportados = () =>
  typeof window !== 'undefined' && 'Notification' in window && 'serviceWorker' in navigator;

export const permisoAvisos = () => (avisosSoportados() ? Notification.permission : 'unsupported');

// El usuario los tiene activados si dio permiso al navegador y no los apagó en Gestix
export const avisosActivados = () =>
  permisoAvisos() === 'granted' && localStorage.getItem(CLAVE) !== 'off';

export async function activarAvisos() {
  if (!avisosSoportados()) return 'unsupported';
  const permiso = Notification.permission === 'default'
    ? await Notification.requestPermission()
    : Notification.permission;
  if (permiso === 'granted') localStorage.setItem(CLAVE, 'on');
  return permiso;
}

export function desactivarAvisos() {
  localStorage.setItem(CLAVE, 'off');
}

export async function mostrarAviso({ titulo, mensaje, ticketId }) {
  if (!avisosActivados() || document.visibilityState === 'visible') return;
  try {
    const registro = await navigator.serviceWorker.ready;
    await registro.showNotification(titulo || 'Gestix', {
      body: mensaje || '',
      icon: '/icons/icon-192.png',
      badge: '/icons/icon-192.png',
      tag: ticketId ? `ticket-${ticketId}` : 'gestix',
      data: { url: ticketId ? `/tickets?ticketId=${ticketId}` : '/home' },
    });
  } catch (err) {
    // si el navegador no deja mostrarla, simplemente no se avisa
  }
}
