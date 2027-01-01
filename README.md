# SaludApp web

SaludApp en el navegador, con la interfaz y las secciones de la app de Android.
**Programa vacío**: este repositorio y el sitio publicado no contienen datos de
salud de nadie, ni claves, ni analíticas, ni librerías externas (sin CDN).

## Privacidad

- Tus datos viven **solo en tu navegador** (IndexedDB), en tu equipo.
- No hay cuentas ni servidor: el programa no envía nada a ningún sitio
  (CSP `default-src 'self'; connect-src 'self'`).
- La copia de seguridad es un archivo JSON que exportas e importas tú.
- Si borras los datos de este sitio en el navegador, se pierden: exporta
  una copia de vez en cuando.
- Funciona sin conexión tras la primera carga y se puede instalar como app.

## Uso

1. Abre la web y entra en **Respaldo**.
2. **Importar**: elige la copia completa JSON exportada desde SaludApp en el
   móvil (esquema 8). También acepta el paquete del programa de ordenador
   (`saludapp.desktop.operations` v1) y los contratos `saludapp-analitica`,
   `saludapp-visita` y `saludapp-alimento` v1. Antes de importar verás la
   previsualización: solo se añaden registros nuevos; los duplicados se
   saltan y los conflictos no pisan lo que ya hay. Nunca se borra nada.
3. **Exportar**: descarga un JSON esquema 8 con todo lo guardado, en el
   mismo formato que la copia del móvil, conservando también los campos y
   colecciones que esta web todavía no edita.
4. Los adjuntos (PDF, fotos) no viajan dentro del JSON; si un registro trae
   enlace de Drive, la web muestra el botón para abrirlo.

## Secciones

Funcionales en esta fase: Inicio, Buscador, Ficha ICE, Citas, Pendientes,
Médicos, Analíticas (lista, detalle y gráfica por biomarcador), Constantes,
Síntomas, Medicación con tomas, Vacunas, Tratamientos especiales, Agua,
Sueño, Ánimo, Calendario, Notas, Diario, Actividad, Ejercicio manual sin
GPS, Respaldo y Ajustes (idioma, tema, versión visible). Fechas visibles
siempre en formato DD/MM/AAAA.

Datos conservados y exportados tal cual, con edición en camino: Nutrición,
Historial clínico, Índices, Ciclo, Mapa y rutas, Servicios y enlaces,
Noticias de salud, Informes e IA.

## Límites honestos

No es el mismo binario que la app Android: sin Health Connect, sin GPS, sin
widgets y sin alarmas fiables (los avisos del navegador no sustituyen a las
alarmas del móvil). No hay sincronización entre equipos: el puente es la
copia JSON que exportas e importas.

## Desarrollo

HTML/CSS/JS sin framework ni dependencias de runtime; se sirve tal cual.

```sh
node --test "tests/*.test.mjs"        # tests de ida y vuelta importar -> exportar
python3 tools/make_icons.py icons   # iconos PNG (se generan al publicar)
```

La publicación en GitHub Pages (`.github/workflows/pages.yml`) ejecuta los
tests como puerta antes de desplegar.
