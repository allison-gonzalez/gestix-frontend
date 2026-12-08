import { createContext, useState, useCallback } from 'react';
import { cacheClear } from '../utils/localCache';

export const AuthContext = createContext();

function borrarSesionGuardada() {
  localStorage.removeItem('token');
  localStorage.removeItem('user');
  sessionStorage.removeItem('token');
  sessionStorage.removeItem('user');
}

// Lee la sesión guardada al abrir la aplicación (localStorage si marcó "Recuérdame", si no sessionStorage)
function leerSesionGuardada() {
  const token = localStorage.getItem('token') || sessionStorage.getItem('token');
  const guardado = localStorage.getItem('user') || sessionStorage.getItem('user');
  if (token && guardado) {
    try {
      return { token, user: JSON.parse(guardado) };
    } catch (err) {
      console.error('Error loading auth data:', err);
      borrarSesionGuardada();
    }
  }
  return { token: null, user: null };
}

export function AuthProvider({ children }) {
  const [inicial] = useState(leerSesionGuardada);
  const [user, setUser] = useState(inicial.user);
  const [token, setToken] = useState(inicial.token);
  const [isAuthenticated, setIsAuthenticated] = useState(Boolean(inicial.token && inicial.user));
  // La sesión se lee de forma inmediata al abrir, así que ya no hay una carga pendiente
  const isLoading = false;

  const login = useCallback((newToken, userData, rememberMe = false) => {
    setToken(newToken);
    setUser(userData);
    setIsAuthenticated(true);
    const storage = rememberMe ? localStorage : sessionStorage;
    storage.setItem('token', newToken);
    storage.setItem('user', JSON.stringify(userData));
  }, []);

  const logout = useCallback(() => {
    setToken(null);
    setUser(null);
    setIsAuthenticated(false);
    borrarSesionGuardada();
    cacheClear(); // no dejar datos de la sesión guardados en el navegador
  }, []);

  const updateUser = useCallback((newData) => {
    const updatedUser = { ...user, ...newData };
    setUser(updatedUser);
    if (localStorage.getItem('token')) {
      localStorage.setItem('user', JSON.stringify(updatedUser));
    } else {
      sessionStorage.setItem('user', JSON.stringify(updatedUser));
    }
  }, [user]);

  const value = {
    user,
    token,
    isAuthenticated,
    isLoading,
    login,
    logout,
    updateUser,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
