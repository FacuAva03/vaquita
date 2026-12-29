// Datos: cada grupo vive en este dispositivo. Al compartirlo se copia a la nube y desde ahí se escucha en vivo.
// Los cambios de un grupo compartido van a una cola guardada (`pendientes`) hasta que el servidor los confirma,
// así cargar un gasto sin señal funciona y no se pierde aunque se cierre la app.
import { sanearGrupo, sanearGasto, sanearMiembro, idValido } from './sanear.js';

const CLAVE = 'vaquita:datos';
const vacio = () => ({ grupos: {}, yo: {}, pendientes: [] });

// `guardado` es algo tipo localStorage (null en la demo); `abrirNube` devuelve el adaptador de js/nube.js.
export function crearStore({ guardado, abrirNube = null, inicial = null, alCambiar = () => {}, alError = () => {} }) {
  let e = vacio();
  let nube = null, conexion = null, enviando = false;
  const cortes = new Map();

  function cargar(d) {
    e = vacio();
    for (const [id, g] of Object.entries(d?.grupos || {})) {
      const limpio = idValido(id) && sanearGrupo(g);
      if (!limpio) continue;
      e.grupos[id] = { ...limpio, compartido: g.compartido === true };
      if (limpio.miembros[d.yo?.[id]]) e.yo[id] = d.yo[id];
    }
    e.pendientes = (Array.isArray(d?.pendientes) ? d.pendientes : []).filter(p => e.grupos[p?.grupo] && Array.isArray(p.ruta));
  }
  function leerGuardado() {
    try { return JSON.parse(guardado?.getItem(CLAVE)); } catch { return null; }
  }
  function guardar() {
    try { guardado?.setItem(CLAVE, JSON.stringify(e)); } catch (err) { alError('No se pudo guardar en este dispositivo.', err); }
    alCambiar();
  }

  // valor null = borrar
  function aplicar(grupo, ruta, valor) {
    const [campo, sub] = ruta;
    if (sub === undefined) { grupo[campo] = valor; return; }
    if (valor === null) delete grupo[campo][sub];
    else grupo[campo][sub] = valor;
  }
  function cambiar(id, ruta, valor) {
    if (!e.grupos[id]) return;
    aplicar(e.grupos[id], ruta, valor);
    if (e.grupos[id].compartido) e.pendientes.push({ n: nuevoId(), grupo: id, ruta, valor });
    guardar();
    enviar();
  }

  async function conectar() {
    if (!abrirNube) throw new Error('La nube no está configurada.');
    conexion ??= abrirNube().then(n => (nube = n)).catch(err => { conexion = null; throw err; });
    return conexion;
  }
  async function enviar() {
    if (!nube || enviando) return;
    enviando = true;
    const fallados = new Set();
    let p;
    while ((p = e.pendientes.find(x => !fallados.has(x.n)))) {
      try {
        await nube.escribir(p.grupo, p.ruta, p.valor);
        e.pendientes = e.pendientes.filter(x => x.n !== p.n);
        guardar();
      } catch (err) {
        fallados.add(p.n);
        alError('Un cambio no se pudo subir. Se va a reintentar cuando vuelvas a abrir la app.', err);
      }
    }
    enviando = false;
  }
  function escuchar(id) {
    if (cortes.has(id)) return;
    cortes.set(id, nube.escuchar(id, datos => {
      const g = sanearGrupo(datos);
      if (!g || !e.grupos[id]) return;
      for (const p of e.pendientes) if (p.grupo === id) aplicar(g, p.ruta, p.valor);
      e.grupos[id] = { ...sanearGrupo(g), compartido: true };
      if (!g.miembros[e.yo[id]]) delete e.yo[id];
      guardar();
    }, err => alError('Se cortó la sincronización del grupo.', err)));
  }
  async function sincronizar() {
    const ids = Object.keys(e.grupos).filter(id => e.grupos[id].compartido);
    if (!ids.length || !abrirNube) return;
    try {
      await conectar();
      ids.forEach(id => e.grupos[id]?.compartido && escuchar(id));
      enviar();
    } catch (err) { alError('Sin conexión: ves la última copia guardada.', err); }
  }

  cargar(inicial || leerGuardado());

  return {
    leer: () => e,
    recargar() { cargar(leerGuardado()); alCambiar(); },
    sincronizar,
    crearGrupo({ nombre, emoji, moneda, miembros, yo }) {
      const id = nuevoId(24);
      e.grupos[id] = { ...sanearGrupo({ nombre, emoji, moneda, miembros, gastos: {}, creado: Date.now() }), compartido: false };
      e.yo[id] = yo;
      guardar();
      return id;
    },
    cambiarDato: (id, campo, valor) => { if (['nombre', 'emoji', 'moneda'].includes(campo)) cambiar(id, [campo], valor); },
    guardarMiembro: (id, mid, m) => cambiar(id, ['miembros', mid], sanearMiembro(m)),
    borrarMiembro: (id, mid) => cambiar(id, ['miembros', mid], null),
    guardarGasto(id, g) {
      const limpio = sanearGasto(g.id, g);
      if (limpio) cambiar(id, ['gastos', g.id], limpio);
      return Boolean(limpio);
    },
    borrarGasto: (id, gid) => cambiar(id, ['gastos', gid], null),
    soy(id, mid) { e.yo[id] = mid; guardar(); },
    // Lo saca de este dispositivo; si está compartido, los demás lo siguen teniendo.
    quitarGrupo(id) {
      cortes.get(id)?.(); cortes.delete(id);
      delete e.grupos[id]; delete e.yo[id];
      e.pendientes = e.pendientes.filter(p => p.grupo !== id);
      guardar();
    },
    async compartir(id) {
      if (e.grupos[id].compartido) return;
      await conectar();
      const { compartido, ...datos } = e.grupos[id];
      const foto = JSON.stringify(datos);
      await nube.crear(id, JSON.parse(foto));
      // Si se tocó algo mientras subía, se sube otra vez entero antes de empezar a escuchar.
      const { compartido: _, ...ahora } = e.grupos[id];
      if (JSON.stringify(ahora) !== foto) await nube.crear(id, JSON.parse(JSON.stringify(ahora)));
      e.grupos[id].compartido = true;
      guardar();
      escuchar(id);
    },
    async unirse(id) {
      if (e.grupos[id]) return;
      if (!idValido(id)) throw new Error('El enlace no es válido.');
      await conectar();
      const g = sanearGrupo(await nube.leer(id));
      if (!g) throw new Error('Ese grupo no existe.');
      e.grupos[id] = { ...g, compartido: true };
      guardar();
      escuchar(id);
    },
    exportar: () => ({ formato: 'vaquita', version: 1, exportado: new Date().toISOString(), grupos: e.grupos, yo: e.yo }),
    importar(archivo) {
      if (archivo?.formato !== 'vaquita' || !archivo.grupos) throw new Error('El archivo no es un respaldo de Vaquita.');
      let n = 0;
      for (const [id, g] of Object.entries(archivo.grupos)) {
        const limpio = idValido(id) && sanearGrupo(g);
        // Un grupo compartido que ya está acá tiene datos más nuevos que el respaldo.
        if (!limpio || e.grupos[id]?.compartido) continue;
        e.grupos[id] = { ...limpio, compartido: g.compartido === true };
        if (limpio.miembros[archivo.yo?.[id]]) e.yo[id] = archivo.yo[id];
        n++;
      }
      guardar();
      sincronizar();
      return n;
    },
  };
}

// Letras y números al azar. Con 24 son ~142 bits: el enlace de un grupo no se puede adivinar.
export function nuevoId(largo = 12) {
  const abc = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let id = '';
  while (id.length < largo) for (const b of crypto.getRandomValues(new Uint8Array(largo))) if (b < 248 && id.length < largo) id += abc[b % 62];
  return id;
}
