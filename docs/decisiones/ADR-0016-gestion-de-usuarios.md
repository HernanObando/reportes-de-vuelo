# ADR-0016: Gestión de usuarios desde la app y recuperación de contraseña

- **Estado:** Propuesta / pospuesta (decisión de Darío, 2026-12-08). Se retoma antes de publicar con usuarios
  reales.
- **Fecha:** 2026-12-08
- **Fase:** 9.1 — Usuarios desde la app y "Olvidé mi contraseña"
- **Código:** ninguno. No se escribió código ni se cambió la base.
- **Relacionados:** [ADR-0002](ADR-0002-base-de-datos.md) (usuarios, roles, RLS y P15),
  [ADR-0005](ADR-0005-patron-pantallas.md) (patrón de pantallas)

## Contexto

Hoy los usuarios se crean en el panel de Supabase (Authentication → Users). Un trigger crea el perfil sin rol
y el rol y el tripulante se asignan aparte. El registro público está desactivado (P15). Mientras esta fase
esté pospuesta, se sigue así.

La Fase 9.1 pide:

- Configuración → Usuarios, solo admin: lista (correo, nombre, rol, tripulante, estado, último ingreso),
  crear, cambiar rol o tripulante, desactivar y reactivar (sin borrar) y reenviar la invitación.
- Que el admin no pueda quitarse su rol ni desactivarse, y que siempre quede un admin activo.
- "Olvidé mi contraseña" y una pantalla para fijar la contraseña, también al aceptar la invitación.
- La clave secreta nunca en el frontend ni en el repositorio.

### Límites del correo en el plan Free

Según [la documentación de SMTP de Supabase](https://supabase.com/docs/guides/auth/auth-smtp), el servicio
de correo incluido:

- solo entrega a direcciones del equipo del proyecto; a las demás responde "Email address not authorized";
- envía máximo 2 correos por hora;
- no es para producción.

Con SMTP propio, el límite inicial es de 30 correos por hora y se puede ajustar. Por lo tanto, sin SMTP
propio no se puede invitar a los pilotos por correo, ni ellos pueden recuperar su contraseña por correo.

## Diseño propuesto

### 1. Invitación con enlace para copiar

La app genera el enlace sin enviar correo y el admin se lo manda a la persona (por ejemplo, por WhatsApp).
La persona fija su propia contraseña.

- La Edge Function usa `auth.admin.generateLink` (tipos `invite` y `recovery`) y devuelve `hashed_token`.
- El frontend arma el enlace hacia una pantalla de la propia app. La pantalla muestra un botón, y solo al
  pulsarlo se llama a `verifyOtp({ token_hash, type })`. Así una vista previa del enlace o el antivirus del
  correo no lo gastan.
- El enlace sirve una vez. "Reenviar invitación" es "Generar enlace nuevo".
- Riesgo aceptado en la propuesta: quien tenga el enlace puede fijar la contraseña, incluido el admin.

Alternativas descartadas:

| Alternativa         | Por qué no                                                        |
| ------------------- | ----------------------------------------------------------------- |
| SMTP propio ya      | Exige elegir proveedor y remitente; la fase pedía no configurarlo |
| Contraseña temporal | El admin conocería las contraseñas                                |

### 2. Edge Function `usuarios`

- Es la única que usa la clave secreta, y solo para las operaciones de Auth.
- Valida que quien llama tiene sesión y que su perfil es `admin` y está activo.
- Escribe en `perfiles` con el cliente del usuario que llama, sujeto a RLS. `service_role` no tiene permisos
  sobre las tablas (esquema inicial) y así no hay que dárselos.
- Estructura documentada: `withSupabase({ auth: 'user' }, …)` del paquete `@supabase/server`, con
  `ctx.supabase` (RLS) y `ctx.supabaseAdmin` ([autenticación en funciones](https://supabase.com/docs/guides/functions/auth)).
- Secretos: ninguno propio. Supabase entrega `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEYS` y
  `SUPABASE_SECRET_KEYS` ([secretos](https://supabase.com/docs/guides/functions/secrets)).
- Despliegue: `npx supabase functions deploy usuarios`. Según la
  [guía rápida](https://supabase.com/docs/guides/functions/quickstart), sin Docker la CLI despliega por la API
  (opción `--use-api`).
- Antes de desplegar se le muestra el código a Darío y se espera su aprobación.

### 3. Protecciones en la base

Una migración (con aprobación) que impida, aunque se llame a la API directamente:

- que un admin se quite su propio rol de admin o se desactive;
- que la app quede sin ningún admin activo.

Hoy la política `perfiles_update_admin` permite al admin cambiar cualquier perfil, así que validarlo solo en
la pantalla no basta.

### 4. Desactivar y reactivar

- Desactivar: `perfiles.activo = false` (RLS corta el acceso a los datos) y bloqueo del inicio de sesión con
  `auth.admin.updateUserById(id, { ban_duration })`.
- Reactivar: `activo = true` y `ban_duration: 'none'`.
- No se borran usuarios.

### 5. Pantallas

- Configuración → Usuarios (solo admin), con el patrón de ADR-0005.
- El nombre se toma del tripulante vinculado; para director y admin hay un campo.
- "Olvidé mi contraseña" en el inicio de sesión, con `resetPasswordForEmail`. Muestra siempre el mismo
  mensaje, exista o no el correo, también si Supabase responde "no autorizado" o límite de envíos. Solo se
  distingue la falta de conexión.
- Pantalla para fijar la contraseña, con `updateUser({ password })`.
- Hasta que haya SMTP propio, "Olvidé mi contraseña" solo llega a correos del equipo. A los demás el admin
  les genera un enlace desde Usuarios.

### 6. Contraseñas y vigencia de los enlaces

- Mínimo 10 caracteres, con letras y números. Se configura en el panel de Supabase y se valida también en el
  formulario ([seguridad de contraseñas](https://supabase.com/docs/guides/auth/password-security)).
- La protección contra contraseñas filtradas es solo del plan Pro.
- Vigencia de los enlaces: **24 horas** (86.400 s; por defecto es 1 hora). Se cambia en Authentication →
  Sign In / Providers → Email → Email OTP expiration. La
  [documentación](https://supabase.com/docs/guides/auth/auth-email-passwordless) recomienda no pasar de ese
  valor y dice que el ajuste vale también para los enlaces de invitación y de recuperación.

### 7. Pruebas previstas

- Componentes con Supabase simulado.
- Permisos y protecciones contra la base real, con aprobación y deshaciendo todo.
- E2E con un usuario propio que se crea y se borra al final (`npx supabase db query --remote`, limitado al
  correo de prueba, sin clave secreta en archivos). Nunca se tocan los 3 usuarios de prueba de Darío.
- Guion manual actualizado.

## Condición antes de publicar (Fase 9.4)

**Configurar un SMTP propio antes de la Fase 9.4.** Falta que Darío y Duvan elijan proveedor y remitente.

## Por verificar al retomar

No se pudo confirmar en la documentación o depende del proyecto:

- Si la vigencia configurada aplica también a los enlaces de `generateLink`.
- Qué hace `generateLink` de tipo `invite` con un usuario ya invitado o ya confirmado.
- Que `withSupabase` valide las sesiones de este proyecto (depende de sus claves de firma).
- El efecto de la nueva regla de contraseña en los usuarios que ya existen.
- Las URL de redirección para el correo de recuperación (Authentication → URL Configuration): las locales y
  la dirección pública de la Fase 9.4.
- Los límites de la documentación citada, que pueden haber cambiado.
