# Reglas e invariantes — Oficina Virtual de Inoo (`portal.inoo.pe`)

- **Contrato primero:** todo cambio de API parte en `docs/arquitectura/openapi.yaml`, luego se regeneran los tipos (`apps/portal/src/api/tipos-api.ts`) y se implementa igual en `src/mock` y `src/servidor`.
- **Aislamiento RLS en Postgres:** toda consulta de usuario en `src/servidor/api.ts` corre dentro de `transaccion()` pasando por `comoUsuario(c, s)` (`SET LOCAL ROLE app_portal` + variables de sesión). Verificado con `tests/api/rol-app-rls.test.ts` bajo rol `NOSUPERUSER NOBYPASSRLS` (`portal_login`); las rutas previas al login/sistema fijan `comoUsuario(c, SERVICIO)`.
- **Escrituras a InooWork serializadas:** InooWork guarda cada proyecto como JSON completo (`PUT /api/projects/:id`). Toda mutación de lectura-modificación-escritura pasa por `conBloqueoProyecto(id, ...)` en `apps/portal/src/servidor/tableros.ts` para evitar *lost updates*.
- **Cero menciones de IA al cliente:** lo que genera Jarvis lo revisa y envía el equipo. Al cliente nunca llegan nombres internos de bots, prompts, costos de IA ni notas internas.
- **Migraciones numeradas:** en `database/migraciones/0001_...`..`0089_...`. Nunca editar una migración ya aplicada en producción; crear una nueva. En Hostinger, `infra/hostinger/iniciar-migraciones.sh` (LF) las aplica en orden al inicializar Postgres.
- **Bóveda y 2FA:** nunca guardar cuentas bancarias, billeteras ni Clave SOL en `Mi bóveda` (`RE_PROHIBIDO_BOVEDA`). El código TOTP usa `EntradaCodigo2FA` (6 casillas individuales + modo aparte para código de respaldo).
- **MCP y extensión `jarvis-chrome`:**
  - Toda herramienta en `src/servidor/mcp-remoto.ts` debe declarar explícitamente `annotations.readOnlyHint`.
  - Jarvis interno (`auth.ts`) solo actúa por `proponer_accion`.
  - `extensiones/jarvis-chrome/` (**v2.3.0**) usa `chrome.debugger` (CDP 1.3) con `detach` obligatorio en pausa/CAPTCHA/cierre, captura de subtítulos Meet/Zoom (`content-meetings.js`), backoff adaptativo (1.5 s → 8 s), notificaciones de permiso y `DOMINIOS_SIEMPRE_BLOQUEADOS` (SUNAT/bancos). Tras cambios en la extensión, subir `version` en `manifest.json` y correr `node scripts/empaquetar-extension.mjs` desde `apps/portal`.
- **Estado en URL / storage:** las vistas, filtros y conversaciones activas (`seccion-jarvis.tsx`, `tableros.tsx`, `soporte-equipo.tsx`) se sincronizan con la URL o `sessionStorage` para sobrevivir a F5 y compartir enlaces.
- **Estilos, accesibilidad y fluidez:** usar tokens de `src/estilos/portal.css` (sin hex sueltos fuera de marca), respetar `@media (prefers-reduced-motion: reduce)` en toda animación, `tabular-nums` en cifras/tablas, `min-height: 44px` en `pointer: coarse` y `text-wrap: balance` en títulos.
- **Comprobaciones antes de subir** (desde `apps/portal`, usando `npm.cmd` en Windows PowerShell): `npm run typecheck`, `npm run test:api`, `npm run build`.
