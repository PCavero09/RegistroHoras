---
trigger: always_on
---
# Reglas de Dominio y Diseño — RegistroHoras

## 1. Dominio Laboral y Planilla (Perú · 240h / 30d)
- **Jornada flexible por duración:** Lunes a Viernes, meta diaria de **`600 min` (`10:00 h`)** directas (`Salida − Entrada`, sin refrigerio). Cualquier hora de entrada es válida; la meta de salida es `Entrada + 10:00`.
- **Reinicio mensual:** Cada mes calendario (`1` al último día) parte en `00:00`. Cerrar con saldo `>= 00:00` asegura `30.00 D. Lab.` y `240.00 H. Ordinarias`.
- **Déficit de planilla:** `1 día planilla = 8.00 H. Ordinarias`. Un déficit de horas al cierre descuenta `H. Ordinarias = base - deficitHoras` y `D. Lab. = H. Ordinarias / 8`.
- **Vacaciones y Descanso Médico:** No generan deuda horaria; se descuentan de `30.00` hacia su rubro separado.
- **Quincenas y pagos:** 1ª Quincena (`1–15`, pago día `22`), 2ª Quincena (`16–fin`, pago día `7` del mes siguiente). Si cae Sábado, Domingo o feriado Perú, retrocede al día hábil L–V anterior.

## 2. Estándar Visual (UX/UIX Pro Max + Apple Minimalist Pro)
- **Prioridad Mobile-First:** Sin cronómetros distractores; bloques táctiles **Entrada / Salida** + **Marcas recientes** visibles en `Hoy`, registro rápido en 2 campos (`Entrada`, `Salida`, sin nota ni tipo de día).
- **Regla de 3 segundos:** Todas las vistas muestran una cifra Hero grande (`tabular-nums`, `letter-spacing: -0.04em`) + 1–2 cápsulas de contexto.
- **Cero ruido:** Etiquetas de 1–3 palabras, cero emojis decorativos, íconos SVG monocromáticos (`stroke-width: 1.75`).
- **Motion 60fps:** Prohibido `transition: all`; usar `transform`, `opacity`, curva *spring* `cubic-bezier(0.22, 1, 0.36, 1)` y respetar `@media (prefers-reduced-motion: reduce)`.
- **Temas:** Claro (`#f3f3f7` + mesh pastel sutil) y Oscuro (`#090a0e` Obsidiana) + Auto con script anti-FOUC en `<head>`.
