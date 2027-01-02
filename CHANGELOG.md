# Historial de cambios (Changelog) — ZeroShock

Aquí se registran todas las novedades, mejoras y fallos corregidos de **ZeroShock** (Android APK y iPhone/iPad PWA) para que puedas comprobar exactamente qué cambia en cada versión antes de actualizar.

- **Descarga directa Android (última versión):** [ZeroShock.apk](https://github.com/Chambur/zeroshock-media/releases/latest/download/ZeroShock.apk)
- **Todas las versiones Android (Releases):** [Ver Releases en GitHub](https://github.com/Chambur/zeroshock-media/releases)
- **App iPhone / iPad (PWA 100% offline):** [Abrir ZeroShock iOS](https://chambur.github.io/zeroshock-media/ios/)

---

## Android — `v1.8` (`versionCode = 10`) · 2027-01-02

👉 **[Ver Release v1.8](https://github.com/Chambur/zeroshock-media/releases/tag/v1.8)** · **[Descargar ZeroShock.apk (2,05 MB)](https://github.com/Chambur/zeroshock-media/releases/download/v1.8/ZeroShock.apk)**

### ✨ Novedades
- **Soporte Multi-Cuenta:** Crea y gestiona varias cuentas (por ejemplo *Principal*, *Conjunta*, *Ahorro*, *Efectivo*...) con icono y color propios desde el selector superior en **Inicio** y **Gráficos**, o desde **Ajustes → Cuentas**.
- **Saldo por cuenta + Total consolidado:** Al abrir el selector de cuentas puedes ver el saldo acumulado exacto de cada cuenta y el total consolidado de todas tus cuentas.
- **Destino automático inteligente:** Todos los gastos/ingresos nuevos (`+ Añadir`) y las notificaciones bancarias / Google Wallet entrantes se asignan automáticamente a la cuenta que tengas seleccionada.
- **Cambio de cuenta al editar:** Al abrir cualquier movimiento existente (o al confirmar un borrador de *Por revisar*) puedes cambiar su cuenta asignada en 1 toque recalculando ambos saldos al instante.
- **Movimientos recurrentes por cuenta:** Cada gasto o ingreso recurrente guarda su propia cuenta asignada y se muestra en *Ajustes → Movimientos recurrentes*.
- **Cuenta `Principal` protegida:** Renombrable y personalizable, pero protegida frente a borrado; al eliminar una cuenta personalizada, sus movimientos y recurrentes pasan automáticamente a *Principal* sin perder datos.
- **Backup JSON `v3` y CSV ampliado:** Copia de seguridad con cuentas y cuenta activa (100% retrocompatible con backups `v1` y `v2`) y 9.ª columna `Cuenta` en exportación CSV.
- **Migración automática segura (`Room v2 → v3`):** Actualiza encima de `v1.7` sin perder ningún movimiento, categoría, regla ni recurrente.

### 🐛 Fallos corregidos
- **Cambio automático de mes tras dejar la app en segundo plano:** Si la app permanecía abierta en segundo plano al cambiar de mes (por ejemplo del 31 de diciembre al 1/2 de enero), antes se quedaba mostrando el mes anterior hasta cerrarla por completo. Ahora detecta automáticamente el cambio de mes al volver a primer plano y salta al mes actual (respetando la vista si estabas consultando a propósito un mes archivado).

### 🔒 Verificación (`v1.8`)
- **Paquete:** `com.chambur.zeroshock` · **Permiso `INTERNET`:** Ausente (`0` permisos de red)
- **Tamaño:** `2,05 MB` (`2.146.308` bytes)
- **SHA-256:** `21930da0c440f86b82637074b82bcdbcd1901e8e374adbc5aecf8c3777348951`

---

## iPhone / iPad (PWA 100% Offline)

### `zeroshock-ios-v3` · 2027-01-02
#### 🐛 Fallos corregidos
- **Cambio automático de mes al volver de segundo plano:** Al reabrir la PWA tras cruzar de mes (p. ej. diciembre → enero), avanza automáticamente al mes actual y procesa los movimientos recurrentes pendientes (respetando tu vista si estabas consultando un mes pasado a propósito).

### `zeroshock-ios-v2` · 2026-12-30
#### 🐛 Fallos corregidos
- **Scroll lateral y auto-zoom en Safari de iPhone al añadir un movimiento:** Corregido el tamaño mínimo de fuente en campos de texto (`16px` para evitar el zoom automático de iOS Safari), el ancho intrínseco de los campos de importe/fecha y la contención horizontal del modal `+ Añadir`.

### `zeroshock-ios-v1` · 2026-12-30
#### ✨ Novedades
- **Lanzamiento inicial de ZeroShock para iPhone / iPad (PWA 100% offline):** Instalable desde Safari (*Compartir → Añadir a pantalla de inicio*), sin App Store ni caducidad de 7 días, con política CSP estricta (`connect-src 'none'`), almacenamiento local `IndexedDB`, Gráfico Donut interactivo + `Detalles` editables, recurrentes mensuales (gastos e ingresos), modo de saldo Mensual/Acumulado, Personalización en vivo, ES/EN, Backup JSON `v2` intercambiable con Android y soporte opcional para **Atajos de Apple Pay**.

---

## Android — `v1.7` (`versionCode = 9`) · 2026-12-30

👉 **[Ver Release v1.7](https://github.com/Chambur/zeroshock-media/releases/tag/v1.7)** · **[Descargar ZeroShock.apk (1,99 MB)](https://github.com/Chambur/zeroshock-media/releases/download/v1.7/ZeroShock.apk)**

### ✨ Novedades
- **Primera publicación pública en GitHub Releases (`com.chambur.zeroshock`):** Firmada con clave release estable para permitir futuras actualizaciones encima sin perder datos.
- **Ingresos y gastos recurrentes mensuales:** Opción *Repetir cada mes* tanto para ingresos (nómina día 1) como para gastos fijos.
- **Modo de saldo seleccionable en Ajustes:** *Mensual* (reinicio a `0,00 €` cada mes, por defecto) o *Acumulado* (modo banco).
- **Gráficos Donut interactivos con sección `Detalles` editable:** Pulsa una porción y edita o recategoriza cualquier movimiento ahí mismo.
- **Lectura local de bancos españoles y Google Wallet** con lista blanca estricta, bandeja *Por revisar*, **recategorización retroactiva normalizada** y **anti-duplicados inteligente** (2 min Wallet+Banco y 2 h por mismo comercio e importe).
- **Personalización en vivo** (6 temas rápidos + 6 controles WCAG AA), **Español / Inglés offline** y **Exportación CSV + Backup JSON**.

### 🔒 Verificación (`v1.7`)
- **Paquete:** `com.chambur.zeroshock` · **Permiso `INTERNET`:** Ausente (`0` permisos de red)
- **Tamaño:** `1,99 MB` (`2.090.304` bytes)
- **SHA-256:** `d9020c80db3fc2ca4aa4a06af26da1fd61e5d3de4437cb9536ba96da428c518c`
