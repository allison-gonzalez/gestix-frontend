import { useState, useEffect, useCallback } from 'react';
import { FaBook, FaSearch, FaPlus, FaEdit, FaTrash, FaSave, FaTimes } from 'react-icons/fa';
import { articuloService } from '../services';
import { useAuth } from '../hooks/useAuth';
import { cacheGet, cacheSet } from '../utils/localCache';
import { CATEGORIAS_AYUDA } from '../data/ayudaCategorias';
import '../styles/Ayuda.css';

const VACIO = { titulo: '', contenido: '', categoria: 'General' };

// Base de conocimiento: artículos de ayuda para resolver problemas comunes sin abrir un ticket.
export default function Ayuda() {
  const { user } = useAuth();
  const puedeGestionar = Array.isArray(user?.permisos) && user.permisos.some((p) => Number(p) === 4);

  const [articulos, setArticulos] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [busqueda, setBusqueda] = useState('');
  const [abierto, setAbierto] = useState(null);
  const [editando, setEditando] = useState(null); // null | { id?, titulo, contenido, categoria }
  const [guardando, setGuardando] = useState(false);

  const cargar = useCallback(async () => {
    try {
      const res = await articuloService.getAll();
      const datos = Array.isArray(res.data?.data) ? res.data.data : [];
      setArticulos(datos);
      cacheSet('articulos', datos);
      setError('');
    } catch (err) {
      const guardados = cacheGet('articulos');
      if (Array.isArray(guardados) && guardados.length) {
        setArticulos(guardados);
        setError('Sin conexión: se muestran los artículos guardados en este dispositivo.');
      } else {
        setError('No se pudieron cargar los artículos.');
      }
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => { Promise.resolve().then(cargar); }, [cargar]);

  const q = busqueda.trim().toLowerCase();
  const filtrados = articulos.filter((a) =>
    !q || [a.titulo, a.contenido, a.categoria].some((t) => String(t ?? '').toLowerCase().includes(q)));

  const guardar = async (e) => {
    e.preventDefault();
    if (!editando.titulo.trim() || !editando.contenido.trim()) { setError('Escribe un título y el contenido.'); return; }
    setGuardando(true);
    try {
      const datos = { titulo: editando.titulo, contenido: editando.contenido, categoria: editando.categoria };
      if (editando.id) await articuloService.update(editando.id, datos);
      else await articuloService.create(datos);
      setEditando(null);
      setError('');
      await cargar();
    } catch (err) {
      setError(err.response?.data?.error || 'No se pudo guardar el artículo.');
    } finally {
      setGuardando(false);
    }
  };

  const borrar = async (a) => {
    if (!window.confirm(`¿Borrar el artículo "${a.titulo}"? No se puede deshacer.`)) return;
    try {
      await articuloService.delete(a.id);
      await cargar();
    } catch (err) {
      setError(err.response?.data?.error || 'No se pudo borrar el artículo.');
    }
  };

  return (
    <div className="page-container">
      <div className="page-header">
        <h1 className="page-title"><FaBook /> Ayuda</h1>
      </div>
      <div className="page-content ayuda-page">
        <p className="ayuda-intro">Respuestas a problemas comunes. Si no encuentras la tuya, crea un ticket.</p>

        <div className="ayuda-toolbar">
          <div className="search-box">
            <FaSearch className="search-icon" />
            <input type="text" placeholder="Buscar en la ayuda..." value={busqueda} onChange={(e) => setBusqueda(e.target.value)} aria-label="Buscar en la ayuda" />
          </div>
          {puedeGestionar && (
            <button className="btn-primary" onClick={() => setEditando({ ...VACIO })}><FaPlus /> Nuevo artículo</button>
          )}
        </div>

        {error && <div className="ayuda-error" role="alert">{error}</div>}

        {editando && (
          <form className="ayuda-form" onSubmit={guardar}>
            <h2>{editando.id ? 'Editar artículo' : 'Nuevo artículo'}</h2>
            <label htmlFor="art-titulo">Título</label>
            <input id="art-titulo" type="text" maxLength={150} value={editando.titulo} onChange={(e) => setEditando({ ...editando, titulo: e.target.value })} />
            <label htmlFor="art-cat">Categoría</label>
            <input id="art-cat" list="art-cats" type="text" maxLength={60} value={editando.categoria} onChange={(e) => setEditando({ ...editando, categoria: e.target.value })} />
            <datalist id="art-cats">{CATEGORIAS_AYUDA.map((c) => <option key={c} value={c} />)}</datalist>
            <label htmlFor="art-cont">Contenido</label>
            <textarea id="art-cont" rows="8" maxLength={8000} value={editando.contenido} onChange={(e) => setEditando({ ...editando, contenido: e.target.value })} />
            <div className="ayuda-form-actions">
              <button type="button" className="btn-secondary" onClick={() => setEditando(null)}><FaTimes /> Cancelar</button>
              <button type="submit" className="btn-primary" disabled={guardando}><FaSave /> {guardando ? 'Guardando...' : 'Guardar'}</button>
            </div>
          </form>
        )}

        {cargando ? (
          <p>Cargando...</p>
        ) : filtrados.length === 0 ? (
          <p className="ayuda-vacio">{articulos.length === 0 ? 'Todavía no hay artículos de ayuda.' : 'No se encontraron artículos con esa búsqueda.'}</p>
        ) : (
          <ul className="ayuda-lista">
            {filtrados.map((a) => {
              const esta = abierto === a.id;
              return (
                <li key={a.id} className="ayuda-item">
                  <button className="ayuda-titulo" aria-expanded={esta} onClick={() => setAbierto(esta ? null : a.id)}>
                    <span>{a.titulo}</span>
                    {a.categoria && <span className="tag-chip">{a.categoria}</span>}
                  </button>
                  {esta && (
                    <div className="ayuda-cuerpo">
                      <p>{a.contenido}</p>
                      {puedeGestionar && (
                        <div className="ayuda-acciones">
                          <button className="btn-secondary" onClick={() => setEditando({ id: a.id, titulo: a.titulo, contenido: a.contenido, categoria: a.categoria || '' })}><FaEdit /> Editar</button>
                          <button className="btn-secondary" onClick={() => borrar(a)}><FaTrash /> Borrar</button>
                        </div>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
