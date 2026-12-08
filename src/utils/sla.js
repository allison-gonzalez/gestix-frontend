// SLA: tiempo máximo para resolver un ticket según su prioridad.
// Los valores son una propuesta; cámbialos aquí para ajustarlos a la política de la empresa.
export const SLA_HORAS = { critica: 4, alta: 8, media: 24, baja: 72 };

// Cuando falta menos de este porcentaje del tiempo, el ticket se marca "por vencer"
const UMBRAL_POR_VENCER = 0.25;

const HORA = 3600 * 1000;

export function formatearDuracion(ms) {
  const abs = Math.abs(ms);
  const horas = Math.floor(abs / HORA);
  const minutos = Math.floor((abs % HORA) / 60000);
  if (horas >= 48) return `${Math.floor(horas / 24)} d`;
  if (horas >= 1) return `${horas} h ${minutos} min`;
  return `${Math.max(minutos, 1)} min`;
}

/**
 * Calcula el estado del SLA de un ticket.
 * Devuelve { nivel, texto } con nivel: 'ok' | 'por-vencer' | 'vencido' | 'cumplido' | 'fuera' | 'sin-dato'.
 */
export function calcularSla(ticket, ahora = Date.now()) {
  // Hay tickets antiguos con la prioridad escrita "crítica" (con tilde)
  const prioridad = String(ticket?.prioridad || '').toLowerCase().replace('í', 'i');
  const limiteHoras = SLA_HORAS[prioridad];
  const creado = ticket?.fecha_creacion ? new Date(ticket.fecha_creacion).getTime() : NaN;
  if (!limiteHoras || Number.isNaN(creado)) return { nivel: 'sin-dato', texto: '-' };

  const limite = limiteHoras * HORA;
  const vence = creado + limite;
  const cerrado = ['resuelto', 'cerrado'].includes(ticket.estado);

  if (cerrado) {
    const fin = ticket.fecha_resolucion ? new Date(ticket.fecha_resolucion).getTime() : NaN;
    if (Number.isNaN(fin)) return { nivel: 'sin-dato', texto: 'Resuelto' };
    return fin <= vence
      ? { nivel: 'cumplido', texto: 'Cumplido' }
      : { nivel: 'fuera', texto: `Fuera de tiempo (+${formatearDuracion(fin - vence)})` };
  }

  const restante = vence - ahora;
  if (restante < 0) return { nivel: 'vencido', texto: `Vencido hace ${formatearDuracion(restante)}` };
  if (restante <= limite * UMBRAL_POR_VENCER) return { nivel: 'por-vencer', texto: `Vence en ${formatearDuracion(restante)}` };
  return { nivel: 'ok', texto: `Vence en ${formatearDuracion(restante)}` };
}
