import { createContext, useContext, useState, useEffect } from 'react';
import { useAuth } from '../hooks/useAuth';
import { permisoService } from '../services/permisoService';
import { cacheGet, cacheSet } from '../utils/localCache';

const toMap = (permisos) => {
  const map = {};
  permisos.forEach((p) => { map[p.nombre] = p.id; });
  return map;
};

const PermissionsContext = createContext({ permissionsMap: {}, isLoading: true });

export function PermissionsProvider({ children }) {
  const { isAuthenticated, user } = useAuth();
  const claveSesion = isAuthenticated ? String(user?.id ?? 'sesion') : null;
  // Se guarda para qué sesión se cargaron los permisos: así no hace falta un "cargando" aparte
  const [cargado, setCargado] = useState({ clave: null, map: {} });

  useEffect(() => {
    if (!claveSesion) return undefined;
    let vigente = true;
    permisoService
      .getAll()
      .then((res) => {
        const permisos = res.data?.data || [];
        cacheSet('permisos', permisos);
        if (vigente) setCargado({ clave: claveSesion, map: toMap(permisos) });
      })
      // sin internet se usa la última lista guardada, para no perder el acceso a las pantallas
      .catch(() => {
        if (vigente) setCargado({ clave: claveSesion, map: toMap(cacheGet('permisos') || []) });
      });
    return () => { vigente = false; };
  }, [claveSesion]);

  const listo = !claveSesion || cargado.clave === claveSesion;
  const permissionsMap = claveSesion && listo ? cargado.map : {};

  return (
    <PermissionsContext.Provider value={{ permissionsMap, isLoading: !listo }}>
      {children}
    </PermissionsContext.Provider>
  );
}

export function usePermissionsMap() {
  return useContext(PermissionsContext);
}
