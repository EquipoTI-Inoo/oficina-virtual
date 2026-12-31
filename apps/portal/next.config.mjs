/** @type {import('next').NextConfig} */
const config = {
  // Sin definir (desarrollo y pruebas), la fecha de los datos de demo. El Dockerfile la deja vacía: manda la fecha real.
  env: { NEXT_PUBLIC_FECHA_FIJA: process.env.NEXT_PUBLIC_FECHA_FIJA ?? "2026-10-06" },
  output: "standalone",
  // Otra carpeta de compilación (p. ej. para correr las pruebas e2e sin pisar la de `npm run dev`).
  distDir: process.env.NEXT_DIST_DIR || ".next",
  reactStrictMode: true,
  poweredByHeader: false,
  // pg carga módulos nativos opcionales: se usa desde node_modules en lugar de empaquetarlo.
  // playwright-core: el navegador del taller web (fase 19) se carga en tiempo de ejecución.
  serverExternalPackages: ["pg", "playwright-core"],
  async headers() {
    return [
      {
        source: "/:ruta*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
          {
            key: "Content-Security-Policy",
            value: "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; font-src 'self' data: https:; connect-src 'self' https:; media-src 'self' blob: https:; frame-src 'self' https:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'",
          },
        ],
      },
      // El informe del taller web (PDF) se muestra dentro del visor de entregables del propio portal.
      {
        source: "/api/v1/publico/:token",
        headers: [
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Content-Security-Policy", value: "frame-ancestors 'self'" },
        ],
      },
    ];
  },
};
export default config;
