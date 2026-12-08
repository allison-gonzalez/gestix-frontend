import { useState } from 'react';
import { FaStar } from 'react-icons/fa';
import { ticketService } from '../services';

// Calificación del servicio (1 a 5 estrellas) para un ticket resuelto.
// Solo quien creó el ticket puede calificar, y una sola vez.
export default function Satisfaccion({ ticket, esAutor, onRated }) {
  const [valor, setValor] = useState(0);
  const [hover, setHover] = useState(0);
  const [comentario, setComentario] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState('');

  const estrellas = (n, activa) => (
    <span className="csat-stars" aria-hidden="true">
      {[1, 2, 3, 4, 5].map((i) => <FaStar key={i} className={i <= n ? 'on' : ''} data-activa={activa} />)}
    </span>
  );

  if (ticket.satisfaccion) {
    return (
      <div className="csat">
        <span aria-label={`Calificación ${ticket.satisfaccion.calificacion} de 5`}>
          {estrellas(ticket.satisfaccion.calificacion)}
        </span>
        <small>{ticket.satisfaccion.calificacion} de 5{ticket.satisfaccion.comentario ? ` · "${ticket.satisfaccion.comentario}"` : ''}</small>
      </div>
    );
  }

  if (!esAutor) return <small className="csat-note">Aún sin calificar por quien creó el ticket.</small>;

  const enviar = async (e) => {
    e.preventDefault();
    if (!valor) { setError('Elige de 1 a 5 estrellas.'); return; }
    setEnviando(true); setError('');
    try {
      const res = await ticketService.rate(ticket.id, valor, comentario.trim());
      onRated(res.data?.data || { satisfaccion: { calificacion: valor, comentario: comentario.trim() } });
    } catch (err) {
      setError(err.response?.data?.error || 'No se pudo guardar la calificación. Intenta de nuevo.');
    } finally {
      setEnviando(false);
    }
  };

  return (
    <form className="csat" onSubmit={enviar}>
      <small>¿Cómo fue la atención de este ticket?</small>
      <div className="csat-pick" role="radiogroup" aria-label="Calificación">
        {[1, 2, 3, 4, 5].map((i) => (
          <button
            key={i}
            type="button"
            role="radio"
            aria-checked={valor === i}
            aria-label={`${i} de 5`}
            className={`csat-star ${i <= (hover || valor) ? 'on' : ''}`}
            onMouseEnter={() => setHover(i)}
            onMouseLeave={() => setHover(0)}
            onClick={() => setValor(i)}
          >
            <FaStar />
          </button>
        ))}
      </div>
      <textarea rows="2" maxLength={500} placeholder="Comentario (opcional)" value={comentario} onChange={(e) => setComentario(e.target.value)} />
      {error && <div className="comment-error">{error}</div>}
      <button type="submit" className="btn-primary" disabled={enviando}>{enviando ? 'Enviando...' : 'Enviar calificación'}</button>
    </form>
  );
}
