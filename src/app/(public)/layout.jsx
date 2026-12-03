import ToasterClient from "@/Componentes/ToasterClient";
import WhatsAppFloatButton from "@/Componentes/WhatsAppFloatButton";
import CarritoProvider from "@/ContextosGlobales/CarritoContext";
import ObjetoPagarProvider from "@/ContextosGlobales/ObjetoPagarContext";
import ReservaPublicaProvider from "@/ContextosGlobales/ReservaPublicaContext";
import LogoPublico from "@/app/(public)/_reserva/LogoPublico";

export default function PublicLayout({ children }) {
  return (
    <CarritoProvider>
      <ObjetoPagarProvider>
        <ReservaPublicaProvider>
        <link rel="preload" as="image" href="/logo.png" fetchPriority="high" />
        <link rel="preload" as="image" href="/bg-hero-v17.webp" fetchPriority="high" />
        <div className="group relative min-h-screen bg-slate-50 text-slate-900 font-system-apple">
          <div/>
          <ToasterClient />

          <header className="sticky top-0 z-20 border-b border-slate-200/80 bg-white/95 backdrop-blur-sm">
            {/* Header más alto para que el logo crezca sin pegarse a los bordes. */}
            <div className="mx-auto flex h-16 max-w-5xl items-center px-4 sm:h-20">
              <LogoPublico />
            </div>
          </header>

          <main className="relative z-10">{children}</main>

          <WhatsAppFloatButton />
        </div>
        </ReservaPublicaProvider>
      </ObjetoPagarProvider>
    </CarritoProvider>
  );
}
