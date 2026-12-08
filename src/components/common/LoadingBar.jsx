import React, { useState, useEffect } from 'react';
import { useLoading } from '../../context/LoadingContext';
import './LoadingBar.css';

export default function LoadingBar() {
  const isLoading = useLoading();
  const [visible, setVisible] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [lastLoading, setLastLoading] = useState(isLoading);

  // Cuando empieza o termina la carga se ajusta la barra durante el render (sin setState dentro de un efecto)
  if (isLoading !== lastLoading) {
    setLastLoading(isLoading);
    if (isLoading) {
      setLeaving(false);
      setVisible(true);
    } else if (visible) {
      setLeaving(true);
    }
  }

  // Tras la animación de salida se oculta la barra
  useEffect(() => {
    if (!leaving) return undefined;
    const t = setTimeout(() => {
      setVisible(false);
      setLeaving(false);
    }, 400);
    return () => clearTimeout(t);
  }, [leaving]);

  if (!visible) return null;

  return (
    <div className={`loading-bar-track ${leaving ? 'leaving' : ''}`}>
      <div className="loading-bar-fill" />
      <div className="loading-bar-glow" />
    </div>
  );
}
