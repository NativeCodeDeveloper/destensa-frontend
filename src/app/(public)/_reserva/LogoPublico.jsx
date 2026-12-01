import Link from "next/link";
import Image from "next/image";

/** Logo de la clínica en el flujo público de reservas (`/public/logo.png`). */
export default function LogoPublico({ className = "", enlace = true }) {
    const img = (
        <Image
            src="/logo.png"
            alt="Agenda Clínica"
            width={180}
            height={48}
            className="h-10 w-auto object-contain sm:h-12"
            priority
        />
    );

    if (!enlace) {
        return <div className={`inline-flex items-center ${className}`}>{img}</div>;
    }

    return (
        <Link href="/" className={`inline-flex items-center ${className}`} aria-label="Ir al inicio de reservas">
            {img}
        </Link>
    );
}