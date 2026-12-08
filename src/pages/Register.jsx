import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AiOutlineEye, AiOutlineEyeInvisible, AiOutlineCheckCircle, AiOutlineCloseCircle } from 'react-icons/ai';
import { useAuth } from '../hooks/useAuth';
import api from '../services/api';
import { validateEmail, getPasswordRequirements } from '../utils/loginValidators';
import '../styles/Login.css';

export default function Register() {
  const navigate = useNavigate();
  const { login } = useAuth();
  const [form, setForm] = useState({ name: '', email: '', telefono: '', password: '', confirm: '' });
  const [showPassword, setShowPassword] = useState(false);
  const [tocado, setTocado] = useState({});
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');

  const cambiar = (campo) => (e) => {
    setForm((f) => ({ ...f, [campo]: e.target.value }));
    setError('');
  };
  const tocar = (campo) => () => setTocado((t) => ({ ...t, [campo]: true }));

  const reglas = getPasswordRequirements(form.password);
  const claveValida = reglas.minLength && reglas.hasNumber && reglas.hasSpecial && reglas.noEmoji;

  // Validación en vivo: cada campo devuelve su mensaje o ''
  const errores = {
    name: form.name.trim().length < 3 ? 'Escribe tu nombre completo (mínimo 3 letras)' : '',
    email: !validateEmail(form.email) ? 'Escribe un correo válido, por ejemplo usuario@empresa.com' : '',
    telefono: form.telefono && !/^[0-9+\s-]{7,15}$/.test(form.telefono) ? 'Teléfono no válido (7 a 15 dígitos)' : '',
    password: !claveValida ? 'La contraseña no cumple los requisitos' : '',
    confirm: form.confirm !== form.password ? 'Las contraseñas no coinciden' : '',
  };
  const formularioValido = Object.values(errores).every((m) => !m);
  const mostrar = (campo) => (tocado[campo] && errores[campo] ? errores[campo] : '');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setTocado({ name: true, email: true, telefono: true, password: true, confirm: true });
    if (!formularioValido) return;

    setIsLoading(true);
    setError('');
    try {
      const { data } = await api.post('/auth/register', {
        name: form.name.trim(),
        email: form.email.trim(),
        password: form.password,
        telefono: form.telefono.trim(),
      });
      if (data.success) {
        login(data.access_token, data.user, false);
        navigate('/home');
      } else {
        setError(data.message || 'No se pudo crear la cuenta');
      }
    } catch (err) {
      setError(err.response?.data?.message || 'No se pudo crear la cuenta. Revisa tu conexión e intenta de nuevo.');
    } finally {
      setIsLoading(false);
    }
  };

  const Regla = ({ ok, texto }) => (
    <li className={ok ? 'rule-ok' : 'rule-pending'}>
      {ok ? <AiOutlineCheckCircle aria-hidden="true" /> : <AiOutlineCloseCircle aria-hidden="true" />} {texto}
    </li>
  );

  return (
    <div className="login-container">
      <div className="login-wrapper register-wrapper">
        <div className="login-left">
          <div className="login-card">
            <div className="login-header">
              <div className="logo">
                <span className="logo-text">Gestix</span>
              </div>
              <p className="subtitle">CREAR CUENTA</p>
            </div>

            <form onSubmit={handleSubmit} className="login-form" noValidate>
              {error && <div className="error-message" role="alert">{error}</div>}

              <div className="form-group">
                <label htmlFor="reg-name">Nombre completo</label>
                <div className="input-wrapper">
                  <input id="reg-name" type="text" autoComplete="name" value={form.name}
                    onChange={cambiar('name')} onBlur={tocar('name')} placeholder="Ana Pérez" />
                </div>
                {mostrar('name') && <span className="field-error">{mostrar('name')}</span>}
              </div>

              <div className="form-group">
                <label htmlFor="reg-email">Correo electrónico</label>
                <div className="input-wrapper">
                  <input id="reg-email" type="email" autoComplete="email" value={form.email}
                    onChange={cambiar('email')} onBlur={tocar('email')} placeholder="usuario@empresa.com" />
                </div>
                {mostrar('email') && <span className="field-error">{mostrar('email')}</span>}
              </div>

              <div className="form-group">
                <label htmlFor="reg-tel">Teléfono (opcional)</label>
                <div className="input-wrapper">
                  <input id="reg-tel" type="tel" autoComplete="tel" value={form.telefono}
                    onChange={cambiar('telefono')} onBlur={tocar('telefono')} placeholder="3312345678" />
                </div>
                {mostrar('telefono') && <span className="field-error">{mostrar('telefono')}</span>}
              </div>

              <div className="form-group">
                <label htmlFor="reg-pass">Contraseña</label>
                <div className="input-wrapper">
                  <input id="reg-pass" type={showPassword ? 'text' : 'password'} autoComplete="new-password"
                    value={form.password} onChange={cambiar('password')} onBlur={tocar('password')} />
                  <button type="button" className="eye-toggle" onClick={() => setShowPassword(!showPassword)}
                    aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}>
                    {showPassword ? <AiOutlineEyeInvisible /> : <AiOutlineEye />}
                  </button>
                </div>
                <ul className="password-rules" aria-live="polite">
                  <Regla ok={reglas.minLength} texto="Mínimo 8 caracteres" />
                  <Regla ok={reglas.hasNumber} texto="Al menos un número" />
                  <Regla ok={reglas.hasSpecial} texto="Al menos un carácter especial (!@#$%)" />
                  <Regla ok={reglas.noEmoji && form.password.length > 0} texto="Sin emojis" />
                </ul>
              </div>

              <div className="form-group">
                <label htmlFor="reg-confirm">Confirmar contraseña</label>
                <div className="input-wrapper">
                  <input id="reg-confirm" type={showPassword ? 'text' : 'password'} autoComplete="new-password"
                    value={form.confirm} onChange={cambiar('confirm')} onBlur={tocar('confirm')} />
                </div>
                {mostrar('confirm') && <span className="field-error">{mostrar('confirm')}</span>}
              </div>

              <button type="submit" className={`submit-btn ${isLoading ? 'loading' : ''}`} disabled={isLoading}>
                {isLoading ? 'Creando cuenta...' : 'Crear cuenta'}
              </button>
              <p className="register-note">
                Tu cuenta se crea sin permisos. Un administrador debe asignártelos para que puedas crear y ver tickets.
              </p>
            </form>

            <div className="login-footer">
              <p>
                ¿Ya tienes cuenta?{' '}
                <a href="/login" className="recovery-link"
                  onClick={(e) => { e.preventDefault(); navigate('/login'); }}>
                  Iniciar sesión
                </a>
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
