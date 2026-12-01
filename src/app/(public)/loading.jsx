import { PantallaCarga } from "@/components/ui/pantalla-anillos";
import LogoPublico from "./_reserva/LogoPublico";

export default function Loading() {
  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center gap-8 px-4">
      <LogoPublico enlace={false} />
      <PantallaCarga />
    </div>
  );
}