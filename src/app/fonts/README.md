# Fuentes locales

El layout usa `next/font/local` para no depender de las respuestas de Google Fonts
durante el build. Se conservan las familias y variables CSS existentes, incluidos
los pesos variables y la cursiva de Lora.

Los archivos WOFF2 del subconjunto latino se obtuvieron sin modificaciones de
estos paquetes de Fontsource (versión 5.3.0):

- `@fontsource-variable/geist`
- `@fontsource-variable/geist-mono`
- `@fontsource-variable/inter`
- `@fontsource-variable/outfit`
- `@fontsource-variable/lora`

Cada familia incluye su licencia SIL Open Font License en el archivo `*-OFL.txt`.
No hace falta instalar estos paquetes para compilar: los archivos se versionan
junto con la aplicación.
