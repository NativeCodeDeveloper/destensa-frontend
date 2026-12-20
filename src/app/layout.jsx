import "./globals.css";
import { AnimatedLayout } from "@/Componentes/AnimatedLayout";
import AgendaProvider from "@/ContextosGlobales/AgendaContext";
import OverlaySinConexion from "@/Componentes/OverlaySinConexion";
import CargaGlobal from "@/Componentes/CargaGlobal";
import localFont from "next/font/local";
import Script from "next/script";

// Versionadas con la aplicación: el build no depende de Google Fonts.
const geist = localFont({
  src: "./fonts/geist-latin-wght-normal.woff2",
  variable: "--font-geist",
  weight: "100 900",
  style: "normal",
  display: "swap",
});

const geistMono = localFont({
  src: "./fonts/geist-mono-latin-wght-normal.woff2",
  variable: "--font-geist-mono",
  weight: "100 900",
  style: "normal",
  display: "swap",
});

const inter = localFont({
  src: "./fonts/inter-latin-wght-normal.woff2",
  variable: "--font-inter",
  weight: "100 900",
  style: "normal",
  display: "swap",
});

const outfit = localFont({
  src: "./fonts/outfit-latin-wght-normal.woff2",
  variable: "--font-outfit",
  weight: "100 900",
  style: "normal",
  display: "swap",
});

const lora = localFont({
  src: [
    { path: "./fonts/lora-latin-wght-normal.woff2", weight: "400 700", style: "normal" },
    { path: "./fonts/lora-latin-wght-italic.woff2", weight: "400 700", style: "italic" },
  ],
  variable: "--font-lora",
  display: "swap",
});

export const metadataBase = new URL(process.env.NEXT_PUBLIC_SITE_URL || "https://agendaclinica.cl");
const metadataImage = "/Copia%20de%20logoagendaclinica.png";

export const metadata = {
  title: {
    default: "Agenda Clínica | Sistema de Agendamiento Médico Online",
    template: "%s | Agenda Clínica",
  },
  description:
    "Agenda tu hora médica de forma rápida y sencilla. Plataforma de agendamiento clínico online para profesionales de la salud. Reserva tu cita en segundos.",
  keywords: [
    "agenda clínica",
    "agendar hora médica",
    "reserva de hora online",
    "citas médicas online",
    "agendamiento clínico",
    "agenda profesional salud",
    "reservar cita médica",
    "sistema de agendamiento",
    "atención clínica",
    "agenda online médica",
    "hora médica online",
    "plataforma salud",
  ],
  authors: [{ name: "Agenda Clínica", url: metadataBase.href }],
  publisher: "Agenda Clínica",
  robots: {
    index: true,
    follow: true,
    "max-snippet": -1,
    "max-image-preview": "large",
    "max-video-preview": -1,
  },
  alternates: {
    canonical: metadataBase.href,
  },
  // Favicon/apple-touch-icon: se resuelven solos por convención de archivo
  // (src/app/icon.png, src/app/apple-icon.png, src/app/favicon.ico) — Next.js
  // genera los <link> correctos automáticamente, no hace falta declararlos acá.
  openGraph: {
    title: "Agenda Clínica | Sistema de Agendamiento Médico Online",
    description:
      "Agenda tu hora médica de forma rápida y sencilla. Plataforma de agendamiento clínico online para profesionales de la salud.",
    url: metadataBase.href,
    siteName: "Agenda Clínica",
    locale: "es_CL",
    type: "website",
    images: [
      {
        url: metadataImage,
        width: 1536,
        height: 1024,
        alt: "Agenda Clínica - Sistema de Agendamiento Médico Online",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Agenda Clínica | Agendamiento Médico Online",
    description: "Reserva tu hora médica en segundos. Plataforma de agendamiento clínico online.",
    images: [metadataImage],
  },
};

export default function RootLayout({ children }) {
    return (
        <html
            lang="es"
            className={`${geist.variable} ${geistMono.variable} ${inter.variable} ${outfit.variable} ${lora.variable}`}
        >
      <head>
        {process.env.NODE_ENV === "development" && (
          <Script
            src="//unpkg.com/react-grab/dist/index.global.js"
            crossOrigin="anonymous"
            strategy="beforeInteractive"
          />
        )}
        {process.env.NODE_ENV === "development" && (
          <Script id="react-grab-webstorm" strategy="afterInteractive">
            {`
              (function () {
                var intentos = 0;
                (function esperar() {
                  var api = window.__REACT_GRAB__;
                  if (!api || typeof api.registerPlugin !== 'function') {
                    if (++intentos > 200) return;
                    return setTimeout(esperar, 50);
                  }
                  if (api.getPlugins().indexOf('abrir-en-webstorm') !== -1) return;
                  // React Grab manda rutas relativas a la raíz del repo (front/src/...) y, en
                  // Next 16, su fetch a /__nextjs_launch-editor resuelve relativo a front/ y
                  // da 404: cae en la pestaña de fallback en vez de abrir WebStorm. Este hook
                  // intercepta el "abrir archivo" y lo manda al route propio del proyecto.
                  api.registerPlugin({
                    name: 'abrir-en-webstorm',
                    hooks: {
                      onOpenFile: function (filePath, lineNumber) {
                        try {
                          var params = new URLSearchParams();
                          params.set('file', filePath);
                          if (lineNumber) params.set('line', String(lineNumber));
                          params.set('column', '1');
                          fetch('/__open-in-editor?' + params.toString());
                          return true;
                        } catch (error) {
                          return false;
                        }
                      },
                    },
                  });
                })();
              })();
            `}
          </Script>
        )}
      </head>
        <body className="min-h-screen bg-white">
        <CargaGlobal />
        <AgendaProvider>
            <AnimatedLayout>
                {children}
            </AnimatedLayout>
        </AgendaProvider>

        {/* importante: Aviso de "sin conexión" global: vive fuera de AnimatedLayout para que
            no se remonte al navegar y pueda aparecer en cualquier ruta. */}
        <OverlaySinConexion />

        {process.env.NODE_ENV === "production" && (
            <Script
                id="registro-service-worker"
                strategy="afterInteractive"
            >
                {`
              if ('serviceWorker' in navigator) {
                navigator.serviceWorker
                  .register('/sw.js')
                  .catch(function(error) {
                    console.error(
                      'Error al registrar el Service Worker:',
                      error
                    );
                  });
              }
            `}
            </Script>
        )}
        {/* En desarrollo NO debe haber service worker: el registro de producción queda
            guardado en el navegador para el mismo origen (localhost:3000) y, como sw.js
            sirve /_next/static/ "cache first", entregaría JavaScript viejo aunque se
            recargue (Turbopack reutiliza los nombres de archivo en desarrollo). Aquí se da
            de baja cualquier registro y se borran sus cachés. */}
        {process.env.NODE_ENV !== "production" && (
            <Script id="baja-service-worker-desarrollo" strategy="afterInteractive">
                {`
              if ('serviceWorker' in navigator) {
                navigator.serviceWorker.getRegistrations().then(function (registros) {
                  if (!registros.length) return;
                  Promise.all(registros.map(function (r) { return r.unregister(); }))
                    .then(function () { return window.caches ? caches.keys() : []; })
                    .then(function (claves) { return Promise.all(claves.map(function (c) { return caches.delete(c); })); })
                    .then(function () {
                      console.info('[desarrollo] Service worker de producción dado de baja; recargando con el código actual.');
                      window.location.reload();
                    });
                });
              }
            `}
            </Script>
        )}
        </body>
        </html>
    );
}
