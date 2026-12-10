import { execFile, execSync } from "child_process";
import { existsSync } from "fs";
import path from "path";

// React Grab abre el fuente haciendo fetch a "/__open-in-editor?file=...&line=...".
// Ese endpoint era de Next clásico y Next 16 + Turbopack ya no lo sirve: sin este
// route, react-grab cae en su fallback (abre una pestaña con react-grab.com/open-file
// en el navegador en vez de saltar al archivo en el IDE). Este route lo repone y,
// además, decide a qué IDE saltar. Solo desarrollo: en producción responde 404.
export const dynamic = "force-dynamic";

const IDES = {
    idea: "/Applications/IntelliJ IDEA.app/Contents/MacOS/idea",
    webstorm: "/Applications/WebStorm.app/Contents/MacOS/webstorm",
};

// Si el dev server arrancó desde el terminal (o un Run Configuration) de un IDE,
// algún ancestro del proceso es ese IDE: se mira UNA vez y se cachea (el árbol de
// procesos no cambia mientras vive el dev server). undefined = sin mirar, null = sin señal.
let idePorAncestros;

function detectarIdePorAncestros() {
    if (idePorAncestros !== undefined) {
        return idePorAncestros;
    }
    try {
        let pid = process.pid;
        for (let i = 0; i < 20 && pid > 1; i++) {
            const salida = execSync(`ps -o ppid= -o command= -p ${pid}`, { encoding: "utf8", timeout: 2000 });
            const partes = salida.trim().split(/\s+/);
            const comando = partes.slice(1).join(" ");
            if (/IntelliJ IDEA\.app/.test(comando)) {
                idePorAncestros = "idea";
                return idePorAncestros;
            }
            if (/WebStorm\.app/.test(comando)) {
                idePorAncestros = "webstorm";
                return idePorAncestros;
            }
            pid = parseInt(partes[0], 10);
        }
    } catch (error) {
        // ps falló: se cae a la detección por IDEs corriendo.
    }
    idePorAncestros = null;
    return idePorAncestros;
}

function estaCorriendo(fragmento) {
    try {
        execSync(`pgrep -f "${fragmento}"`, { stdio: "ignore", timeout: 2000 });
        return true;
    } catch (error) {
        return false;
    }
}

// Orden de decisión: ?ide= → REACT_GRAB_IDE → ancestro del dev server → único IDE
// corriendo → IntelliJ (cuando hay varios abiertos o ninguno). Se puede fijar a mano
// con ?ide=webstorm en una llamada puntual o REACT_GRAB_IDE=webstorm al levantar el server.
function elegirIde(searchParams) {
    const pedido = searchParams.get("ide") || process.env.REACT_GRAB_IDE;
    if (pedido && IDES[pedido]) {
        return pedido;
    }
    const porAncestro = detectarIdePorAncestros();
    if (porAncestro) {
        return porAncestro;
    }
    const idea = estaCorriendo("IntelliJ IDEA\\.app");
    const webstorm = estaCorriendo("WebStorm\\.app");
    if (idea !== webstorm) {
        return idea ? "idea" : "webstorm";
    }
    return "idea";
}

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
    const ide = elegirIde(searchParams);

    execFile(IDES[ide], ["--line", linea, ruta], (error) => {
        if (error) {
            console.error(`[__open-in-editor] No se pudo abrir en ${ide}:`, error.message);
        }
    });

    return new Response(null, { status: 204 });
}
