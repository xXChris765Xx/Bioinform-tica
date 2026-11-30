# Despliegue de la API en InfinityFree

1. Crea una base de datos MySQL desde el panel de InfinityFree y anota el hostname, nombre de base, usuario y contraseña que muestra el panel.
2. Abre phpMyAdmin, selecciona esa base e importa `database/schema.sql` y después `database/seed.sql`.
3. Genera `infinityfree-api.zip` desde la raíz del proyecto con `powershell -ExecutionPolicy Bypass -File scripts/package-infinityfree-api.ps1`.
4. Extrae el ZIP y sube **su contenido** al directorio del dominio que aparece en la página Domains del panel (normalmente `htdocs`). No subas una carpeta `api/` anidada: `index.php` debe quedar directamente en la raíz para que funcione `/health`.
5. Crea un archivo `.env` junto a `index.php` con los datos reales del panel:

```dotenv
DB_HOST=HOST_MYSQL_DEL_PANEL
DB_PORT=3306
DB_NAME=NOMBRE_COMPLETO_DE_LA_BASE
DB_USER=USUARIO_MYSQL
DB_PASSWORD=CONTRASENA_MYSQL
API_ALLOWED_ORIGIN=
```

No uses las credenciales de XAMPP. El archivo local `api/.env` no está incluido en el ZIP.

6. Cuando el dominio tenga HTTPS, verifica `https://TU-DOMINIO/health`; debe responder `{"ok":true,"database":"MySQL conectado"}`.
7. Copia `.env.production.example` como `.env.production`, configura `VITE_API_BASE_URL=https://TU-DOMINIO/api`, compila y vuelve a generar `itch-html5.zip`.

La API ya devuelve CORS para los dominios `*.itch.zone` y `*.hwcdn.net`. InfinityFree informa que su plan gratuito puede bloquear llamadas a una API cuando el frontend está en otro hostname. Si sucede desde itch.io, el cliente cambia al modo demo; el historial de esas corridas queda local en el navegador y no se guarda en MySQL.
