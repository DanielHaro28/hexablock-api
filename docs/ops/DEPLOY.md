# DEPLOY — Checklist de despliegue y operación en EC2 (`hexablock-api`)

| Campo | Valor |
|---|---|
| Estado | **Vigente** (implementado en W-01 a W-06 y TEC-10) |
| Fecha | 2026-12-03 |
| Repositorio | `hexablock-api` (`docs/ops/DEPLOY.md`) |
| Relacionados | [ADR-001 — Stack tecnológico](../adr/ADR-001-tech-stack.md) §2.3 · [ARQ-01-API-GENERAL](../architecture/ARQ-01-API-GENERAL.md) §7 · [SECURITY-BASELINE](../security/SECURITY-BASELINE.md) §4 (`SEC-WEB-01`, `SEC-WEB-03`, `SEC-WEB-04`, `SEC-WEB-08`) · [DECISIONES](../DECISIONES.md) (`D-61`, `D-108`, `D-117` a `D-122`) · `ops/docker-compose.yml` · `ops/Caddyfile` · `ops/deploy.sh` · `.github/workflows/deploy.yml` · `.github/workflows/health-check.yml` |
| Verificación | Checklist de verificación de **`SEC-WEB-01`** (`SECURITY-BASELINE.md` §4) |

---

## 1. Arquitectura de producción y supuestos

El backend corre en una única instancia **EC2 `t3.small`** en **AWS `us-east-2` (Ohio)**, bajo la cuenta en plan Free **sin activar *advanced features*** (D-108, W-01). El tráfico público entra únicamente por HTTPS a través de **Caddy** (`hexablock.duckdns.org`), que hace de *reverse proxy* hacia el contenedor de la API y gestiona el certificado TLS automático con Let's Encrypt (`ADR-001` §2.3, `SEC-WEB-04`).

| Componente | Configuración en producción | Referencia |
|---|---|---|
| Cuenta AWS y costos | Plan Free sin *advanced features*; AWS Budgets con alertas al 50 % y 80 % de créditos | D-108, W-01 |
| DNS | Subdominio `hexablock.duckdns.org` apuntando a la IP elástica (solo registro `A`, sin `AAAA`) | W-02 |
| Instancia EC2 | `t3.small` (2 vCPU, 2 GiB RAM, `x86_64`), créditos `standard`, disco 20 GiB `gp3`, IP elástica fija, *termination protection* activa | D-117, D-119, W-03 |
| Sistema operativo | Ubuntu Server 24.04 LTS (`x86_64`), `Prompt=never` en `release-upgrades` | D-120, W-04 |
| Acceso administrativo | Únicamente por **EC2 Instance Connect**; sin `.pem` local ni perfil IAM | D-118, `SEC-WEB-01`, A-02 |
| Usuario de despliegue | Usuario `deploy` (fuera del grupo `docker`) con clave `hexablock-deploy` restringida a `/opt/hexablock/deploy.sh` | D-121, `SEC-WEB-01` |
| Contenedores (`/opt/hexablock`) | `caddy:2.11.9-alpine` (`80`/`443`, `128m`) → `api` (`3000` interno, `512m`) → `postgres:18.7-alpine` (`5432` interno, `512m`), todos con `restart: unless-stopped` | `ops/docker-compose.yml`, `README.md` |
| Despliegue y monitoreo | GitHub Actions desde `main` (Environment `production`) + chequeo horario `GET https://hexablock.duckdns.org/health` | TEC-10, RF-92, RNF-32, RNF-36 |

> [!IMPORTANT]
> **Separación estricta de credenciales (`SEC-AGT-03`, A-02):** nadie despliega desde su computadora ni guarda la clave privada `hexablock-deploy` o credenciales de escritura de AWS en máquinas de desarrollo. Todo despliegue ocurre por GitHub Actions al integrar en `main` o mediante `workflow_dispatch`.

---

## 2. Checklist de despliegue y endurecimiento (`SEC-WEB-01`)

Esta lista es la evidencia verificable de **`SEC-WEB-01`** (`SECURITY-BASELINE.md` §4). Debe cumplirse completa en la instancia y en GitHub antes de dar por válido el entorno de producción.

### 2.1 Cuenta AWS, DNS e instancia (`W-01`, `W-02`, `W-03`)

