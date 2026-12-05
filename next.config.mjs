/** @type {import('next').NextConfig} */

import { xrayPlugin } from '@stinsky/xray/plugin';

const nextConfig = {

    turbopack: {
        rules: xrayPlugin({
            bundler: 'turbopack',
            editor: 'webstorm',
        }),
    },

    images: {
        remotePatterns: [
            {
                protocol: "https",
                hostname: "imagedelivery.net",
            },
        ],
    },

    // React Grab abre el fuente hablando con "/__open-in-editor", pero App Router
    // no permite carpetas de ruta que empiecen con "_" (private folder), así que
    // el route vive en /dev-abrir-editor y este rewrite repone la URL que espera.
    // Solo en desarrollo.
    async rewrites() {
        if (process.env.NODE_ENV !== "development") {
            return [];
        }
        return [
            {
                source: "/__open-in-editor",
                destination: "/dev-abrir-editor",
            },
        ];
    },

    async headers() {
        return [
            {
                source: "/(.*)",
                headers: [
                    { key: "X-Content-Type-Options", value: "nosniff" },
                    { key: "X-Frame-Options", value: "SAMEORIGIN" },
                    { key: "X-XSS-Protection", value: "1; mode=block" },
                    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
                    { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
                ],
            },
            {
                source: "/telemedicina/:path*",
                headers: [
                    { key: "Permissions-Policy", value: "camera=(self), microphone=(self), geolocation=()" },
                    // El enlace del paciente lleva la invitación en la URL: que no viaje a otros
                    // sitios ni quede indexado.
                    { key: "Referrer-Policy", value: "no-referrer" },
                    { key: "X-Robots-Tag", value: "noindex, nofollow" },
                ],
            },
            {
                source: "/dashboard/telemedicina/:path*",
                headers: [
                    { key: "Permissions-Policy", value: "camera=(self), microphone=(self), geolocation=()" },
                ],
            },
            {
                source: "/dashboard/periodontogramaPaciente",
                headers: [
                    { key: "Permissions-Policy", value: "camera=(), microphone=(self), geolocation=()" },
                ],
            },
        ];
    },
};

export default nextConfig;