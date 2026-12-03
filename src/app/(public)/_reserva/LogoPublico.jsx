import Link from "next/link";
import Image from "next/image";

/** Logo de la clínica en el flujo público de reservas (`/public/logo.png`). */
export default function LogoPublico({ className = "", enlace = true }) {
    const img = (
        <Image
            src="/logo.png"
            alt="Agenda Clínica"
            width={240}
            height={64}
            className="h-14 w-auto object-contain sm:h-16"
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