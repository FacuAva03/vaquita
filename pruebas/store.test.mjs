// Dos celulares contra una nube simulada en memoria. No prueba Firebase en sí, sino la sincronización de la app.
import test from 'node:test';
import assert from 'node:assert/strict';
import { crearStore } from '../js/store.js';

const copia = x => JSON.parse(JSON.stringify(x));
function servidor() {
  const docs = {}, oyentes = [];
  const avisar = id => oyentes.filter(o => o.id === id).forEach(o => o.fn(copia(docs[id])));
  return { docs, abrir: ctl => async () => ({
    leer: async id => (docs[id] ? copia(docs[id]) : null),
    crear: async (id, d) => { docs[id] = copia(d); },
    async escribir(id, [a, b], v) {
      if (ctl.corte) await ctl.corte;
      if (ctl.falla) throw new Error('permiso');
      if (b === undefined) docs[id][a] = v; else if (v === null) delete docs[id][a][b]; else docs[id][a][b] = copia(v);
      avisar(id);
    },
    escuchar(id, fn) { const o = { id, fn }; oyentes.push(o); fn(copia(docs[id])); return () => oyentes.splice(oyentes.indexOf(o), 1); },
  }) };
}
const memoria = () => { const d = {}; return { getItem: k => d[k] ?? null, setItem: (k, v) => { d[k] = v; } }; };
const espera = () => new Promise(r => setTimeout(r, 5));
const g = (id, monto) => ({ id, monto, titulo: id, pagador: 'aaaa', para: { aaaa: 1, bbbb: 1 }, modo: 'iguales', moneda: 'ARS', cambio: 1, fecha: '2026-12-29' });
const base = { nombre: 'Viaje', emoji: '🏖️', moneda: 'ARS', miembros: { aaaa: { nombre: 'A' }, bbbb: { nombre: 'B' } }, yo: 'aaaa' };

test('compartir, unirse y verse los cambios', async () => {
  const s = servidor(), a = crearStore({ guardado: memoria(), abrirNube: s.abrir({}) }), b = crearStore({ guardado: memoria(), abrirNube: s.abrir({}) });
  const id = a.crearGrupo(base);
  assert.match(id, /^[A-Za-z0-9]{24}$/);
  a.guardarGasto(id, g('gas1', 100));
  assert.deepEqual(s.docs, {}, 'nada sale del celu antes de compartir');
  await a.compartir(id);
  assert.ok(!('compartido' in s.docs[id]) && !('yo' in s.docs[id]));
  await b.unirse(id);
  b.guardarGasto(id, g('gas2', 200)); a.guardarGasto(id, g('gas3', 300)); await espera();
  for (const x of [a, b]) assert.deepEqual(Object.keys(x.leer().grupos[id].gastos).sort(), ['gas1', 'gas2', 'gas3']);
  a.borrarGasto(id, 'gas2'); await espera();
  assert.ok(!b.leer().grupos[id].gastos.gas2);
  b.quitarGrupo(id); assert.ok(s.docs[id] && a.leer().grupos[id]);
  await assert.rejects(b.unirse('NoExisteNoExisteNoExiste'), /no existe/);
});
test('sin señal: no se pierde al cerrar ni lo pisa lo que llega', async () => {
  const s = servidor(), mem = memoria(), b = crearStore({ guardado: memoria(), abrirNube: s.abrir({}) });
  const ctl = {}, a = crearStore({ guardado: mem, abrirNube: s.abrir(ctl) });
  const id = a.crearGrupo(base); await a.compartir(id); await b.unirse(id);
  ctl.corte = new Promise(() => {});
  a.guardarGasto(id, g('gas1', 100)); b.guardarGasto(id, g('gas2', 200)); await espera();
  assert.deepEqual(Object.keys(a.leer().grupos[id].gastos).sort(), ['gas1', 'gas2']);
  assert.ok(!s.docs[id].gastos.gas1);
  const a2 = crearStore({ guardado: mem, abrirNube: s.abrir({}) });
  await a2.sincronizar(); await espera();
  assert.ok(s.docs[id].gastos.gas1 && b.leer().grupos[id].gastos.gas1);
  assert.equal(a2.leer().pendientes.length, 0);
});
test('un cambio rechazado avisa y no traba la cola en un bucle', async () => {
  const s = servidor(), ctl = {}, errores = [];
  const a = crearStore({ guardado: memoria(), abrirNube: s.abrir(ctl), alError: t => errores.push(t) });
  const id = a.crearGrupo(base); await a.compartir(id);
  ctl.falla = true; a.guardarGasto(id, g('gas1', 100)); await espera();
  assert.equal(errores.length, 1); assert.equal(a.leer().pendientes.length, 1);
});
test('respaldo: ida y vuelta', () => {
  const a = crearStore({ guardado: memoria() }), b = crearStore({ guardado: memoria() });
  const id = a.crearGrupo(base); a.guardarGasto(id, g('gas1', 100));
  assert.equal(b.importar(copia(a.exportar())), 1);
  assert.deepEqual(b.leer().grupos, a.leer().grupos); assert.equal(b.leer().yo[id], 'aaaa');
  assert.throws(() => b.importar({ formato: 'otro' }));
});
