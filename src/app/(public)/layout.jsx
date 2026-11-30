import Navbar from "@/Componentes/Navbar";
import FooterPremiumMedico from "@/Componentes/Footer";
import ToasterClient from "@/Componentes/ToasterClient";
import WhatsAppFloatButton from "@/Componentes/WhatsAppFloatButton";
import CarritoProvider from "@/ContextosGlobales/CarritoContext";
import ObjetoPagarProvider from "@/ContextosGlobales/ObjetoPagarContext";
import ReservaPublicaProvider from "@/ContextosGlobales/ReservaPublicaContext";

export default function PublicLayout({ children }) {
  return (
    <CarritoProvider>
      <ObjetoPagarProvider>
        <ReservaPublicaProvider>
        <link rel="preload" as="image" href="/bg-hero-v17.webp" fetchPriority="high" />
        <div className="group relative min-h-screen bg-slate-50 text-slate-900 font-system-apple">
          <div/>
          <ToasterClient />

          <main className="relative z-10 pt-24 md:pt-0.5">{children}</main>

          <WhatsAppFloatButton />
        </div>
        </ReservaPublicaProvider>
      </ObjetoPagarProvider>
    </CarritoProvider>
  );
}
