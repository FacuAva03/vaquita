import { crearStore, nuevoId } from './store.js';
import { abrirNube, hayNube } from './nube.js';
import { aNumero, aCentavos, enGrupo, partes, saldos, pagosParaSaldar, resumen } from './calculos.js';
import { MONEDAS, EMOJIS, CATEGORIAS, adivinarCategoria, datosDemo, hoyISO } from './datos.js';

const demo = new URLSearchParams(location.search).has('demo');
const $ = (s, r = document) => r.querySelector(s);
const app = $('#app'), dlg = $('#dialogo');
const esc = t => String(t ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

const store = crearStore({
  guardado: demo ? null : localStorage,
  abrirNube: hayNube && !demo ? abrirNube : null,
  inicial: demo ? datosDemo() : null,
  alCambiar: () => pintar(),
  alError: (texto, err) => { console.error(err); avisar(texto); },
});

// ---------- Formatos ----------
function plata(c, moneda = 'ARS') {
  const n = Math.abs(c) / 100;
  const t = n.toLocaleString('es-AR', { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 });
  return (moneda === 'ARS' ? '$' : moneda) + '\u00a0' + t;
}
const paraEditar = c => (c ? String(c / 100).replace('.', ',') : '');
function fechaLarga(f) {
  if (f === hoyISO()) return 'Hoy';
  if (f === hoyISO(-1)) return 'Ayer';
  const d = new Date(`${f}T12:00:00`);
  const t = d.toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long', year: d.getFullYear() === new Date().getFullYear() ? undefined : 'numeric' });
  return t[0].toUpperCase() + t.slice(1);
}
const miembros = g => Object.entries(g.miembros).map(([id, m]) => ({ id, ...m })).sort((a, b) => a.orden - b.orden || a.id.localeCompare(b.id));
const nombre = (g, id) => g.miembros[id]?.nombre || 'Alguien';

const TRAZOS = {
  atras: 'M15 5l-7 7 7 7', mas: 'M12 5v14M5 12h14', compartir: 'M12 15V4M8 8l4-4 4 4M5 12v7h14v-7', cerrar: 'M6 6l12 12M18 6L6 18',
  flecha: 'M5 12h14M13 6l6 6-6 6', ajustes: 'M5 7h9M18 7h1M5 17h1M10 17h9M16 5v4M8 15v4', enlace: 'M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1',
};
const ico = n => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="${TRAZOS[n]}"/></svg>`;
const MANCHAS = `<svg class="manchas" viewBox="0 0 400 200" preserveAspectRatio="xMaxYMid slice" aria-hidden="true"><path d="M318 0c-6 22 10 34 30 36s28 22 52 16V0zM400 92c-22-6-44 4-42 26s26 22 28 40 6 24 14 24zM286 200c4-20 22-30 40-24s16 18 34 24zM0 0h62c2 16-14 24-30 24S10 40 0 38z"/></svg>`;
const cara = (g, id) => {
  const i = miembros(g).findIndex(m => m.id === id);
  return `<span class="cara c${((i % 8) + 8) % 8}" aria-hidden="true">${esc([...nombre(g, id)][0].toUpperCase())}</span>`;
};
function estadoSaldo(c, moneda) {
  if (c === undefined) return ['suave', 'Elegí quién sos'];
  if (!c) return ['cero', 'A mano'];
  return c > 0 ? ['favor', `Te deben ${plata(c, moneda)}`] : ['contra', `Debés ${plata(c, moneda)}`];
}

// ---------- Avisos ----------
let reloj;
function avisar(texto, deshacer) {
  const a = $('#aviso');
  a.innerHTML = `<span>${esc(texto)}</span>${deshacer ? '<button type="button">Deshacer</button>' : ''}`;
  if (deshacer) $('button', a).onclick = () => { deshacer(); a.hidden = true; };
  // Con un diálogo abierto, lo de afuera queda tapado: el aviso se muda adentro.
  (dlg.open ? dlg : document.body).append(a);
  a.hidden = false;
  clearTimeout(reloj);
  reloj = setTimeout(() => { a.hidden = true; }, deshacer ? 7000 : 4000);
}
async function mandar(datos, copiado) {
  try {
    if (navigator.share) await navigator.share(datos);
    else { await navigator.clipboard.writeText([datos.text, datos.url].filter(Boolean).join('\n')); avisar(copiado); }
  } catch (err) { if (err.name !== 'AbortError') avisar('No se pudo compartir.'); }
}

// ---------- Pantallas ----------
function ruta() {
  const [a, b, c] = location.hash.slice(1).split('/');
  return { pantalla: a, id: b, solapa: ['saldos', 'resumen'].includes(c) ? c : 'gastos' };
}
let ultima = '';
function pintar() {
  const r = ruta(), g = store.leer().grupos[r.id];
  if (r.pantalla === 'unirse') return pintarUnirse(r.id);
  app.innerHTML = r.pantalla === 'g' && g ? vistaGrupo(r.id, g, r.solapa) : vistaInicio();
  document.title = r.pantalla === 'g' && g ? `${g.nombre} · Vaquita` : 'Vaquita';
  if (ultima !== location.hash) { scrollTo(0, 0); ultima = location.hash; }
}

function vistaInicio() {
  const { grupos, yo } = store.leer();
  const lista = Object.entries(grupos).sort((a, b) => b[1].creado - a[1].creado);
  const items = lista.map(([id, g]) => {
    const [clase, texto] = estadoSaldo(saldos(g)[yo[id]], g.moneda), n = Object.keys(g.miembros).length;
    return `<li><a class="grupo" href="#g/${id}"><span class="emoji">${esc(g.emoji)}</span>
      <span class="cuerpo"><b>${esc(g.nombre)}</b><small>${n} ${n === 1 ? 'persona' : 'personas'}${g.compartido ? ' · compartido' : ''}</small></span>
      <span class="estado ${clase}">${texto}</span></a></li>`;
  }).join('');
  return `<header class="arriba"><h1>Vaquita</h1><button class="redondo" data-a="ajustes" aria-label="Ajustes">${ico('ajustes')}</button></header>
    ${lista.length ? `<ul class="lista">${items}</ul>` : `<section class="tapa">${MANCHAS}<h2>Hagan una vaquita</h2><p>Anotá quién pagó cada cosa. La app dice quién le debe a quién.</p></section>`}
    <div class="acciones"><button class="boton" data-a="nuevo-grupo">${ico('mas')}Nuevo grupo</button>
    ${hayNube ? `<button class="boton claro" data-a="pegar-enlace">${ico('enlace')}Unirme con un enlace</button>` : ''}</div>`;
}

function vistaGrupo(id, g, solapa) {
  const yo = store.leer().yo[id], s = saldos(g), r = resumen(g);
  const [clase, texto] = estadoSaldo(s[yo], g.moneda);
  const solapas = [['gastos', 'Gastos'], ['saldos', 'Saldos'], ['resumen', 'Resumen']]
    .map(([k, t]) => `<a href="#g/${id}/${k}" ${k === solapa ? 'aria-current="page"' : ''}>${t}</a>`).join('');
  const cuerpo = { gastos: vistaGastos, saldos: vistaSaldos, resumen: vistaResumen }[solapa](id, g, yo, s, r);
  return `<header class="arriba"><a class="redondo" href="#" aria-label="Volver a mis grupos">${ico('atras')}</a>
      <button class="titulo" data-a="editar-grupo"><span>${esc(g.emoji)} ${esc(g.nombre)}</span><small>Editar grupo</small></button>
      <button class="redondo" data-a="invitar" aria-label="Compartir el grupo">${ico('compartir')}</button></header>
    <section class="tapa">${MANCHAS}<button class="soy" data-a="quien-soy">${yo ? `Sos ${esc(nombre(g, yo))}` : '¿Quién sos?'}</button>
      <strong class="${clase}">${texto}</strong>
      <p>${yo ? `Tu parte: ${plata(r.consumio[yo], g.moneda)} de ` : 'Total: '}${plata(r.total, g.moneda)}</p></section>
    <nav class="solapas" aria-label="Secciones del grupo">${solapas}</nav>${cuerpo}
    <button class="boton flotante" data-a="nuevo-gasto">${ico('mas')}Agregar gasto</button>`;
}

function vistaGastos(id, g, yo) {
  const lista = Object.values(g.gastos).sort((a, b) => b.fecha.localeCompare(a.fecha) || b.creado - a.creado);
  if (!lista.length) return '<p class="vacio">Todavía no hay gastos. Cargá el primero.</p>';
  let html = '', dia = '';
  for (const x of lista) {
    if (x.fecha !== dia) { html += `${dia ? '</ul>' : ''}<h2 class="dia">${fechaLarga(x.fecha)}</h2><ul class="lista">`; dia = x.fecha; }
    const mia = partes(x)[yo], otra = x.moneda !== g.moneda;
    const quien = x.tipo === 'pago' ? 'Pago entre ustedes' : `${x.tipo === 'ingreso' ? 'Cobró' : 'Pagó'} ${esc(nombre(g, x.pagador))}`;
    const pie = x.tipo === 'pago' ? '' : otra ? plata(x.monto, x.moneda) : yo ? (mia ? `tu parte ${plata(mia, g.moneda)}` : 'no participás') : '';
    html += `<li><button class="gasto ${x.tipo}" data-a="editar-gasto" data-id="${x.id}">
      <span class="emoji">${x.tipo === 'pago' ? '🤝' : x.tipo === 'ingreso' ? '💰' : CATEGORIAS[x.cat][0]}</span>
      <span class="cuerpo"><b>${esc(x.titulo)}</b><small>${quien}</small></span>
      <span class="monto"><b>${x.tipo === 'ingreso' ? '+ ' : ''}${plata(enGrupo(x), g.moneda)}</b><small>${pie}</small></span></button></li>`;
  }
  return html + '</ul>';
}

function vistaSaldos(id, g, yo, s) {
  const tope = Math.max(1, ...Object.values(s).map(Math.abs)), pagos = pagosParaSaldar(s);
  const barras = miembros(g).map(m => {
    const c = s[m.id];
    return `<li class="saldo">${cara(g, m.id)}<span class="cuerpo"><span class="fila"><b>${esc(m.nombre)}${m.id === yo ? ' (vos)' : ''}</b>
      <b class="${c > 0 ? 'favor' : c < 0 ? 'contra' : 'cero'}">${c > 0 ? '+ ' : c < 0 ? '− ' : ''}${plata(c, g.moneda)}</b></span>
      <span class="barra"><i class="${c >= 0 ? 'favor' : 'contra'}" style="width:${Math.abs(c) / tope * 50}%"></i></span></span></li>`;
  }).join('');
  const lista = pagos.map((p, i) => {
    const alias = g.miembros[p.a].alias;
    return `<li class="pago ${p.de === yo || p.a === yo ? 'mio' : ''}"><div class="fila"><span>${cara(g, p.de)}<b>${esc(nombre(g, p.de))}</b>${ico('flecha')}${cara(g, p.a)}<b>${esc(nombre(g, p.a))}</b></span><strong>${plata(p.monto, g.moneda)}</strong></div>
      <div class="fila">${alias ? `<button class="chico" data-a="copiar-alias" data-alias="${esc(alias)}">Copiar alias <b>${esc(alias)}</b></button>` : '<span></span>'}<button class="chico" data-a="saldar" data-i="${i}">Ya se pagó</button></div></li>`;
  }).join('');
  return `<h2 class="dia">Para quedar a mano</h2>
    ${pagos.length ? `<ul class="lista">${lista}</ul><button class="boton claro" data-a="mandar-saldos">${ico('compartir')}Mandar al grupo</button>` : '<p class="vacio">Están todos a mano.</p>'}
    <h2 class="dia">Cómo va cada uno</h2><ul class="lista">${barras}</ul>`;
}

function vistaResumen(id, g, yo, s, r) {
  if (!Object.values(g.gastos).some(x => x.tipo !== 'pago')) return '<p class="vacio">Cuando carguen gastos, acá se ve en qué se fue la plata.</p>';
  const cats = Object.entries(r.porCategoria).sort((a, b) => b[1] - a[1]), totalCats = cats.reduce((t, c) => t + c[1], 0) || 1;
  return `<h2 class="dia">En qué se gastó</h2><ul class="lista">${cats.map(([k, c]) => `<li class="saldo"><span class="emoji">${CATEGORIAS[k][0]}</span>
      <span class="cuerpo"><span class="fila"><b>${CATEGORIAS[k][1]}</b><b>${plata(c, g.moneda)}</b></span>
      <span class="barra entera"><i style="width:${c / totalCats * 100}%"></i></span></span><small class="pct">${Math.round(c / totalCats * 100)}%</small></li>`).join('')}</ul>
    <h2 class="dia">Por persona</h2><table class="lista"><thead><tr><th></th><th>Puso</th><th>Le tocó</th></tr></thead>
      <tbody>${miembros(g).map(m => `<tr><th scope="row">${esc(m.nombre)}</th><td>${plata(r.puso[m.id], g.moneda)}</td><td>${plata(r.consumio[m.id], g.moneda)}</td></tr>`).join('')}</tbody></table>
    <p class="suave">Sin contar los pagos entre ustedes.</p>`;
}

// ---------- Diálogos ----------
let alCerrar = null;
function abrir(titulo, html, { guardar, boton = 'Guardar' } = {}) {
  document.body.append($('#aviso'));
  dlg.innerHTML = `<form novalidate><header class="arriba"><button type="button" class="redondo" data-a="cerrar" aria-label="Cerrar">${ico('cerrar')}</button><h2 id="titulo-dialogo">${titulo}</h2><span class="redondo"></span></header>
    <div class="campos">${html}</div><p class="error" role="alert" hidden></p>${guardar ? `<button class="boton" type="submit">${boton}</button>` : ''}</form>`;
  const f = $('form', dlg);
  f.onsubmit = async ev => {
    ev.preventDefault();
    const b = $('[type=submit]', f);
    if (!guardar || b.disabled) return;
    const er = $('.error', f);
    er.hidden = true; b.disabled = true;
    try { await guardar(f); dlg.close(); }
    catch (err) { er.textContent = err.message; er.hidden = false; er.scrollIntoView({ block: 'nearest' }); b.disabled = false; }
  };
  if (!dlg.open) dlg.showModal();
  dlg.scrollTop = 0;
  return f;
}
dlg.addEventListener('close', () => {
  if (dlg.open) return; // el evento llega tarde: si ya se abrió otro diálogo, no hay que vaciarlo
  document.body.append($('#aviso'));
  dlg.innerHTML = '';
  const seguir = alCerrar;
  alCerrar = null;
  seguir?.();
});

const opciones = (lista, elegido) => lista.map(([v, t]) => `<option value="${v}" ${v === elegido ? 'selected' : ''}>${esc(t)}</option>`).join('');
const monedas = elegida => opciones(Object.entries(MONEDAS).map(([k, t]) => [k, `${k} · ${t}`]), elegida);

function dialogoGrupo(id) {
  const g = id && store.leer().grupos[id];
  const filas = g ? miembros(g) : [{ id: nuevoId(), nombre: '' }, { id: nuevoId(), nombre: '' }];
  const usados = new Set(g ? Object.values(g.gastos).flatMap(x => [x.pagador, ...Object.keys(x.para)]) : []);
  const conGastos = usados.size > 0;
  const fila = (m, i) => `<li data-mid="${m.id}"><input name="nombre-m" maxlength="30" autocomplete="off" placeholder="${!g && i === 0 ? 'Tu nombre' : 'Nombre'}" aria-label="Nombre" value="${esc(m.nombre)}">
    <input name="alias" maxlength="40" autocapitalize="none" autocomplete="off" spellcheck="false" placeholder="Alias (opcional)" aria-label="Alias para transferirle" value="${esc(m.alias)}">
    <button type="button" class="redondo" data-quitar aria-label="Quitar" ${usados.has(m.id) ? 'disabled title="Tiene gastos cargados"' : ''}>${ico('cerrar')}</button></li>`;
  const emoji = g?.emoji || EMOJIS[0];
  const f = abrir(g ? 'Editar grupo' : 'Nuevo grupo', `
    <label>Nombre<input name="nombre" maxlength="50" autocomplete="off" placeholder="Finde en la costa" value="${esc(g?.nombre)}"></label>
    <fieldset><legend>Ícono</legend><div class="emojis">${[...new Set([emoji, ...EMOJIS])].map(e => `<label><input type="radio" name="emoji" value="${esc(e)}" ${e === emoji ? 'checked' : ''}><span>${esc(e)}</span></label>`).join('')}</div></fieldset>
    <label>Moneda del grupo<select name="moneda" ${conGastos ? 'disabled' : ''}>${monedas(g?.moneda || 'ARS')}</select>${conGastos ? '<small>No se puede cambiar con gastos cargados. Cada gasto puede ir en otra moneda.</small>' : ''}</label>
    <fieldset><legend>Integrantes</legend><ul class="integrantes">${filas.map(fila).join('')}</ul><button type="button" class="chico" data-sumar>${ico('mas')}Agregar persona</button>
    <small>El alias o CBU aparece al lado del pago, listo para copiar.${g?.compartido ? ' Lo ve todo el grupo.' : ''}</small></fieldset>
    ${g ? `<button type="button" class="peligro" data-a="quitar-grupo">Sacar este grupo de mi lista</button>` : ''}`, {
    boton: g ? 'Guardar' : 'Crear grupo',
    guardar() {
      const nombreG = f.nombre.value.trim();
      const lista = [...f.querySelectorAll('.integrantes li')].map((li, i) => ({ id: li.dataset.mid, i, nombre: $('[name=nombre-m]', li).value.trim(), alias: $('[name=alias]', li).value.trim() }));
      if (!nombreG) throw new Error('Ponele un nombre al grupo.');
      if (lista.some(m => !m.nombre && (m.alias || usados.has(m.id)))) throw new Error('Hay un integrante sin nombre.');
      if (!g && !lista[0]?.nombre) throw new Error('Poné tu nombre en el primer lugar.');
      const llenos = lista.filter(m => m.nombre);
      if (llenos.length < 2) throw new Error('Hacen falta al menos dos personas.');
      if (new Set(llenos.map(m => m.nombre.toLowerCase())).size < llenos.length) throw new Error('Hay dos personas con el mismo nombre.');
      if (!g) {
        const nuevo = store.crearGrupo({ nombre: nombreG, emoji: f.emoji.value, moneda: f.moneda.value, yo: llenos[0].id,
          miembros: Object.fromEntries(llenos.map(m => [m.id, { nombre: m.nombre, alias: m.alias, orden: m.i + 1 }])) });
        location.hash = `g/${nuevo}`;
        return;
      }
      for (const [campo, valor] of [['nombre', nombreG], ['emoji', f.emoji.value], ['moneda', f.moneda.value]]) if (valor !== g[campo]) store.cambiarDato(id, campo, valor);
      const maximo = Math.max(0, ...miembros(g).map(m => m.orden));
      llenos.forEach((m, i) => {
        const antes = g.miembros[m.id];
        if (!antes || antes.nombre !== m.nombre || (antes.alias || '') !== m.alias) store.guardarMiembro(id, m.id, { ...m, orden: antes?.orden ?? maximo + i + 1 });
      });
      for (const m of filas) if (!llenos.some(x => x.id === m.id) && !usados.has(m.id)) store.borrarMiembro(id, m.id);
    },
  });
  const ul = $('.integrantes', f);
  f.addEventListener('click', ev => {
    if (ev.target.closest('[data-sumar]')) {
      ul.insertAdjacentHTML('beforeend', fila({ id: nuevoId(), nombre: '' }, 1));
      $('input', ul.lastElementChild).focus();
    }
    ev.target.closest('[data-quitar]')?.closest('li').remove();
  });
}

function dialogoGasto(id, gid) {
  const { grupos, yo } = store.leer(), g = grupos[id], x = g.gastos[gid], gente = miembros(g);
  const recientes = Object.values(g.gastos).sort((a, b) => b.creado - a.creado);
  const ultimoCambio = m => recientes.find(y => y.moneda === m && m !== g.moneda)?.cambio;
  // Lo elegido se guarda por modo: cambiar de "partes" a "iguales" y volver no borra lo cargado.
  const dentro = new Set(x ? Object.keys(x.para) : gente.map(m => m.id));
  const pesos = x?.modo === 'partes' ? { ...x.para } : {}, exactos = x?.modo === 'exacto' ? Object.fromEntries(Object.entries(x.para).map(([k, v]) => [k, paraEditar(v)])) : {};
  let catTocada = Boolean(x);
  const pagador = x?.pagador || yo[id] || gente[0].id;
  const destino = x?.tipo === 'pago' ? Object.keys(x.para)[0] : gente.find(m => m.id !== pagador)?.id;
  const radios = (campo, lista, elegido) => `<div class="tira">${lista.map(([v, t]) => `<label><input type="radio" name="${campo}" value="${v}" ${v === elegido ? 'checked' : ''}><span>${t}</span></label>`).join('')}</div>`;
  const personas = elegida => opciones(gente.map(m => [m.id, m.nombre + (m.id === yo[id] ? ' (vos)' : '')]), elegida);
  const f = abrir(x ? 'Editar' : 'Agregar', `
    ${radios('tipo', [['gasto', 'Gasto'], ['ingreso', 'Ingreso'], ['pago', 'Pago']], x?.tipo || 'gasto')}
    <div class="importe"><input name="monto" inputmode="decimal" autocomplete="off" placeholder="0" aria-label="Monto" value="${paraEditar(x?.monto)}">
      <select name="moneda" aria-label="Moneda">${opciones(Object.keys(MONEDAS).map(k => [k, k]), x?.moneda || g.moneda)}</select></div>
    <label data-ver="cambio">Cambio: 1 <span data-otra></span> en ${g.moneda}<input name="cambio" inputmode="decimal" autocomplete="off" placeholder="1450" value="${x && x.moneda !== g.moneda ? String(x.cambio).replace('.', ',') : ''}"><small data-convertido></small></label>
    <label data-ver="titulo"><span data-pregunta></span><input name="titulo" maxlength="80" autocomplete="off" placeholder="Súper, nafta, birras" value="${esc(x && x.tipo !== 'pago' ? x.titulo : '')}"></label>
    <label data-ver="cat">Categoría<select name="cat">${opciones(Object.entries(CATEGORIAS).map(([k, c]) => [k, `${c[0]} ${c[1]}`]), x?.cat || 'otros')}</select></label>
    <div class="dos"><label><span data-quien></span><select name="pagador">${personas(pagador)}</select></label>
      <label data-ver="destino">A quién<select name="destino">${personas(destino)}</select></label>
      <label>Fecha<input type="date" name="fecha" value="${x?.fecha || hoyISO()}"></label></div>
    <fieldset data-ver="reparto"><legend>Cómo se reparte</legend>${radios('modo', [['iguales', 'Iguales'], ['partes', 'Por partes'], ['exacto', 'Montos']], x?.modo || 'iguales')}
      <ul class="reparto"></ul><p class="suave" data-falta></p></fieldset>
    ${x ? '<button type="button" class="peligro" data-borrar>Borrar</button>' : ''}`, {
    guardar() {
      const y = armar();
      if (!(y.monto > 0)) throw new Error('Poné un monto válido.');
      if (!(y.cambio > 0)) throw new Error('Poné a cuánto está el cambio.');
      if (y.tipo !== 'pago' && !y.titulo) throw new Error('Poné en qué fue.');
      if (!y.fecha) throw new Error('Elegí la fecha.');
      if (y.tipo === 'pago' && y.para[y.pagador]) throw new Error('El pago tiene que ser entre dos personas distintas.');
      if (!Object.keys(y.para).length) throw new Error('Elegí al menos una persona para repartir.');
      if (y.modo === 'exacto') {
        if (Object.values(y.para).some(Number.isNaN)) throw new Error('Hay un monto del reparto que no se entiende.');
        const dif = y.monto - Object.values(y.para).reduce((a, b) => a + b, 0);
        if (dif) throw new Error(`Los montos no suman el total: ${dif > 0 ? 'faltan' : 'sobran'} ${plata(dif, y.moneda)}.`);
      }
      if (!store.guardarGasto(id, y)) throw new Error('No se pudo guardar: revisá los datos.');
      if (ruta().solapa !== 'gastos') avisar('Guardado.');
    },
  });

  function armar() {
    const tipo = f.tipo.value, modo = tipo === 'pago' ? 'iguales' : f.modo.value, moneda = f.moneda.value;
    let para = {};
    if (tipo === 'pago') para = { [f.destino.value]: 1 };
    else for (const m of gente) {
      if (modo === 'iguales' && dentro.has(m.id)) para[m.id] = 1;
      if (modo === 'partes' && (pesos[m.id] ?? 1) > 0) para[m.id] = pesos[m.id] ?? 1;
      if (modo === 'exacto' && exactos[m.id]?.trim()) { const c = aCentavos(exactos[m.id]); if (c !== 0) para[m.id] = c; }
    }
    return { id: x?.id || nuevo, tipo, modo, moneda, para, monto: aCentavos(f.monto.value), cambio: moneda === g.moneda ? 1 : aNumero(f.cambio.value),
      titulo: tipo === 'pago' ? `${nombre(g, f.pagador.value)} → ${nombre(g, f.destino.value)}` : f.titulo.value.trim(),
      cat: f.cat.value, pagador: f.pagador.value, fecha: f.fecha.value, creado: x?.creado || Date.now() };
  }
  const nuevo = nuevoId();

  function pintarReparto() {
    const modo = f.modo.value;
    $('.reparto', f).innerHTML = gente.map(m => {
      const p = pesos[m.id] ?? 1;
      if (modo === 'iguales') return `<li><label><input type="checkbox" data-dentro="${m.id}" ${dentro.has(m.id) ? 'checked' : ''}>${esc(m.nombre)}</label><output data-toca="${m.id}"></output></li>`;
      if (modo === 'partes') return `<li><span>${esc(m.nombre)}</span><output data-toca="${m.id}"></output><span class="pasos"><button type="button" data-paso="-1" data-mid="${m.id}" aria-label="Menos partes para ${esc(m.nombre)}">−</button><b>${p}</b><button type="button" data-paso="1" data-mid="${m.id}" aria-label="Más partes para ${esc(m.nombre)}">+</button></span></li>`;
      return `<li><span>${esc(m.nombre)}</span><input data-exacto="${m.id}" inputmode="decimal" autocomplete="off" placeholder="0" aria-label="Monto de ${esc(m.nombre)}" value="${esc(exactos[m.id])}"></li>`;
    }).join('');
    actualizar();
  }
  function actualizar() {
    const y = armar(), otra = y.moneda !== g.moneda;
    const ver = { cambio: otra, titulo: y.tipo !== 'pago', cat: y.tipo === 'gasto', destino: y.tipo === 'pago', reparto: y.tipo !== 'pago' };
    for (const [k, v] of Object.entries(ver)) $(`[data-ver=${k}]`, f).hidden = !v;
    $('[data-pregunta]', f).textContent = y.tipo === 'ingreso' ? '¿De qué es la plata?' : '¿En qué fue?';
    $('[data-quien]', f).textContent = y.tipo === 'ingreso' ? 'Quién la recibió' : 'Quién pagó';
    $('[data-otra]', f).textContent = y.moneda;
    $('[data-convertido]', f).textContent = otra && y.monto > 0 && y.cambio > 0 ? `Son ${plata(enGrupo(y), g.moneda)}` : '';
    const toca = y.monto > 0 && y.modo !== 'exacto' ? partes({ ...y, cambio: 1 }) : {};
    f.querySelectorAll('[data-toca]').forEach(o => { o.textContent = toca[o.dataset.toca] ? plata(toca[o.dataset.toca], y.moneda) : ''; });
    let falta = '';
    if (y.modo === 'exacto' && y.monto > 0) {
      const dif = y.monto - Object.values(y.para).reduce((a, b) => a + (b || 0), 0);
      falta = dif ? `${dif > 0 ? 'Faltan' : 'Sobran'} ${plata(dif, y.moneda)}` : 'Suma justo.';
    }
    $('[data-falta]', f).textContent = falta;
  }
  f.addEventListener('input', ev => {
    const t = ev.target;
    if (t.name === 'titulo' && !catTocada) f.cat.value = adivinarCategoria(t.value);
    if (t.name === 'cat') catTocada = true;
    if (t.name === 'moneda' && !f.cambio.value && ultimoCambio(t.value)) f.cambio.value = String(ultimoCambio(t.value)).replace('.', ',');
    if (t.dataset.dentro) dentro[t.checked ? 'add' : 'delete'](t.dataset.dentro);
    if (t.dataset.exacto) exactos[t.dataset.exacto] = t.value;
    if (t.name === 'modo') pintarReparto(); else actualizar();
  });
  f.addEventListener('click', ev => {
    const b = ev.target.closest('[data-paso]');
    if (b) {
      const v = pesos[b.dataset.mid] = Math.min(99, Math.max(0, (pesos[b.dataset.mid] ?? 1) + Number(b.dataset.paso)));
      $('b', b.parentElement).textContent = v;
      actualizar();
    }
    if (ev.target.closest('[data-borrar]')) {
      dlg.close();
      store.borrarGasto(id, gid);
      avisar('Borrado.', () => store.guardarGasto(id, x));
    }
  });
  pintarReparto();
  if (!x) f.monto.focus();
}

function dialogoQuienSoy(id, titulo = '¿Quién sos en el grupo?') {
  const g = store.leer().grupos[id];
  abrir(titulo, `<ul class="lista">${miembros(g).map(m => `<li><button type="button" class="gasto" data-a="soy" data-id="${m.id}">${cara(g, m.id)}<span class="cuerpo"><b>${esc(m.nombre)}</b></span></button></li>`).join('')}</ul>
    <p class="suave">Si no estás en la lista, cerrá esto y sumate desde el nombre del grupo, arriba.</p>`);
}

function dialogoAjustes() {
  abrir('Ajustes', `<p>Tus grupos se guardan en este dispositivo. Bajá un respaldo de vez en cuando por si cambiás de celu.</p>
    <button type="button" class="boton claro" data-a="exportar">Descargar respaldo</button>
    <label class="boton claro">Importar respaldo<input type="file" accept="application/json,.json" hidden data-importar></label>`);
}
dlg.addEventListener('change', async ev => {
  if (!ev.target.matches('[data-importar]') || !ev.target.files[0]) return;
  try {
    const n = store.importar(JSON.parse(await ev.target.files[0].text()));
    dlg.close();
    avisar(n === 1 ? 'Se importó 1 grupo.' : `Se importaron ${n} grupos.`);
  } catch (err) { avisar(err instanceof SyntaxError ? 'El archivo no es un respaldo de Vaquita.' : err.message); }
});

// ---------- Compartir ----------
const enlace = id => `${location.origin}${location.pathname}#unirse/${id}`;
function invitar(id) {
  const g = store.leer().grupos[id];
  if (demo || !hayNube) { avisar('Falta conectar la nube para invitar. Por ahora podés mandar los saldos desde la solapa Saldos.'); return; }
  const mandarEnlace = () => mandar({ title: 'Vaquita', text: `Sumate a «${g.nombre}» en Vaquita:`, url: enlace(id) }, 'Enlace copiado.');
  if (g.compartido) { mandarEnlace(); return; }
  abrir('Compartir grupo', `<p>«${esc(g.nombre)}» se va a subir a la nube. Todos los que tengan el enlace van a poder ver y editar los gastos, los nombres y los alias.</p>`, {
    boton: 'Compartir y crear enlace',
    // El menú de compartir de iOS exige un toque reciente: después de subir, se ofrece un botón nuevo.
    async guardar() {
      await store.compartir(id);
      alCerrar = () => abrir('Listo', `<p>El grupo ya está compartido. Mandales el enlace.</p><button type="button" class="boton" data-a="mandar-enlace">${ico('compartir')}Mandar enlace</button>`);
    },
  });
}
let uniendo = '';
async function pintarUnirse(id) {
  if (store.leer().grupos[id]) { location.replace(`#g/${id}`); return; }
  if (uniendo === id) return;
  uniendo = id;
  app.innerHTML = '<p class="vacio">Abriendo el grupo…</p>';
  try {
    if (demo || !hayNube) throw new Error('Esta copia de Vaquita no tiene la nube conectada.');
    await store.unirse(id);
    if (ruta().id !== id) return;
    // El cambio de pantalla cierra los diálogos: la pregunta se abre después.
    addEventListener('hashchange', () => dialogoQuienSoy(id), { once: true });
    location.replace(`#g/${id}`);
  } catch (err) {
    console.error(err);
    app.innerHTML = `<section class="tapa">${MANCHAS}<h2>No se pudo abrir el grupo</h2><p>${esc(err.message)}</p></section><div class="acciones"><button class="boton" data-a="reintentar">Reintentar</button><a class="boton claro" href="#">Ir a mis grupos</a></div>`;
  } finally { uniendo = ''; }
}
function textoSaldos(g) {
  const pagos = pagosParaSaldar(saldos(g));
  return `${g.emoji} ${g.nombre}\nTotal: ${plata(resumen(g).total, g.moneda)}\n\nPara quedar a mano:\n${pagos.map(p => `• ${nombre(g, p.de)} le paga ${plata(p.monto, g.moneda)} a ${nombre(g, p.a)}${g.miembros[p.a].alias ? ` (alias: ${g.miembros[p.a].alias})` : ''}`).join('\n')}`;
}

// ---------- Acciones ----------
const acciones = {
  cerrar: () => dlg.close(),
  ajustes: dialogoAjustes,
  'nuevo-grupo': () => dialogoGrupo(),
  'editar-grupo': id => dialogoGrupo(id),
  'nuevo-gasto': id => dialogoGasto(id),
  'editar-gasto': (id, b) => dialogoGasto(id, b.dataset.id),
  'quien-soy': id => dialogoQuienSoy(id),
  soy(id, b) { store.soy(id, b.dataset.id); dlg.close(); },
  invitar,
  'mandar-enlace'(id) { dlg.close(); mandar({ title: 'Vaquita', text: `Sumate a «${store.leer().grupos[id].nombre}» en Vaquita:`, url: enlace(id) }, 'Enlace copiado.'); },
  reintentar: () => pintar(),
  async 'copiar-alias'(id, b) {
    try { await navigator.clipboard.writeText(b.dataset.alias); avisar('Alias copiado.'); } catch { avisar('No se pudo copiar.'); }
  },
  saldar(id, b) {
    const g = store.leer().grupos[id], p = pagosParaSaldar(saldos(g))[b.dataset.i], gid = nuevoId();
    store.guardarGasto(id, { id: gid, tipo: 'pago', titulo: `${nombre(g, p.de)} → ${nombre(g, p.a)}`, cat: 'otros', monto: p.monto, moneda: g.moneda, cambio: 1, pagador: p.de, modo: 'iguales', para: { [p.a]: 1 }, fecha: hoyISO(), creado: Date.now() });
    avisar('Pago anotado.', () => store.borrarGasto(id, gid));
  },
  'mandar-saldos'(id) { mandar({ text: textoSaldos(store.leer().grupos[id]) }, 'Copiado: pegalo en el chat.'); },
  'pegar-enlace'() {
    const f = abrir('Unirme a un grupo', '<label>Enlace que te mandaron<input name="enlace" autocomplete="off" autocapitalize="none" spellcheck="false"></label>', {
      boton: 'Unirme',
      guardar() {
        const id = f.enlace.value.match(/unirse\/([A-Za-z0-9]{24})(?![A-Za-z0-9])/)?.[1];
        if (!id) throw new Error('Ese enlace no es de Vaquita.');
        location.hash = `unirse/${id}`;
      },
    });
  },
  'quitar-grupo'(id) {
    const g = store.leer().grupos[id];
    if (!confirm(g.compartido ? 'Se saca de tu lista. Los demás lo siguen viendo y podés volver con el enlace.' : 'Este grupo está solo en este dispositivo: se borra para siempre. ¿Seguir?')) return;
    dlg.close();
    location.hash = '';
    store.quitarGrupo(id);
  },
  exportar() {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(store.exportar())], { type: 'application/json' }));
    a.download = `vaquita-respaldo-${hoyISO()}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  },
};
document.addEventListener('click', ev => {
  const b = ev.target.closest('[data-a]');
  if (b) acciones[b.dataset.a]?.(ruta().id, b);
});
addEventListener('hashchange', () => { if (dlg.open) dlg.close(); pintar(); });
addEventListener('storage', () => { if (!demo) store.recargar(); });

pintar();
store.sincronizar();
if (!demo) navigator.storage?.persist?.();
if ('serviceWorker' in navigator && !['localhost', '127.0.0.1'].includes(location.hostname)) navigator.serviceWorker.register('sw.js');
