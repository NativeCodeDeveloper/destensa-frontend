import { execFile } from "child_process";
import { existsSync } from "fs";
import path from "path";

// React Grab abre el fuente haciendo fetch a "/__open-in-editor?file=...&line=...".
// Ese endpoint era de Next clásico y Next 16 + Turbopack ya no lo sirve: sin este
// route, react-grab cae en su fallback (abre una pestaña con react-grab.com/open-file
// en el navegador en vez de saltar al archivo en WebStorm). Este route lo repone.
// Solo desarrollo: en producción responde 404 y no lanza nada.
export const dynamic = "force-dynamic";

const WEBSTORM = "/Applications/WebStorm.app/Contents/MacOS/webstorm";

export async function GET(request) {
    if (process.env.NODE_ENV !== "development") {
        return new Response(null, { status: 404 });
    }

    const { searchParams } = new URL(request.url);
    const file = searchParams.get("file");
    if (!file) {
        return new Response(null, { status: 400 });
    }

    // react-grab manda rutas relativas a la raíz del repo (p. ej. "front/src/...")
    // pero el dev server corre dentro de front/. Se prueba tal cual y, si no
    // existe, quitando el primer segmento.
    const sinPrimerSegmento = file.replace(/^[^/]+\//, "");
    const candidatos = sinPrimerSegmento === file ? [file] : [file, sinPrimerSegmento];
    const ruta =
        candidatos.map((c) => path.resolve(process.cwd(), c)).find((r) => existsSync(r)) ||
        path.resolve(process.cwd(), file);

    // react-grab usa "line"/"column" o "line1"/"column1" según el endpoint que
    // cree estar hablando; el dev-overlay de Next usa "line".
    const linea = searchParams.get("line") ?? searchParams.get("line1") ?? "1";

    execFile(WEBSTORM, ["--line", linea, ruta], (error) => {
        if (error) {
            console.error("[__open-in-editor] No se pudo abrir en WebStorm:", error.message);
        }
    });

    return new Response(null, { status: 204 });
}
