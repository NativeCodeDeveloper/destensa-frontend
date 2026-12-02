"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth, useClerk } from "@clerk/nextjs";
// Clerk v7 cambió useSignIn a una API nueva; la de signIn.create + setActive vive en /legacy.
import { useSignIn } from "@clerk/nextjs/legacy";
import { motion } from "framer-motion";
import NeuralBg from "@/components/NeuralBg";
import { PantallaCarga } from "@/components/ui/pantalla-anillos";

/* SF Pro en Apple, Inter/Helvetica en otros */
const SF = `-apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", "Helvetica Neue", "Inter", Arial, sans-serif`;
const BLOQUEO_ACCESO_RESTRINGIDO = "dashboard_acceso_restringido_denegado";

const fadeUp = {
  hidden:  { opacity: 0, y: 14 },
  visible: (i = 0) => ({
    opacity: 1, y: 0,
    transition: { delay: i * 0.06, duration: 0.5, ease: [0.22, 1, 0.36, 1] },
  }),
};

export default function Page() {
  const router = useRouter();
  const { isLoaded: isAuthLoaded, isSignedIn } = useAuth();
  const { signOut } = useClerk();
  const { isLoaded, signIn, setActive } = useSignIn();
  const accesoNoAutorizado = typeof window !== "undefined" && new URLSearchParams(window.location.search).get("unauthorized") === "1";

  const [username,   setUsername]   = useState("");
  const [password,   setPassword]   = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [showPass,   setShowPass]   = useState(false);
  const [error,      setError]      = useState("");

  useEffect(() => {
    if (!isAuthLoaded || !isSignedIn) return;

    if (accesoNoAutorizado) {
      window.sessionStorage.setItem(BLOQUEO_ACCESO_RESTRINGIDO, "1");
      void signOut().finally(() => window.location.replace("/sign-in"));
      return;
    }

    router.replace("/dashboard");
  }, [accesoNoAutorizado, isAuthLoaded, isSignedIn, router, signOut]);

  if (!isLoaded || !isAuthLoaded || isSignedIn) {
    return <PantallaCarga />;
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const res = await signIn.create({
        strategy: "password",
        identifier: username.trim(),
        password,
      });

      if (res.status === "complete") {
        window.sessionStorage.removeItem(BLOQUEO_ACCESO_RESTRINGIDO);
        await setActive({ session: res.createdSessionId });
        router.push("/dashboard");
      } else {
        setError("No pudimos completar el inicio de sesión. Revisa que el usuario tenga contraseña habilitada en Clerk.");
      }
    } catch (err) {
      setError(err?.errors?.[0]?.message || "No pudimos iniciar sesión. Revisa tus datos e inténtalo nuevamente.");
    } finally {
      setSubmitting(false);
    }
  }


  return (
    <div className="relative min-h-dvh bg-white">
      {submitting && <PantallaCarga />}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(50% 45% at 12% 100%, rgba(59,70,255,0.28), rgba(59,70,255,0) 72%), " +
            "radial-gradient(58% 48% at 50% 112%, rgba(192,38,211,0.32), rgba(192,38,211,0) 72%), " +
            "radial-gradient(50% 45% at 88% 100%, rgba(49,46,180,0.26), rgba(49,46,180,0) 72%), " +
            "radial-gradient(45% 38% at 15% 0%, rgba(59,70,255,0.16), rgba(59,70,255,0) 70%), " +
            "radial-gradient(50% 40% at 50% -8%, rgba(192,38,211,0.18), rgba(192,38,211,0) 70%), " +
            "radial-gradient(45% 38% at 85% 0%, rgba(49,46,180,0.14), rgba(49,46,180,0) 70%)",
        }}
      />
      <NeuralBg hue={220} saturation={0.8} chroma={0.6} />
      <div style={{ fontFamily: SF }} className="relative z-10 flex min-h-dvh flex-col px-4 py-6 sm:px-6 lg:px-8">

        {/* ── Contenido principal ── */}
        <div className="flex flex-1 items-center justify-center">
          <motion.div variants={fadeUp} initial="hidden" animate="visible" custom={1}
            className="w-full max-w-[360px] rounded-[2rem] border border-white/60 bg-white/30 p-7 shadow-[0_20px_60px_rgba(15,23,42,0.10)]"
            style={{ backdropFilter: "blur(22px)", WebkitBackdropFilter: "blur(22px)" }}>

            <div className="mb-8 flex justify-center">
              <img src="/1.png" alt="NativeCode" className="h-auto w-48 object-contain" />
            </div>

            <h2 className="text-[19px] font-semibold tracking-tight text-slate-900">
              Iniciar sesión
            </h2>
            <p className="mt-1 text-[13px] text-slate-500">
              Accede a tu panel de administración clínica.
            </p>

            <form onSubmit={handleSubmit} className="mt-8 space-y-4">
              <div className="space-y-1.5">
                <label className="text-[13px] font-medium text-slate-700" htmlFor="username">
                  Nombre de usuario
                </label>
                <input
                  id="username" type="text" autoComplete="username" required
                  value={username} onChange={(e) => setUsername(e.target.value)}
                  placeholder="soporte"
                  className="h-11 w-full rounded-lg border border-slate-200 bg-white/40 px-3.5 text-[14px] text-slate-900 placeholder:text-slate-300 outline-none transition-colors focus:border-slate-400"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-[13px] font-medium text-slate-700" htmlFor="password">
                  Contraseña
                </label>
                <div className="relative">
                  <input
                    id="password" type={showPass ? "text" : "password"} required
                    value={password} onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="h-11 w-full rounded-lg border border-slate-200 bg-white/40 px-3.5 pr-10 text-[14px] text-slate-900 placeholder:text-slate-300 outline-none transition-colors focus:border-slate-400"
                  />
                  <button type="button" tabIndex={-1}
                    onClick={() => setShowPass((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600">
                    {showPass ? (
                      <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21"/>
                      </svg>
                    ) : (
                      <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"/>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"/>
                      </svg>
                    )}
                  </button>
                </div>
              </div>

              {error && (
                <p className="text-[13px] text-rose-500">{error}</p>
              )}

              <button type="submit" disabled={submitting}
                className="h-11 w-full rounded-lg bg-slate-900 text-[14px] font-medium text-white transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40">
                {submitting ? "Ingresando..." : "Ingresar"}
              </button>
            </form>

            <p className="mt-8 text-center text-[12px] text-slate-400">
              ¿Sin acceso? Contacta al administrador.
            </p>

          </motion.div>
        </div>

        <div className="mx-auto mt-6 flex w-full max-w-6xl items-center justify-center pb-2">
          <img src="/nc2.png" alt="NativeCode" className="h-20 w-auto object-contain" />
        </div>

      </div>
    </div>
  );
}