- [ ] **Plan Free y presupuesto (`W-01`, D-108):** la cuenta AWS sigue en plan Free sin *advanced features* activadas y con alertas de AWS Budgets al 50 % y 80 % de los créditos.
- [ ] **DNS solo IPv4 (`W-02`):** `hexablock.duckdns.org` resuelve a la IP elástica de la instancia con registro `A` y sin registro `AAAA` (para que Caddy valide el certificado Let's Encrypt por IPv4):
  ```bash
  dig +short A hexablock.duckdns.org
  dig +short AAAA hexablock.duckdns.org   # debe devolver vacío
  dig +short @1.1.1.1 A hexablock.duckdns.org
  ```
- [ ] **Instancia EC2 (`W-03`, D-117, D-119):** tipo `t3.small` en `us-east-2`, créditos de CPU `standard`, disco 20 GiB `gp3`, IP elástica asociada, *termination protection* activada y monitoreo detallado desactivado.
- [ ] **Sistema operativo fijo en LTS (`W-04`, D-120):** Ubuntu Server 24.04 LTS (`x86_64`) con `Prompt=never` en `/etc/update-manager/release-upgrades` para evitar el salto a 26.04.
- [ ] **IMDSv2 obligatorio y sin rol IAM (`SEC-WEB-01`, D-118):** metadatos de la instancia configurados como *V2 only* (`HttpTokens: required`) y **sin perfil/rol IAM** asociado.
- [ ] **Security Group (`SEC-WEB-01`):** entrada abierta únicamente en los puertos `80` (HTTP, redirección/ACME de Caddy), `443` (HTTPS) y `22` (SSH solo con clave); puerto `5432` (PostgreSQL) cerrado hacia el exterior.
- [ ] **Memoria de intercambio (`ADR-001` §5):** archivo *swap* de 1 GiB activo como margen sobre los 2 GiB de RAM (`swapon --show`), complementado con los `mem_limit` de `ops/docker-compose.yml`.

### 2.2 Sistema operativo, SSH y actualizaciones (`W-04`)

- [ ] **Sistema actualizado:** `sudo apt-get update && sudo apt-get full-upgrade` aplicado al día.
- [ ] **SSH solo con clave y sin `root` (`SEC-WEB-01`):** `PasswordAuthentication no` y `PermitRootLogin no` efectivos en `sshd`:
  ```bash
  sudo sshd -t
  sudo sshd -T | grep -E '^(passwordauthentication|permitrootlogin) '
  ```
- [ ] **Confirmación sin pérdida de acceso:** al modificar la configuración de SSH, se validó con `sudo sshd -t` y se abrió una **segunda sesión de EC2 Instance Connect** antes de cerrar la primera.
  > **Nota:** `sshd -T` muestra `authorizedkeyscommand none` porque EC2 Instance Connect inyecta esa opción al arrancar el servicio; el acceso administrativo se verifica abriendo esa segunda sesión.
- [ ] **Actualizaciones automáticas de seguridad (`W-04`, D-120):** `unattended-upgrades` activo y con temporizadores habilitados (`/etc/apt/apt.conf.d/20auto-upgrades`, `systemctl is-active unattended-upgrades`, `systemctl list-timers apt-daily*`).
- [ ] **Docker y Compose:** Docker Engine y el plugin `docker compose` instalados y en ejecución (`systemctl is-active docker`, `docker compose version`).

### 2.3 Usuario `deploy`, `/opt/hexablock` y script restringido (`D-121`, `SEC-WEB-01`)

Estos cinco puntos corresponden a la verificación explícita de **`SEC-WEB-01`** tras cerrar D-121:

- [ ] **Usuario dedicado fuera de `docker` (`D-121`):** existe el usuario `deploy`, **no** pertenece al grupo `docker` (`id deploy` no contiene `docker`) y no tiene `sudo` general.
- [ ] **Dueño y permisos de `/opt/hexablock` y `ops/deploy.sh` (`D-121`, `SEC-WEB-01`):** el directorio `/opt/hexablock` y `/opt/hexablock/deploy.sh` tienen dueño `root:root` y permisos `0755`, **sin permiso de escritura para el usuario `deploy`**:
  ```bash
  stat -c '%U:%G %a %n' /opt/hexablock /opt/hexablock/deploy.sh
  ```
- [ ] **Llave en `authorized_keys` restringida (`D-121`, `SEC-WEB-01`):** la clave pública `hexablock-deploy` está únicamente en `/home/deploy/.ssh/authorized_keys` (dueño `deploy:deploy`, `.ssh` con `0700`, `authorized_keys` con `0600`) con el prefijo `restrict,command="/opt/hexablock/deploy.sh"` delante de `ssh-ed25519 ...`, y **no** queda copia en `/home/ubuntu/.ssh/authorized_keys`:
  ```text
  restrict,command="/opt/hexablock/deploy.sh" ssh-ed25519 <clave-publica> hexablock-deploy
  ```
- [ ] **Sudoers con ruta exacta y sin comodines (`D-121`, `SEC-WEB-01`):** `/etc/sudoers.d/hexablock-deploy` (`root:root`, permisos `0440`, validado con `sudo visudo -cf /etc/sudoers.d/hexablock-deploy`) autoriza exclusivamente la ruta exacta `/opt/hexablock/deploy.sh` y conserva `SSH_ORIGINAL_COMMAND`:
  ```sudoers
  Defaults:deploy env_keep += "SSH_ORIGINAL_COMMAND"
  deploy ALL=(root) NOPASSWD: /opt/hexablock/deploy.sh
  ```
- [ ] **Validación de la etiqueta en el script (`D-121`, `SEC-WEB-01`):** `/opt/hexablock/deploy.sh` coincide con `ops/deploy.sh` (verificable por el `sha256sum` impreso en el log de Actions), lee la etiqueta de `SSH_ORIGINAL_COMMAND`, rechaza cualquier argumento CLI, la valida con `^sha-[0-9a-f]{40}$` y nunca la pasa a un shell sin comillas (`test/unit/ops/deploy-script.spec.ts`).
- [ ] **Archivos de configuración y secretos en EC2 (`SEC-WEB-04`):** `/opt/hexablock/docker-compose.yml` y `/opt/hexablock/Caddyfile` tienen `root:root 0644` (copias exactas de `ops/`); `/opt/hexablock/.env` existe **solo en EC2** con `root:root 0600`.
- [ ] **Ninguna copia local de la clave (`D-118`, A-02, `SEC-AGT-03`):** el archivo `.pem` de `hexablock-deploy` fue borrado de la máquina local tras cargarse en GitHub.

### 2.4 GitHub Environment `production` y huella del servidor (`W-06`, `D-122`, `SEC-WEB-03`)

- [ ] **Environment `production` (`W-06`, `SEC-WEB-03`):** creado en `hexablock-api` (GitHub no distingue mayúsculas entre `Production` y `production`), restringido únicamente a la rama `main`, sin revisores ni tiempo de espera para permitir el despliegue continuo.
- [ ] **Secretos configurados (`W-06`):** `EC2_HOST` (`hexablock.duckdns.org`) y `EC2_SSH_KEY` (clave privada ED25519 de `hexablock-deploy`).
- [ ] **`known_hosts` fijado desde `EC2_KNOWN_HOSTS` (`D-122`, `SEC-WEB-03`):** la variable `EC2_KNOWN_HOSTS` (no secreta) guarda la línea `hexablock.duckdns.org ssh-ed25519 <clave-publica>`, obtenida **fuera de banda** por EC2 Instance Connect (`cat /etc/ssh/ssh_host_ed25519_key.pub`) o desde el registro del sistema (*System Log*) de la consola de AWS — **nunca** con `ssh-keyscan`.
- [ ] **Opciones SSH estrictas en CI (`D-122`, `SEC-WEB-03`):** `.github/workflows/deploy.yml` escribe `known_hosts` desde `EC2_KNOWN_HOSTS` y conecta con `StrictHostKeyChecking=yes` y `HostKeyAlgorithms=ssh-ed25519`, declarando `permissions:` mínimos y sin `pull_request_target` (`test/unit/ops/deploy-config.spec.ts`).
- [ ] **Primer despliegue y monitoreo (`TEC-10`, `RF-92`, `RNF-32`, `RNF-36`):** tras integrar en `main`, la imagen `sha-<40hex>` se publica en GHCR, `deploy.sh` levanta el stack, el contenedor ejecuta migraciones y *seed* (`D-61`), alcanza estado `healthy` y `GET https://hexablock.duckdns.org/health` responde `200` (`{"status":"ok",...}`). `.github/workflows/health-check.yml` queda activo cada hora (`0 * * * *`).

---

## 3. Variables de entorno en `/opt/hexablock/.env` (`SEC-WEB-04`)

El archivo `/opt/hexablock/.env` vive únicamente en EC2 (`root:root 0600`), nunca en el repositorio ni dentro de la imagen Docker (`SEC-WEB-04`, `SEC-AGT-09`). Los nombres coinciden con `ops/docker-compose.yml` y `.env.example`.

| Variable | Requerida | Valor o valor por defecto | Uso en producción |
|---|---|---|---|
| `POSTGRES_USER` | Sí | Usuario de PostgreSQL definido al provisionar | Credencial de `postgres` y `DATABASE_URL` |
| `POSTGRES_PASSWORD` | Sí | Aleatoria (generada fuera del repo) | Contraseña interna de `postgres` |
| `POSTGRES_DB` | Sí | Nombre de la base (ej. `hexablock`) | Base de datos usada por la API |
| `JWT_SECRET` | Sí | Aleatorio ≥ 32 bytes (`SEC-API-02`) | Firma HS256 de los JWT (`24 h`) |
| `API_DOMAIN` | No | Por defecto `hexablock.duckdns.org` | Dominio usado por `ops/Caddyfile` para TLS |
| `JWT_EXPIRES_IN_SECONDS` | No | Por defecto `86400` | Vigencia del token de acceso (24 h) |
| `PROBLEM_BASE_URI` | No | Por defecto `https://hexablock.duckdns.org/problems/` | Prefijo público `type` de RFC 9457 |
| `THROTTLE_LIMIT` | No | Por defecto `100` | Límite global por minuto e IP (`SEC-API-04`) |
| `THROTTLE_AUTH_LIMIT` | No | Por defecto `5` | Límite estricto en `/v1/auth/*` (`SEC-API-04`) |
| `METRICS_BUDGET_MS` | No | Por defecto `500` | Un `SyncProgress`, `GetLeaderboard` o `RecordSpends` más lento deja un *warning* en el registro (`D-247`) |
| `SCORE_CAP_HEXA_LINES` | No | Por defecto `1000000` (entero de 1 a 2147483647) | Puntaje máximo de un récord de Hexa Lines al sincronizar; uno mayor es `400 implausible-result` (`RN-COM-108`) |
| `SCORE_CAP_HEXA_MERGE` | No | Por defecto `10000000` (entero de 1 a 2147483647) | Puntaje máximo de un récord de Hexa Merge (`RN-COM-108`) |
| `SCORE_CAP_HEXA_SORT` | No | Por defecto `1000000` (entero de 1 a 2147483647) | Puntaje máximo de un nivel de Hexa Sort (`RN-COM-108`) |
| `CORS_ALLOWED_ORIGINS` | No | Por defecto vacío (CORS desactivado) | Orígenes web exactos autorizados por NestJS (en producción `https://danielharo28.github.io`, `SEC-API-08`) |

Para generar `JWT_SECRET` o contraseñas sin dejar valores en el historial ni en documentos:

```bash
node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))"
```

> **Variables administradas automáticamente:** `NODE_ENV=production`, `PORT=3000`, `DATABASE_URL` y `TRUST_PROXY_HOPS=1` se fijan directamente en `ops/docker-compose.yml`. La etiqueta `API_IMAGE_TAG` se escribe de forma atómica en `/opt/hexablock/.image-tag` (`0600`) en cada ejecución de `/opt/hexablock/deploy.sh`.

### CORS para Flutter Web (`SEC-API-08`)

- **Motivo y alcance:** Flutter Web se sirve desde GitHub Pages (`https://danielharo28.github.io/hexablock-app/`). La ruta `/hexablock-app/` no forma parte del origen HTTP, por lo que `CORS_ALLOWED_ORIGINS` autoriza el origen exacto `https://danielharo28.github.io` (sin comodines, sin rutas ni cookies entre orígenes, y compartido por cualquier otro proyecto publicado bajo esa misma cuenta de GitHub Pages).
- **Punto único de configuración:** NestJS (`configureApp`) gestiona las cabeceras CORS (`GET`, `POST`, `PUT`; `Authorization`, `Content-Type`; `Retry-After` expuesto). `ops/Caddyfile` no agrega cabeceras `Access-Control-*` para no duplicarlas.
- **Cómo volver a desactivar CORS:** eliminar o dejar vacío `CORS_ALLOWED_ORIGINS=` en `/opt/hexablock/.env` y recrear el contenedor `api` (`docker compose ... up -d api`).

---

## 4. Despliegue continuo, arranque y monitoreo (`TEC-10`)

1. **Publicación de la imagen (`.github/workflows/deploy.yml`):** cada `push` a `main` ejecuta `build-and-push`, que valida el SHA de 40 caracteres hexadecimales minúsculas, construye el `Dockerfile` *multi-stage* y publica `ghcr.io/danielharo28/hexablock-api:sha-<commit>`.
2. **Despliegue remoto (`ops/deploy.sh`):** el job `deploy` (Environment `production`) conecta por SSH como `deploy@EC2_HOST` fijando `EC2_KNOWN_HOSTS` y pasando únicamente la etiqueta `sha-<commit>`. `authorized_keys` fuerza la ejecución de `/opt/hexablock/deploy.sh`, que reescala a `root` vía `sudo -n`, valida `^sha-[0-9a-f]{40}$`, imprime su `sha256sum`, actualiza `/opt/hexablock/.image-tag`, descarga `api` y ejecuta `docker compose ... up -d --no-build --remove-orphans`.
3. **Arranque del contenedor (`Dockerfile`):** antes de iniciar `node dist/main.js`, el contenedor ejecuta `npx --no-install prisma migrate deploy` y `node dist/seed.js` (publicación idempotente de los niveles incluidos en la app, D-61).
4. **Verificación y limpieza:** `deploy.sh` espera hasta 120 s a que `api` pase a `running` y `healthy`, ejecuta `docker image prune -f` (nunca `system prune` con volúmenes) y el workflow realiza una prueba de humo HTTPS sobre `https://hexablock.duckdns.org/health`.
5. **Monitoreo horario (`.github/workflows/health-check.yml`):** corre cada hora (`0 * * * *`) con `permissions: {}` y falla si `GET https://hexablock.duckdns.org/health` no responde HTTP `200` con `status === 'ok'`.

### Actualizar `ops/deploy.sh`, `ops/docker-compose.yml` u `ops/Caddyfile` en EC2

El CI actualiza únicamente la etiqueta de la imagen `api`. Si un PR integrado en `main` modifica archivos dentro de `ops/`, se copian manualmente por **EC2 Instance Connect** manteniendo dueño y permisos estrictos:

```bash
# En EC2 (por EC2 Instance Connect), tras revisar el contenido en main:
sudo install -o root -g root -m 0755 deploy.sh.new /opt/hexablock/deploy.sh
sudo install -o root -g root -m 0644 docker-compose.yml.new /opt/hexablock/docker-compose.yml
sudo install -o root -g root -m 0644 Caddyfile.new /opt/hexablock/Caddyfile
sha256sum /opt/hexablock/deploy.sh
```

Verifica luego que el `sha256sum` impreso por el siguiente despliegue en Actions coincida con el archivo versionado en `main`.

---

## 5. Procedimientos operativos

### 5.1 Rollback a una versión anterior (`D-121`)

1. Confirma primero que el esquema en `prisma/migrations/` de la base actual sea compatible con la versión anterior a la que quieres volver (las migraciones de Prisma no se revierten solas).
2. En GitHub → **Actions** → workflow **`deploy`** → **Run workflow** sobre la rama `main`.
3. Pega en el campo `sha` los **40 caracteres hexadecimales minúsculas** del commit cuya imagen ya existe en GHCR. El workflow omite `build-and-push` y despliega directamente `sha-<sha>` por SSH.
4. Verifica que el paso *Smoke test `/health` over HTTPS* termine en verde.

### 5.2 Revocar y rotar la clave SSH del CI si se filtra (`#23`, `D-118`, `D-121`, `A-02`)

1. **Entrar por EC2 Instance Connect:** Consola AWS → **Instances** → `hexablock-api` → **Connect**.
2. **Revocar la clave comprometida:** borrar la línea de `hexablock-deploy` en `/home/deploy/.ssh/authorized_keys` y comprobar que tampoco exista ninguna copia en `/home/ubuntu/.ssh/authorized_keys`:
   ```bash
   sudo sed -i '/hexablock-deploy/d' /home/deploy/.ssh/authorized_keys
   sudo grep -n 'hexablock-deploy' /home/ubuntu/.ssh/authorized_keys || true
   ```
3. **Crear un par nuevo y registrarlo:**
   - En AWS **EC2 → Key Pairs**, crear un par **ED25519** nuevo y descargar el `.pem` solo el tiempo indispensable para fijar permisos restrictivos (`chmod 600 <nuevo>.pem`), extraer su clave pública (`ssh-keygen -y -f <nuevo>.pem`) y copiar la clave privada al secreto.
   - Agregar la clave pública nueva a `/home/deploy/.ssh/authorized_keys` con la restricción de D-121 y conservando el comentario `hexablock-deploy` para futuras rotaciones (una sola línea, sin saltos):
     ```text
     restrict,command="/opt/hexablock/deploy.sh" ssh-ed25519 <nueva-clave-publica> hexablock-deploy
     ```
   - Verificar permisos (`deploy:deploy`, `/home/deploy/.ssh` en `0700` y `authorized_keys` en `0600`).
   - En GitHub → **Settings → Environments → `production`**, reemplazar el secreto `EC2_SSH_KEY` con la clave privada nueva.
4. **Limpiar la máquina local y AWS (A-02):** borrar el archivo `.pem` nuevo de la máquina local (sin copias en Descargas ni en `~/.ssh`) y eliminar el par de claves viejo en **EC2 → Key Pairs**.
5. **Comprobar el despliegue:** lanzar `workflow_dispatch` en `deploy` con el `sha` vigente en `main` y confirmar que el despliegue y `/health` pasan.

### 5.3 Recrear la instancia EC2 o rotar su huella SSH (`D-122`)

Si la instancia se recrea o cambia su clave de host SSH, el job `deploy` fallará intencionalmente por `StrictHostKeyChecking=yes`:

1. Provisionar y endurecer la nueva instancia siguiendo la **sección 2** y **sección 3**.
2. Reasociar la IP elástica (o actualizar el registro `A` en DuckDNS).
3. Obtener la clave pública `ed25519` del servidor **fuera de banda** (por EC2 Instance Connect con `cat /etc/ssh/ssh_host_ed25519_key.pub`, o desde el *System Log* de la consola de EC2; **nunca** con `ssh-keyscan`).
4. En GitHub → **Settings → Environments → `production` → Variables**, actualizar `EC2_KNOWN_HOSTS` con `hexablock.duckdns.org ssh-ed25519 <clave-publica>`.
5. Restaurar el respaldo de PostgreSQL (§5.5) y validar un despliegue completo.

### 5.4 Reinicios manuales por actualizaciones de seguridad (`W-04`, `D-117`, `D-120`)

`unattended-upgrades` aplica parches de seguridad de forma automática, pero **no reinicia la instancia por su cuenta** cuando una actualización de núcleo o librerías del sistema lo requiere:

1. Al entrar por EC2 Instance Connect, comprobar si existe el archivo marcador:
   ```bash
   test -f /var/run/reboot-required && cat /var/run/reboot-required
   ```
2. Si existe, reiniciar a mano en un momento sin actividad (`sudo reboot`).
3. La IP elástica permanece asociada (`D-117`) y los contenedores de Docker Compose arrancan automáticamente (`restart: unless-stopped`).
4. Tras unos segundos, confirmar `GET https://hexablock.duckdns.org/health` con HTTP `200`.

### 5.5 Respaldo, restauración y diagnóstico (`SEC-WEB-08`)

El puerto `5432` permanece cerrado hacia fuera de la red de Compose, así que los respaldos y diagnósticos se ejecutan dentro de EC2 vía EC2 Instance Connect:

```bash
# Definir atajo de compose en la sesión actual (lectura de estado y logs)
COMPOSE="sudo docker compose --project-directory /opt/hexablock --env-file /opt/hexablock/.env --env-file /opt/hexablock/.image-tag -f /opt/hexablock/docker-compose.yml"

$COMPOSE ps
$COMPOSE logs --tail=100 api caddy postgres
df -h
free -h
```

**Respaldo lógico diario con `pg_dump` (`SEC-WEB-08`, `ADR-001` §2.3):**

```bash
sudo install -d -o root -g root -m 0700 /var/backups/hexablock
$COMPOSE exec -T postgres sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists' \
  | gzip -9 | sudo tee "/var/backups/hexablock/hexablock-$(date -u +%Y%m%dT%H%M%SZ).sql.gz" >/dev/null
sudo chmod 0600 /var/backups/hexablock/*.sql.gz
```

Para automatizarlo a diario sin llenar el disco `gp3` de 20 GiB, se puede programar en `/etc/cron.d/hexablock-backup` (`root:root 0644`, tras crear `/var/backups/hexablock` con `0700`) activando `pipefail` para no borrar respaldos previos si `pg_dump` falla (por ejemplo, conservar los últimos 7 días):

```cron
SHELL=/bin/bash
PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
0 4 * * * root set -o pipefail && umask 077 && install -d -o root -g root -m 0700 /var/backups/hexablock && docker compose --project-directory /opt/hexablock --env-file /opt/hexablock/.env --env-file /opt/hexablock/.image-tag -f /opt/hexablock/docker-compose.yml exec -T postgres sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists' | gzip -9 > "/var/backups/hexablock/hexablock-$(date -u +\%Y\%m\%dT\%H\%M\%SZ).sql.gz" && find /var/backups/hexablock -name '*.sql.gz' -type f -mtime +7 -delete
```

**Prueba de restauración (verificar al menos una vez antes de la defensa, `SEC-WEB-08`):**

```bash
# Probar primero en una base temporal para validar que el dump es íntegro:
$COMPOSE exec -T postgres sh -c 'createdb -U "$POSTGRES_USER" hexablock_restore_test'
gzip -dc /var/backups/hexablock/<respaldo>.sql.gz \
  | $COMPOSE exec -T postgres sh -c 'psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d hexablock_restore_test'
$COMPOSE exec -T postgres sh -c 'dropdb -U "$POSTGRES_USER" hexablock_restore_test'
```

> [!WARNING]
> **Confidencialidad de los respaldos (`SEC-AGT-09`):** los volcados de producción contienen correos y hashes reales. Nunca se suben a git ni se copian a máquinas de desarrollo o prompts de IA.

---

## 6. Verificación previa a la defensa y cierre del proyecto

### 6.1 Día anterior a la defensa (`SEC-WEB-08`, `T-07`)

- [ ] `GET https://hexablock.duckdns.org/health` responde HTTP `200` con TLS válido (certificado Let's Encrypt vigente).
- [ ] `GET https://hexablock.duckdns.org/docs` carga la documentación Swagger de solo lectura.
- [ ] Los workflows `deploy` y `health-check` están en verde en GitHub Actions.
- [ ] En EC2: los tres contenedores (`caddy`, `api`, `postgres`) figuran `healthy`/`running`, hay espacio libre suficiente (`df -h`), no existe `/var/run/reboot-required` pendiente y hay un respaldo reciente validado.
- [ ] En AWS Budgets: los créditos disponibles cubren con holgura la ventana de defensa.

### 6.2 Cierre del proyecto (`D-117`, `#21`, `#22`, `#23`)

> [!CAUTION]
> **Costos tras finalizar el proyecto (`D-117`):** AWS sigue cobrando la **IP elástica** (~USD 3,6/mes en créditos) aunque la instancia EC2 esté detenida o terminada. Libérala explícitamente al cerrar el proyecto.

1. Exportar si hace falta la evidencia final y eliminar respaldos locales temporales que ya no se necesiten.
2. En AWS **EC2 → Instances**: desactivar *Termination protection* en `hexablock-api` y ejecutar **Terminate instance**.
3. En AWS **EC2 → Elastic IPs**: **Disassociate** (si aún figura asociada) y **Release Elastic IP address** sobre la IP elástica del proyecto (`D-117`).
4. En AWS **EC2 → Volumes** (`us-east-2`): confirmar que el volumen `gp3` de 20 GiB fue eliminado al terminar la instancia y no quedan recursos facturables activos.
