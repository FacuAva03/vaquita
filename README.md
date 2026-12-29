# Vaquita
Gastos compartidos entre amigos, al estilo Tricount. HTML, CSS y JavaScript sin dependencias ni compilación.

- `js/calculos.js`: reparto, saldos y pagos para quedar a mano (en centavos enteros)
- `js/store.js`: datos en el dispositivo, cola de cambios sin señal y respaldo
- `js/nube.js`: Firebase, solo para los grupos compartidos
- `js/sanear.js`: valida todo lo que entra
- Pruebas: `node --test pruebas/*.test.mjs`
- `?demo` en la dirección abre datos de ejemplo que no se guardan
- Al publicar cambios, subir el número de `CACHE` en `sw.js`

## Activar los grupos compartidos
1. Crear un proyecto en Firebase (plan Spark, gratis).
2. Authentication → activar el acceso **Anónimo**.
3. Firestore → crear la base y publicar `firestore.rules`.
4. Pegar la configuración web en `config.js`.

Quien tiene el enlace de un grupo puede verlo y editarlo: el enlace es la llave.
