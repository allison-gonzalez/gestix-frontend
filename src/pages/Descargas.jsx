import React from 'react';
import { useNavigate } from 'react-router-dom';
import { FaDownload, FaGamepad, FaMobileAlt, FaTv, FaArrowLeft, FaInfoCircle } from 'react-icons/fa';
import { useAuth } from '../hooks/useAuth';
import { DESCARGAS } from '../data/descargas';
import '../styles/Descargas.css';

const ICONOS = { videojuego: FaGamepad, movil: FaMobileAlt, tv: FaTv };

export default function Descargas() {
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();
  const volver = () => navigate(isAuthenticated ? '/home' : '/login');

  return (
    <div className="dl-page">
      <header className="dl-header">
        <div className="dl-brand">
          <img src="/icons/icon-192.png" alt="" width="36" height="36" />
          <span>Gestix</span>
        </div>
        <button type="button" className="dl-back" onClick={volver}>
          <FaArrowLeft aria-hidden="true" /> {isAuthenticated ? 'Volver al Dashboard' : 'Ir a iniciar sesión'}
        </button>
      </header>

      <main className="dl-main">
        <h1>Descargas</h1>
        <p className="dl-intro">
          Lleva Gestix a todos tus dispositivos. Elige la versión que necesitas, descárgala y sigue los pasos de instalación.
        </p>

        <div className="dl-grid">
          {DESCARGAS.map((d) => {
            const Icono = ICONOS[d.id] || FaDownload;
            return (
              <article className="dl-card" key={d.id} aria-labelledby={`dl-${d.id}`}>
                <div className="dl-card-head">
                  <span className="dl-icon"><Icono aria-hidden="true" /></span>
                  <div>
                    <h2 id={`dl-${d.id}`}>{d.titulo}</h2>
                    <span className="dl-tag">{d.tipo}</span>
                  </div>
                </div>

                <p className="dl-desc">{d.descripcion}</p>

                {d.novedades && d.novedades.length > 0 && (
                  <details className="dl-details" open>
                    <summary>Novedades de esta versión</summary>
                    <ul>{d.novedades.map((n) => <li key={n}>{n}</li>)}</ul>
                  </details>
                )}

                <dl className="dl-meta">
                  <div><dt>Plataforma</dt><dd>{d.plataforma}</dd></div>
                  <div><dt>Versión</dt><dd>{d.version}</dd></div>
                  <div><dt>Fecha</dt><dd>{d.fecha}</dd></div>
                  <div><dt>Tamaño</dt><dd>{d.tamano}</dd></div>
                </dl>

                <a
                  className="dl-btn"
                  href={d.archivo}
                  download={d.nombreArchivo}
                  aria-label={`Descargar ${d.titulo}, ${d.tamano}`}
                >
                  <FaDownload aria-hidden="true" /> Descargar ({d.tamano})
                </a>

                <details className="dl-details">
                  <summary>Requisitos</summary>
                  <ul>{d.requisitos.map((r) => <li key={r}>{r}</li>)}</ul>
                </details>

                <details className="dl-details">
                  <summary>Cómo instalarlo</summary>
                  <ol>{d.pasos.map((p) => <li key={p}>{p}</li>)}</ol>
                </details>

                <p className="dl-aviso"><FaInfoCircle aria-hidden="true" /> {d.aviso}</p>

                <details className="dl-details dl-hash">
                  <summary>Comprobar la integridad del archivo (SHA-256)</summary>
                  <p>Después de descargarlo puedes comprobar que no se dañó con el comando <code>certutil -hashfile {d.nombreArchivo} SHA256</code>. El resultado debe ser:</p>
                  <code className="dl-sha">{d.sha256}</code>
                </details>
              </article>
            );
          })}
        </div>

        <p className="dl-pie">
          También puedes usar Gestix desde el navegador y instalarlo como aplicación: abre la web en Chrome o Edge y pulsa el icono de instalar de la barra de direcciones.
        </p>
      </main>
    </div>
  );
}
