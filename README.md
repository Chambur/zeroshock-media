# ZeroShock — Control de Gastos 100% Privado y Offline (iOS + Android)

![ZeroShock — Tus gastos bajo control, sin servidor ni permiso de internet](./01_hero_zeroshock.png)

> **Cero cuentas · Cero servidores · Cero anuncios · 100% en tu dispositivo.**

- **iPhone / iPad (Web App / PWA 100% Offline):** 👉 **[Abrir ZeroShock iOS](https://chambur.github.io/zeroshock-media/ios/)**
- **Android (APK nativo v1.8, sin permiso `INTERNET`):** 👉 **[Descargar última versión (ZeroShock.apk)](https://github.com/Chambur/zeroshock-media/releases/latest/download/ZeroShock.apk)** · **[Ver Release v1.8 y SHA-256](https://github.com/Chambur/zeroshock-media/releases/latest)**
- **Historial de novedades y fallos corregidos:** 👉 **[Ver CHANGELOG.md](./CHANGELOG.md)** · **[Todos los Releases](https://github.com/Chambur/zeroshock-media/releases)**

---

## 📱 ZeroShock para iPhone (PWA 100% Offline)

A diferencia de instalar un `.ipa` sin firmar (que caduca cada 7 días y requiere ordenador), **ZeroShock iOS** funciona como una **Web App instalable (PWA)** gratuita y sin caducidad: una vez cargada la primera vez, se guarda entera en tu iPhone y funciona incluso en **Modo Avión**.

### ⚖️ Diferencias importantes: Android vs. iPhone

Para evitar confusiones, la interfaz, gráficos, categorías, recurrentes, personalización, idiomas y copias de seguridad son **idénticos** en ambas plataformas, pero por restricciones del sistema operativo de Apple existen estas diferencias en la captura de movimientos:

| Característica | Android (APK nativo) | iPhone / iPad (PWA offline) |
|---|---|---|
| **Lectura automática de notificaciones bancarias / Wallet** | ✅ Sí (en local, con lista blanca de bancos españoles y Google Wallet) | ❌ No (iOS no permite a apps ni PWAs leer notificaciones de bancos en segundo plano) |
| **Soporte Multi-Cuenta** | ✅ Sí (v1.8: varias cuentas con saldo individual y total consolidado) | ⏳ Próximamente (1 cuenta principal en PWA) |
| **Bandeja «Por revisar» de avisos bancarios** | ✅ Sí | ❌ No aplica |
| **Registro manual rápido (`+ Añadir`)** | ✅ Sí | ✅ Sí (uso principal en iPhone, tipo control rápido con sugerencia automática de categoría) |
| **Registro con Apple Pay (app *Atajos* de iPhone)** | — | ✅ Opcional (automatización *Transacción → Abrir URL* con importe y comercio rellenados o `&autosave=1`) |
| **Gastos e ingresos recurrentes mensuales** | ✅ Sí | ✅ Sí |
| **Gráfico Donut, `Detalles` editables, Personalización, Idiomas y Modos de saldo** | ✅ Sí | ✅ Sí (paridad 1-a-1) |
| **Privacidad / Red** | Sin permiso `INTERNET` en Android | Política CSP `connect-src 'none'` + caché offline en Modo Avión |
| **Almacenamiento local** | Base de datos local (`Room` / SQLite) | Base de datos local de Safari (`IndexedDB`) *(haz backup JSON antes de borrar datos de Safari)* |
| **Copia de seguridad JSON `v2` y CSV** | ✅ Intercambiable con iPhone | ✅ Intercambiable con Android |

> **Resumen claro:** en **Android** ZeroShock puede registrar tus pagos automáticamente leyendo las notificaciones de tu banco/Wallet; en **iPhone** funciona como un **control manual rápido + recurrentes mensuales** (y opcionalmente semiautomático con tus pagos de **Apple Pay** mediante la app *Atajos*).

### Cómo instalarla en tu iPhone (30 segundos)

1. Abre **[https://chambur.github.io/zeroshock-media/ios/](https://chambur.github.io/zeroshock-media/ios/)** en **Safari** *(importante: en iPhone debe ser Safari para poder añadirla como app)*.
2. Pulsa el botón **Compartir** (el icono del cuadrado con la flecha hacia arriba en la barra inferior).
3. Baja y selecciona **«Añadir a pantalla de inicio»** → **Añadir**.

¡Listo! Ya tienes el icono **`Z0` ZeroShock** en tu pantalla de inicio a pantalla completa, sin barras del navegador y sin depender de conexión a internet.

---

### Cómo funciona en el día a día

- **Añadir movimientos rápido (`+ Añadir`):** Pulsa el botón `+ Añadir` arriba a la derecha. Introduce el importe, el comercio (la app sugiere automáticamente la categoría y recuerda tus correcciones para futuras compras en ese mismo comercio) y guarda.
- **Gastos e ingresos recurrentes:** Dentro de `+ Añadir`, activa **«Repetir cada mes»** y elige el día del mes (1–31) para que tu nómina, alquiler, gimnasio o suscripciones se registren solos cada mes.
- **Opcional — Registro semiautomático con Apple Pay (app *Atajos* de iPhone):**
  Aunque iOS no permite a ninguna app leer notificaciones bancarias en segundo plano, puedes conectar tus pagos con **Apple Pay / Wallet** usando la app oficial **Atajos** de Apple:
  1. Abre la app **Atajos** → pestaña **Automatización** → **`+`** → **Transacción** (elige tu tarjeta y marca *Ejecutar inmediatamente*).
  2. Añade la acción **Abrir URL** con esta dirección sustituyendo los valores dinámicos de la transacción (`Importe` y `Comercio`):
     ```text
     https://chambur.github.io/zeroshock-media/ios/?add=1&amount=IMPORTE&merchant=COMERCIO
     ```
  3. Al pagar con Apple Pay, se abrirá ZeroShock con el importe y el comercio ya rellenados para guardar con un toque *(si añades `&autosave=1` al final, se guardará directamente sin pulsar Guardar)*.
  4. Dentro de la propia app, en **Ajustes → Atajos de Apple Pay**, tienes la guía paso a paso y un botón para copiar la URL lista para usar.

---

### Privacidad real y verificable

![Privacidad 100% local y categorización automática](./02_privacidad_y_automatizacion.png)

- **Tus datos nunca salen de tu teléfono:** Todos los movimientos, categorías, reglas y ajustes se almacenan exclusivamente en la base de datos local (`IndexedDB`) de tu dispositivo.
- **Bloqueo estricto de red en iOS (`CSP`):** La app incluye la política de seguridad `connect-src 'none'`, lo que impide a nivel de navegador realizar peticiones externas, enviar telemetría o conectarse a servidores de terceros. Tras la primera carga, el *Service Worker* sirve el 100% de la aplicación desde la caché local.
- **Sin permiso `INTERNET` en Android:** El APK de Android no declara el permiso `android.permission.INTERNET` en su manifiesto, por lo que el propio sistema operativo bloquea cualquier tráfico de red.
- **Precisión financiera exacta:** Todos los importes se calculan en céntimos enteros (sin errores de redondeo de coma flotante).

---

### Qué incluye ZeroShock (Paridad completa iOS ↔ Android)

![Gráficos interactivos, movimientos recurrentes y modos de saldo](./03_graficos_recurrentes_saldo.png)

- **Resumen Mensual y Anual:** Selector único persistente `< [Mes ▾] [Año] >` con desglose por mes al pulsar el año.
- **Dos modos de saldo (desde Ajustes):**
  - **Mensual (por defecto):** Cada mes empieza a 0 para ver claramente tus ingresos, gastos y balance de ese mes.
  - **Acumulado (modo banco):** Arrastra el saldo acumulado histórico mes a mes.
- **Gráfico Donut interactivo + `Detalles` editables:** Toca cualquier porción del gráfico para ver los movimientos exactos de esa categoría y edítalos directamente ahí. Si cambias la categoría de un comercio (p. ej. `CANARY OIL` / `Canary Oil`), ZeroShock actualiza todos los movimientos anteriores de ese mismo comercio automáticamente.
- **Personalización visual en vivo e idiomas:** Modo Claro, Oscuro o del Sistema, 6 estilos rápidos y 6 controles independientes (acento, tarjeta de balance, texto, barras y tarjetas) con contraste verificado WCAG AA, además de **Español** e **Inglés**.

![Personalización visual e idiomas](./04_personalizacion_y_idiomas.png)

---

### Copias de seguridad compatibles entre Android y iPhone (y Excel)

- **Backup JSON (`v2`) 100% intercambiable:** Desde **Ajustes → Datos y copias**, puedes exportar una copia completa en JSON e importarla directamente entre **ZeroShock Android** y **ZeroShock iOS** conservando tus movimientos, categorías, reglas aprendidas, recurrentes, modo de saldo y personalización visual.
- **Exportar / Importar CSV:** Compatible con Excel, Numbers y Google Sheets (codificación UTF-8 con BOM).

> **Consejo para iPhone:** Al igual que cualquier app 100% offline sin nube, recuerda exportar una copia de seguridad JSON de vez en cuando (en *Archivos* o tu almacenamiento preferido) si vas a borrar el historial/datos de Safari o cambiar de teléfono.

---

## 🆕 Últimos cambios y fallos corregidos

- **Android `v1.8` (2027-01-02):**
  - ✨ **Soporte Multi-Cuenta** (varias cuentas con icono/color, saldo por cuenta + total consolidado, destino automático en la cuenta activa, cambio de cuenta al editar, recurrentes por cuenta, Backup JSON `v3` y CSV con columna `Cuenta`).
  - 🐛 **Corregido:** cambio automático al mes actual al volver a abrir la app tras haberla dejado en segundo plano en un cambio de mes (respetando tu vista si estabas mirando un mes pasado).
- **iPhone PWA `v3` (2027-01-02):**
  - 🐛 **Corregido:** cambio automático de mes al volver de segundo plano y eliminación del scroll lateral/auto-zoom en Safari al añadir un movimiento (`v2`).

👉 Consulta el listado detallado de todas las versiones y correcciones en **[CHANGELOG.md](./CHANGELOG.md)** y en la pestaña **[Releases](https://github.com/Chambur/zeroshock-media/releases)**.
