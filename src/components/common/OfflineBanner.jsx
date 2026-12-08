import { useEffect, useState } from 'react';
import { FaWifi } from 'react-icons/fa';
import { MdWifiOff } from 'react-icons/md';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import '../../styles/Pwa.css';

export default function OfflineBanner() {
  const online = useOnlineStatus();
  const [recovered, setRecovered] = useState(false);
  const [lastOnline, setLastOnline] = useState(online);

  // Al cambiar el estado de la red se ajusta el aviso durante el render (sin setState dentro de un efecto):
  // al volver internet aparece "Conexión restablecida" unos segundos, al perderlo se quita.
  if (online !== lastOnline) {
    setLastOnline(online);
    setRecovered(online);
  }

  useEffect(() => {
    document.body.classList.toggle('is-offline', !online);
  }, [online]);

  useEffect(() => {
    if (!recovered) return undefined;
    const t = setTimeout(() => setRecovered(false), 3500);
    return () => clearTimeout(t);
  }, [recovered]);

  if (online && !recovered) return null;

  return (
    <div
      className={`pwa-banner ${online ? 'pwa-banner--ok' : 'pwa-banner--off'}`}
      role="status"
      aria-live="polite"
    >
      {online ? <FaWifi /> : <MdWifiOff />}
      <span>
        {online
          ? 'Conexión restablecida. Se enviarán los tickets pendientes.'
          : 'Sin conexión. Puedes seguir viendo lo ya cargado y crear tickets: se guardan en este dispositivo y se envían al volver internet.'}
      </span>
    </div>
  );
}
