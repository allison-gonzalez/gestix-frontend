import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { FaPaperPlane, FaBuilding, FaUser, FaTimes, FaTicketAlt, FaEye, FaClock } from 'react-icons/fa';
import TicketList from '../components/TicketList';
import Satisfaccion from '../components/Satisfaccion';
import { ticketService, comentarioService, categoriaService, departamentoService, usuarioService, archivoService, STORAGE_BASE_URL } from '../services';
import { useAuth } from '../hooks/useAuth';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { cacheGet, cacheSet } from '../utils/localCache';
import { agregarPendiente, enviarPendientes, getPendientes, onPendientesChange, quitarPendiente } from '../utils/ticketQueue';
import { guardarBorrador, leerBorrador, borrarBorrador } from '../utils/borradorDB';
import { calcularSla } from '../utils/sla';
import { RESPUESTAS_RAPIDAS } from '../data/respuestasRapidas';
import '../styles/Tickets.css';
import '../styles/Pwa.css';

export default function Tickets() {
  const { user: authUser } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [activeTab, setActiveTab] = useState('departamento');
  const [tickets, setTickets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [departamentos, setDepartamentos] = useState([]);
  const [categorias, setCategorias] = useState([]);
  const [usuarios, setUsuarios] = useState([]);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showViewModal, setShowViewModal] = useState(false);
  const [selectedTicket, setSelectedTicket] = useState(null);
  const [comments, setComments] = useState([]);
  const [commentText, setCommentText] = useState('');
  const [commentFile, setCommentFile] = useState(null);
  const [commentLoading, setCommentLoading] = useState(false);
  const [commentError, setCommentError] = useState('');
  const [formData, setFormData] = useState({
    titulo: '',
    descripcion: '',
    prioridad: 'media',
    departamento_id: '',
    categoria_id: '',
    etiquetas: '',
    archivo: null,
  });
  const [submitting, setSubmitting] = useState(false);
  const [updateViewData, setUpdateViewData] = useState({
    asignado_a_id: null,
    prioridad: 'media',
    estado: 'abierto',
    categoria_id: null,
  });
  const [updatingView, setUpdatingView] = useState(false);
  const [ticketArchivos, setTicketArchivos] = useState([]);
  const online = useOnlineStatus();
  const [pendientes, setPendientes] = useState(() => getPendientes());
  const [sincronizando, setSincronizando] = useState(false);
  const [borradorRecuperado, setBorradorRecuperado] = useState(false);

  const claveBorrador = authUser?.id ? `ticket_${authUser.id}` : null;

  const canAssign = Array.isArray(authUser?.permisos) && authUser.permisos.some(p => Number(p) === 4);

  // Calcular tickets filtrados
  const ticketsDepartamento = tickets.filter(t =>
    authUser?.departamento_id && String(t.departamento_id) === String(authUser.departamento_id)
  );
  const ticketsCreados = tickets.filter(t =>
    authUser?.id && Number(t.usuario_autor_id) === Number(authUser.id)
  );

  useEffect(() => {
    fetchTickets();
    fetchCategorias();
    fetchDepartamentos();
    fetchUsuarios();
  }, []);

  // Tickets creados sin conexión: se muestran aquí y se envían solos al volver internet
  const misPendientes = pendientes.filter(
    (p) => String(p.usuario_autor_id) === String(authUser?.id)
  );

  useEffect(() => onPendientesChange(() => setPendientes(getPendientes())), []);

  const sincronizar = async () => {
    if (!authUser?.id) return;
    setSincronizando(true);
    const { enviados } = await enviarPendientes(authUser.id);
    setSincronizando(false);
    if (enviados > 0) fetchTickets();
  };

  useEffect(() => {
    if (online && misPendientes.length > 0) sincronizar();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [online]);

  // Background Sync: el service worker avisa cuando el navegador recupera la conexión
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return undefined;
    const alRecibir = (e) => {
      if (e.data?.tipo === 'sync-tickets') sincronizar();
    };
    navigator.serviceWorker.addEventListener('message', alRecibir);
    return () => navigator.serviceWorker.removeEventListener('message', alRecibir);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authUser?.id]);

  // Borrador (IndexedDB): al abrir el formulario se recupera lo que quedó escrito
  useEffect(() => {
    if (!showCreateModal || !claveBorrador) return;
    leerBorrador(claveBorrador).then((b) => {
      if (b?.datos) {
        setFormData((prev) => ({ ...prev, ...b.datos, archivo: null }));
        setBorradorRecuperado(true);
      }
    });
    return () => setBorradorRecuperado(false);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showCreateModal]);

  // Borrador (IndexedDB): se guarda solo, medio segundo después de dejar de escribir
  useEffect(() => {
    if (!showCreateModal || !claveBorrador) return undefined;
    const { titulo, descripcion, prioridad, departamento_id, categoria_id } = formData;
    if (!titulo && !descripcion) return undefined;
    const espera = setTimeout(() => {
      guardarBorrador(claveBorrador, { titulo, descripcion, prioridad, departamento_id, categoria_id });
    }, 500);
    return () => clearTimeout(espera);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [formData, showCreateModal]);

  // Abrir modal si viene ?ticketId=X desde una notificación
  useEffect(() => {
    const ticketIdParam = searchParams.get('ticketId');
    if (!ticketIdParam || loading) return;

    const ticket = tickets.find(t => String(t.id) === String(ticketIdParam));
    if (ticket) {
      handleView(ticket);
      // Limpiar el param de la URL sin recargar
      setSearchParams({}, { replace: true });
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams, tickets, loading]);

  useEffect(() => {
    if (showViewModal && selectedTicket) {
      fetchComments(selectedTicket.id);
    }
  }, [showViewModal, selectedTicket]);

  const sortTicketsNewestFirst = (tickets) => {
    return [...tickets].sort((a, b) => {
      const dateA = new Date(a.fecha_creacion);
      const dateB = new Date(b.fecha_creacion);
      return dateB - dateA;
    });
  };

  const fetchTickets = async () => {
    try {
      setLoading(true);
      const res = await ticketService.getAll();
      const data = Array.isArray(res.data) ? res.data : res.data.data || [];
      cacheSet('tickets', data);
      setTickets(sortTicketsNewestFirst(data));
    } catch (error) {
      console.error('Error fetching tickets:', error);
      const guardados = cacheGet('tickets'); // sin internet: última lista vista
      if (guardados) setTickets(sortTicketsNewestFirst(guardados));
    } finally {
      setLoading(false);
    }
  };

  const fetchCategorias = async () => {
    try {
      const res = await categoriaService.getAll();
      const data = Array.isArray(res.data) ? res.data : res.data.data || [];
      cacheSet('categorias', data);
      setCategorias(data);
    } catch (error) {
      console.error('Error fetching categorias:', error);
      setCategorias(cacheGet('categorias') || []);
    }
  };

  const fetchDepartamentos = async () => {
    try {
      const res = await departamentoService.getAll();
      const data = Array.isArray(res.data) ? res.data : res.data.data || [];
      cacheSet('departamentos', data);
      setDepartamentos(data);
    } catch (error) {
      console.error('Error fetching departamentos:', error);
      setDepartamentos(cacheGet('departamentos') || []);
    }
  };

  const fetchUsuarios = async () => {
    try {
      const res = await usuarioService.getAll();
      const data = Array.isArray(res.data) ? res.data : res.data.data || [];
      cacheSet('usuarios', data);
      setUsuarios(data);
    } catch (error) {
      console.error('Error fetching usuarios:', error);
      setUsuarios(cacheGet('usuarios') || []);
    }
  };

  const handleAssign = async (ticketId, asignadoAId) => {
    if (!ticketId) return;
    try {
      await ticketService.update(ticketId, { asignado_a_id: asignadoAId });
      fetchTickets();
    } catch (error) {
      console.error('Error asignando ticket:', error);
    }
  };

  const filteredCategorias = categorias.filter((cat) => {
    if (!formData.departamento_id) return false;
    return cat.departamento_id?.toString() === formData.departamento_id?.toString();
  });

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => {
      if (name === 'departamento_id') {
        return {
          ...prev,
          departamento_id: value,
          categoria_id: '',
        };
      }
      return { ...prev, [name]: value };
    });
  };

  const handleFileChange = (e) => {
    setFormData(prev => ({ ...prev, archivo: e.target.files[0] }));
  };

  const fetchComments = async (ticketId) => {
    try {
      const res = await comentarioService.getByTicket(ticketId);
      const data = Array.isArray(res.data) ? res.data : res.data.data || [];
      setComments(data);
    } catch (error) {
      console.error('Error fetching comments:', error);
    }
  };

  const handleCommentFileChange = (e) => {
    setCommentFile(e.target.files[0]);
  };

  const handleSubmitComment = async (e) => {
    e.preventDefault();
    if (!commentText.trim() || !selectedTicket) {
      return;
    }

    setCommentLoading(true);
    setCommentError('');

    try {
      if (!authUser?.id) {
        setCommentError('Debes iniciar sesión para agregar un comentario.');
        return;
      }

      const data = new FormData();
      data.append('ticket_id', selectedTicket.id);
      data.append('comentario', commentText.trim());
      data.append('usuario_autor_id', authUser.id);
      if (commentFile) {
        data.append('evidencia', commentFile);
      }

      const response = await comentarioService.create(data);
      const newComment = response.data?.data;
      if (newComment) {
        setComments((prev) => [...prev, newComment]);
      }
      setCommentText('');
      setCommentFile(null);
    } catch (error) {
      const responseData = error.response?.data;
      console.error('Error creating comment:', responseData || error.message);
      if (responseData?.errors) {
        const validationMessage = Object.values(responseData.errors)
          .flat()
          .join(' ');
        setCommentError(validationMessage || 'No se pudo agregar el comentario. Intenta de nuevo.');
      } else if (responseData?.error) {
        setCommentError(responseData.error);
      } else {
        setCommentError('No se pudo agregar el comentario. Intenta de nuevo.');
      }
    } finally {
      setCommentLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);

    // Sin conexión: el ticket se guarda en este dispositivo (localStorage) y se envía después.
    const guardarSinConexion = async () => {
      await agregarPendiente({
        titulo: formData.titulo,
        descripcion: formData.descripcion,
        prioridad: formData.prioridad,
        departamento_id: formData.departamento_id,
        categoria_id: formData.categoria_id,
        usuario_autor_id: authUser?.id,
        etiquetas: formData.etiquetas,
      }, formData.archivo); // el adjunto se guarda en IndexedDB y viaja con el ticket
      if (claveBorrador) borrarBorrador(claveBorrador);
      setShowCreateModal(false);
      setFormData({
        titulo: '',
        descripcion: '',
        prioridad: 'media',
        departamento_id: '',
        categoria_id: '',
        etiquetas: '',
        archivo: null,
      });
    };

    if (!navigator.onLine) {
      await guardarSinConexion();
      setSubmitting(false);
      return;
    }

    try {
      const data = new FormData();
      data.append('titulo', formData.titulo);
      data.append('descripcion', formData.descripcion);
      data.append('prioridad', formData.prioridad);
      data.append('categoria_id', formData.categoria_id);
      if (authUser?.id) {
        data.append('usuario_autor_id', authUser.id);
      }
      if (formData.departamento_id) {
        data.append('departamento_id', formData.departamento_id);
      }
      if (formData.etiquetas.trim()) {
        data.append('etiquetas', formData.etiquetas);
      }
      if (formData.archivo) {
        data.append('archivo', formData.archivo);
      }

      await ticketService.create(data);
      if (claveBorrador) borrarBorrador(claveBorrador);
      setShowCreateModal(false);
      setFormData({
        titulo: '',
        descripcion: '',
        prioridad: 'media',
        departamento_id: '',
        categoria_id: '',
        etiquetas: '',
        archivo: null,
      });
      fetchTickets();
    } catch (error) {
      if (!error.response) {
        await guardarSinConexion(); // la conexión se cayó justo al enviar
      } else {
        console.error('Error creating ticket:', error);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleViewUpdate = async (e) => {
    e.preventDefault();
    if (!selectedTicket?.id) return;
    setUpdatingView(true);
    try {
      await ticketService.update(selectedTicket.id, {
        asignado_a_id: updateViewData.asignado_a_id,
        prioridad: updateViewData.prioridad,
        estado: updateViewData.estado,
        categoria_id: updateViewData.categoria_id,
        etiquetas: updateViewData.etiquetas ?? '',
      });
      // Actualizar ticket seleccionado en estado local
      setSelectedTicket(prev => ({
        ...prev,
        asignado_a_id: updateViewData.asignado_a_id,
        prioridad: updateViewData.prioridad,
        estado: updateViewData.estado,
        categoria_id: updateViewData.categoria_id,
        etiquetas: String(updateViewData.etiquetas ?? '').split(',').map((e) => e.trim().toLowerCase()).filter(Boolean),
      }));
      fetchTickets();
    } catch (error) {
      console.error('Error actualizando ticket:', error);
    } finally {
      setUpdatingView(false);
    }
  };

  const handleView = async (ticket) => {
    // Mostrar modal inmediatamente con datos del listado
    setSelectedTicket(ticket);
    setTicketArchivos(ticket.archivos || []);
    setUpdateViewData({
      asignado_a_id: ticket.asignado_a_id || null,
      prioridad: ticket.prioridad || 'media',
      estado: ticket.estado || 'abierto',
      categoria_id: ticket.categoria_id || null,
      etiquetas: (ticket.etiquetas || []).join(', '),
    });
    setShowViewModal(true);
    // Recargar datos frescos del ticket (incluye archivos desde el backend)
    try {
      const res = await ticketService.getById(ticket.id);
      const fresh = res.data?.data || res.data;
      if (fresh) {
        setSelectedTicket(fresh);
        setTicketArchivos(fresh.archivos || []);
      }
    } catch (err) {
      console.error('Error al cargar ticket completo:', err);
    }
  };

  return (
    <div className="page-container">
      <div className="page-header">
        <h1 className="page-title"><FaTicketAlt /> Tickets</h1>
      </div>
      <div className="page-content">
        {misPendientes.length > 0 && (
          <div className="pwa-pendientes">
            <div className="pwa-pendientes-head">
              <span>
                <FaClock />
                <strong>
                  {misPendientes.length} {misPendientes.length === 1 ? 'ticket pendiente' : 'tickets pendientes'} de enviar
                </strong>
              </span>
              <button
                type="button"
                className="pwa-pend-btn"
                onClick={sincronizar}
                disabled={!online || sincronizando}
              >
                {sincronizando ? 'Enviando…' : 'Enviar ahora'}
              </button>
            </div>
            <ul>
              {misPendientes.map((p) => (
                <li key={p.localId}>
                  <div className="pwa-pend-info">
                    <strong>{p.titulo}</strong>
                    <small>
                      Prioridad {p.prioridad} · guardado {new Date(p.creadoEn).toLocaleString()}
                      {p.adjunto ? ` · con adjunto "${p.adjunto.nombre}"` : ''}
                      {p.adjuntoPerdido ? ' · el adjunto no se pudo guardar en este navegador' : ''}
                    </small>
                    {p.error && <small className="pwa-error">{p.error}</small>}
                  </div>
                  <button
                    type="button"
                    className="pwa-pend-btn pwa-pend-btn--danger"
                    onClick={() => quitarPendiente(p.localId)}
                  >
                    Descartar
                  </button>
                </li>
              ))}
            </ul>
            <p className="pwa-pendientes-note">
              Estos tickets están guardados solo en este navegador. Se envían automáticamente cuando vuelve la conexión.
            </p>
          </div>
        )}
        <div className="admin-panel">
          <div className="admin-tabs">
            <button
              className={`admin-tab ${activeTab === 'departamento' ? 'active' : ''}`}
              onClick={() => setActiveTab('departamento')}
            >
              <FaBuilding /> Tickets del Departamento
            </button>
            <button
              className={`admin-tab ${activeTab === 'creados' ? 'active' : ''}`}
              onClick={() => setActiveTab('creados')}
            >
              <FaUser /> Mis Tickets
            </button>
          </div>

          {activeTab === 'departamento' && (
            <TicketList
              tickets={ticketsDepartamento}
              loading={loading}
              onRefresh={fetchTickets}
              onView={handleView}
              onCreateTicket={() => setShowCreateModal(true)}
              usuarios={usuarios}
              authUser={authUser}
              onAssign={handleAssign}
            />
          )}

          {activeTab === 'creados' && (
            <TicketList
              tickets={ticketsCreados}
              loading={loading}
              onRefresh={fetchTickets}
              onView={handleView}
              onCreateTicket={() => setShowCreateModal(true)}
              usuarios={usuarios}
              authUser={authUser}
              onAssign={handleAssign}
            />
          )}
        </div>
      </div>

      {showCreateModal && (
        <div className="modal-overlay">
          <div className="modal-content">
            <div className="modal-header">
              <h2 className="modal-title"><FaTicketAlt /> Crear Nuevo Ticket</h2>
              <button
                className="modal-close"
                onClick={() => setShowCreateModal(false)}
              >
                <FaTimes />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="ticket-form">
              {borradorRecuperado && (
                <p className="pwa-borrador">Se recuperó un borrador guardado en este dispositivo.</p>
              )}
              <div className="form-group">
                <label htmlFor="titulo">Título</label>
                <input
                  type="text"
                  id="titulo"
                  name="titulo"
                  value={formData.titulo}
                  onChange={handleInputChange}
                  required
                />
              </div>
              <div className="form-group">
                <label htmlFor="descripcion">Descripción del Problema</label>
                <textarea
                  id="descripcion"
                  name="descripcion"
                  value={formData.descripcion}
                  onChange={handleInputChange}
                  rows="4"
                  required
                />
              </div>
              <div className="form-group">
                <label htmlFor="departamento_id">Departamento</label>
                <select
                  id="departamento_id"
                  name="departamento_id"
                  value={formData.departamento_id}
                  onChange={handleInputChange}
                  required
                >
                  <option value="">Seleccionar departamento</option>
                  {departamentos.map((dep) => (
                    <option key={dep.id || dep._id} value={(dep.id || dep._id).toString()}>{dep.nombre}</option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label htmlFor="categoria_id">Categoría</label>
                <select
                  id="categoria_id"
                  name="categoria_id"
                  value={formData.categoria_id}
                  onChange={handleInputChange}
                  required
                  disabled={!formData.departamento_id}
                >
                  <option value="">Seleccionar categoría</option>
                  {filteredCategorias.map(cat => (
                    <option key={cat.id || cat._id} value={cat.id || cat._id}>{cat.nombre}</option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label htmlFor="prioridad">Prioridad</label>
                <select
                  id="prioridad"
                  name="prioridad"
                  value={formData.prioridad}
                  onChange={handleInputChange}
                >
                  <option value="baja">Baja</option>
                  <option value="media">Media</option>
                  <option value="alta">Alta</option>
                  <option value="critica">Crítica</option>
                </select>
              </div>
              <div className="form-group">
                <label htmlFor="etiquetas">Etiquetas (opcional, separadas por coma)</label>
                <input
                  id="etiquetas"
                  name="etiquetas"
                  type="text"
                  maxLength={120}
                  placeholder="vpn, impresora, urgente"
                  value={formData.etiquetas}
                  onChange={handleInputChange}
                />
              </div>
              <div className="form-group">
                <label htmlFor="archivo">Archivo de Evidencia (opcional)</label>
                <input
                  type="file"
                  id="archivo"
                  name="archivo"
                  onChange={handleFileChange}
                  accept="image/*,.pdf,.doc,.docx"
                />
              </div>
              <div className="form-actions">
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setShowCreateModal(false)}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="btn-primary"
                  disabled={submitting}
                >
                  {submitting ? 'Creando...' : 'Crear Ticket'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showViewModal && selectedTicket && (
        <div className="modal-overlay">
          <div className="modal-content modal-large">
            <div className="modal-header">
              <div className="modal-header-icon"><FaTicketAlt /></div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <h2 className="modal-header-title">Ticket #{selectedTicket.id}</h2>
                <p className="modal-header-sub">{selectedTicket.titulo}</p>
              </div>
              <button
                className="modal-close"
                onClick={() => {
                  setShowViewModal(false);
                  setSelectedTicket(null);
                  setComments([]);
                  setCommentText('');
                  setCommentFile(null);
                  setCommentError('');
                  setTicketArchivos([]);
                }}
              >
                <FaTimes />
              </button>
            </div>
            <div className="modal-large-body">
              <div className="modal-left-panel">
                <div className="ticket-view">
                  <div className="view-field">
                    <label>ID</label>
                    <span>#{selectedTicket.id}</span>
                  </div>
                  <div className="view-field">
                    <label>Estado</label>
                    <span className={`badge ${selectedTicket.estado === 'abierto' ? 'badge-green' : selectedTicket.estado === 'en_progreso' ? 'badge-blue' : 'badge-gray'}`}>
                      {selectedTicket.estado}
                    </span>
                  </div>
                  <div className="view-field full-width">
                    <label>Título</label>
                    <span>{selectedTicket.titulo}</span>
                  </div>
                  <div className="view-field full-width">
                    <label>Descripción</label>
                    <span>{selectedTicket.descripcion}</span>
                  </div>
                  <div className="view-field">
                    <label>Prioridad</label>
                    <span className={`badge ${selectedTicket.prioridad === 'alta' || selectedTicket.prioridad === 'critica' ? 'badge-red' : selectedTicket.prioridad === 'media' ? 'badge-orange' : 'badge-blue'}`}>
                      {selectedTicket.prioridad}
                    </span>
                  </div>
                  <div className="view-field">
                    <label>SLA</label>
                    {(() => {
                      const sla = calcularSla(selectedTicket);
                      return <span className={`sla-badge sla-${sla.nivel}`}>{sla.texto}</span>;
                    })()}
                  </div>
                  <div className="view-field">
                    <label>Fecha de Creación</label>
                    <span>{new Date(selectedTicket.fecha_creacion).toLocaleString()}</span>
                  </div>
                  <div className="view-field">
                    <label>Asignado a</label>
                    <span>
                      {selectedTicket.asignado_a_id
                        ? (usuarios.find(u => Number(u.id) === Number(selectedTicket.asignado_a_id))?.nombre ?? 'Sin asignar')
                        : 'Sin asignar'}
                    </span>
                  </div>
                  {selectedTicket.fecha_asignacion && (
                    <div className="view-field">
                      <label>Fecha Asignación</label>
                      <span>{new Date(selectedTicket.fecha_asignacion).toLocaleString()}</span>
                    </div>
                  )}
                  {selectedTicket.fecha_resolucion && (
                    <div className="view-field">
                      <label>Fecha Resolución</label>
                      <span>{new Date(selectedTicket.fecha_resolucion).toLocaleString()}</span>
                    </div>
                  )}
                  {Array.isArray(selectedTicket.etiquetas) && selectedTicket.etiquetas.length > 0 && (
                    <div className="view-field full-width">
                      <label>Etiquetas</label>
                      <div className="tag-list">
                        {selectedTicket.etiquetas.map((t) => <span key={t} className="tag-chip">{t}</span>)}
                      </div>
                    </div>
                  )}
                  {selectedTicket.estado === 'resuelto' && (
                    <div className="view-field full-width">
                      <label>Satisfacción</label>
                      <Satisfaccion
                        ticket={selectedTicket}
                        esAutor={Number(selectedTicket.usuario_autor_id) === Number(authUser?.id)}
                        onRated={(t) => { setSelectedTicket((prev) => ({ ...prev, ...t })); fetchTickets(); }}
                      />
                    </div>
                  )}
                  {Array.isArray(selectedTicket.historial) && selectedTicket.historial.length > 0 && (
                    <div className="view-field full-width">
                      <label>Historial</label>
                      <ol className="ticket-historial">
                        {[...selectedTicket.historial].reverse().map((h, i) => (
                          <li key={`${h.fecha}-${i}`}>
                            <span className="historial-detalle">{h.detalle}</span>
                            <small>
                              {new Date(h.fecha).toLocaleString()}
                              {' · '}
                              {usuarios.find((u) => Number(u.id) === Number(h.usuario_id))?.nombre ?? 'Sistema'}
                            </small>
                          </li>
                        ))}
                      </ol>
                    </div>
                  )}
                  {(ticketArchivos.length > 0 || selectedTicket.archivo_path) && (
                    <div className="view-field full-width">
                      <label>Archivos adjuntos</label>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                        {ticketArchivos.length > 0
                          ? ticketArchivos.map(archivo => (
                              <a key={archivo.id} href={archivo.url} target="_blank" rel="noopener noreferrer">
                                {archivo.nombre_original}
                              </a>
                            ))
                          : (
                              <a href={`${STORAGE_BASE_URL}/${selectedTicket.archivo_path}`} target="_blank" rel="noopener noreferrer">
                                Ver archivo adjunto
                              </a>
                            )
                        }
                      </div>
                    </div>
                  )}
                </div>

                {canAssign && (
                  <div className="update-section">
                    <h3>Actualizar Ticket</h3>
                    <form onSubmit={handleViewUpdate} className="update-form">
                      <div className="form-group">
                        <label htmlFor="assign-user">Asignar a</label>
                        <select
                          id="assign-user"
                          value={updateViewData.asignado_a_id ?? ''}
                          onChange={(e) => setUpdateViewData(prev => ({
                            ...prev,
                            asignado_a_id: e.target.value ? Number(e.target.value) : null
                          }))}
                        >
                          <option value="">Sin asignar</option>
                          {usuarios
                            .filter(u => String(u.departamento_id) === String(selectedTicket.departamento_id) && u.estatus === 1)
                            .map(u => (
                              <option key={u.id} value={u.id}>{u.nombre}</option>
                            ))
                          }
                        </select>
                      </div>
                      <div className="form-group">
                        <label htmlFor="update-etiquetas">Etiquetas (separadas por coma)</label>
                        <input
                          id="update-etiquetas"
                          type="text"
                          maxLength={120}
                          value={updateViewData.etiquetas ?? ''}
                          onChange={(e) => setUpdateViewData(prev => ({ ...prev, etiquetas: e.target.value }))}
                        />
                      </div>
                      <div className="form-group">
                        <label htmlFor="priority">Prioridad</label>
                        <select
                          id="priority"
                          value={updateViewData.prioridad}
                          onChange={(e) => setUpdateViewData(prev => ({
                            ...prev,
                            prioridad: e.target.value
                          }))}
                        >
                          <option value="baja">Baja</option>
                          <option value="media">Media</option>
                          <option value="alta">Alta</option>
                          <option value="critica">Crítica</option>
                        </select>
                      </div>
                      <div className="form-group">
                        <label htmlFor="estado">Estado</label>
                        <select
                          id="estado"
                          value={updateViewData.estado}
                          onChange={(e) => setUpdateViewData(prev => ({
                            ...prev,
                            estado: e.target.value
                          }))}
                        >
                          <option value="abierto">Abierto</option>
                          <option value="en_progreso">En progreso</option>
                          <option value="resuelto">Resuelto</option>
                          <option value="cerrado">Cerrado</option>
                        </select>
                      </div>
                      <div className="form-group">
                        <label htmlFor="categoria">Categoría</label>
                        <select
                          id="categoria"
                          value={updateViewData.categoria_id ?? ''}
                          onChange={(e) => setUpdateViewData(prev => ({
                            ...prev,
                            categoria_id: e.target.value ? Number(e.target.value) : null
                          }))}
                        >
                          <option value="">Sin categoría</option>
                          {categorias
                            .filter(cat => String(cat.departamento_id) === String(selectedTicket.departamento_id))
                            .map(cat => (
                              <option key={cat.id} value={cat.id}>{cat.nombre}</option>
                            ))}
                        </select>
                      </div>
                      <button type="submit" className="btn-primary" disabled={updatingView}>
                        {updatingView ? 'Actualizando...' : 'Guardar cambios'}
                      </button>
                    </form>
                  </div>
                )}
              </div>

              <div className="modal-right-panel">
                <div className="comment-section">
                  <div className="comment-section-header">
                    <h3>Comentarios</h3>
                  </div>

                  <div className="comment-thread">
                    {comments.length === 0 ? (
                      <div className="comment-empty">Aún no hay comentarios en este ticket.</div>
                    ) : (
                      comments.map((comment) => (
                        <div key={comment.id} className="comment-item">
                          <div className="comment-header">
                            <strong data-initial={(comment.usuario_autor_nombre || '?').trim().charAt(0).toUpperCase()}>
                              {comment.usuario_autor_nombre}
                            </strong>
                            <span>{new Date(comment.fecha).toLocaleString()}</span>
                          </div>
                          <div className="comment-body">
                            <p>{comment.comentario}</p>
                            {comment.url_evidencia && (
                              <a href={comment.url_evidencia} target="_blank" rel="noopener noreferrer" className="comment-file-link">
                                Ver archivo adjunto
                              </a>
                            )}
                          </div>
                        </div>
                      ))
                    )}
                  </div>

                  <form className="comment-form" onSubmit={handleSubmitComment}>
                    <div className="form-group">
                      <label htmlFor="comentario">Agregar comentario</label>
                      <div className="quick-replies" role="group" aria-label="Respuestas rápidas">
                        {RESPUESTAS_RAPIDAS.map((r) => (
                          <button
                            type="button"
                            key={r.titulo}
                            className="quick-reply-btn"
                            onClick={() => setCommentText((t) => (t ? `${t}
${r.texto}` : r.texto))}
                          >
                            {r.titulo}
                          </button>
                        ))}
                      </div>
                      <textarea
                        id="comentario"
                        value={commentText}
                        onChange={(e) => setCommentText(e.target.value)}
                        rows="3"
                        placeholder="Escribe tu comentario aquí..."
                        required
                      />
                    </div>
                    <div className="form-group">
                      <label htmlFor="commentFile">Adjuntar archivo o imagen (opcional)</label>
                      <input
                        id="commentFile"
                        type="file"
                        onChange={handleCommentFileChange}
                      />
                      {commentFile && <small style={{color:'#718096', marginTop: '4px'}}>{commentFile.name}</small>}
                    </div>
                    {commentError && <div className="comment-error">{commentError}</div>}
                    <div className="comment-send-row">
                      <button type="submit" className="comment-send-button" disabled={commentLoading}>
                        {commentLoading ? 'Enviando...' : <><FaPaperPlane /> Enviar</>}
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
