# RegistroHoras — Reglas y Arquitectura del Repositorio

Aplicación web PWA Zero-Build (ES Modules + Vanilla CSS, Perú · `America/Lima`) para control horario con jornada diaria de **10:00 h** (incluye **60 min** de refrigerio = **9:00 h** netas) de Lunes a Viernes y meta mensual de **30.00 Días Laborados / 240.00 Horas Ordinarias**.

## Comandos Obligatorios de Verificación
```bash
npm test
```

## Convenciones
- **Zona horaria:** Todas las fechas `YYYY-MM-DD` y relojes se calculan exclusivamente en `America/Lima` (UTC-5).
- **Sistema de diseño:** Seguir `.agents/rules/registro-horas.md` (UX/UIX Pro Max + Apple Minimalist Pro).
- **Sincronización:** Offline-first en `localStorage` + merge LWW granular por fecha contra GitHub Gist privado (`ETag` + `debounce`).
