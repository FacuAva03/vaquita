import test from 'node:test';
import assert from 'node:assert/strict';
import { aCentavos, repartir, partes, saldos, pagosParaSaldar, resumen } from '../js/calculos.js';
import { sanearGrupo } from '../js/sanear.js';
import { adivinarCategoria, datosDemo } from '../js/datos.js';

const suma = o => Object.values(o).reduce((a, b) => a + b, 0);
const m = Object.fromEntries(['aaaa', 'bbbb', 'cccc'].map(x => [x, { nombre: x }]));
const gasto = o => ({ monto: 10000, pagador: 'aaaa', modo: 'iguales', para: { aaaa: 1, bbbb: 1, cccc: 1 }, fecha: '2026-12-29', ...o });
const grupo = (...gs) => sanearGrupo({ nombre: 'x', miembros: m, gastos: Object.fromEntries(gs.map((g, i) => [`gas${i}`, g])) });

test('lee montos como se escriben acá', () => {
  for (const [t, c] of [['1.234,50', 123450], ['1234,5', 123450], ['1234.5', 123450], ['1.234', 123400], ['1.234.567', 123456700], ['$ 500', 50000], ['0,1', 10], ['0.125', 13]]) assert.equal(aCentavos(t), c, t);
  for (const t of ['', 'abc', '-5', '1,2,3', '.']) assert.ok(Number.isNaN(aCentavos(t)), t);
});
test('el reparto siempre suma el total', () => {
  assert.deepEqual(Object.values(repartir(10000, { a: 1, b: 1, c: 1 })).sort(), [3333, 3333, 3334]);
  for (let i = 0; i < 3000; i++) {
    const n = 1 + i % 9, total = Math.floor(Math.random() * 1e9);
    const r = repartir(total, Object.fromEntries(Array.from({ length: n }, (_, k) => ['p' + k, 1 + Math.floor(Math.random() * 5)])), 's' + i);
    assert.equal(suma(r), total);
    assert.ok(Object.values(r).every(Number.isInteger));
  }
});
test('partes y montos exactos', () => {
  assert.deepEqual(partes({ id: 'x', ...gasto({ modo: 'partes', para: { aaaa: 3, bbbb: 1 } }) }), { aaaa: 7500, bbbb: 2500 });
  assert.deepEqual(partes({ id: 'x', ...gasto({ modo: 'exacto', para: { aaaa: 1234, bbbb: 8766 } }) }), { aaaa: 1234, bbbb: 8766 });
});
test('gasto, ingreso, pago y otra moneda', () => {
  assert.deepEqual(saldos(grupo(gasto({ monto: 9000 }))), { aaaa: 6000, bbbb: -3000, cccc: -3000 });
  assert.deepEqual(saldos(grupo(gasto({ monto: 9000, tipo: 'ingreso' }))), { aaaa: -6000, bbbb: 3000, cccc: 3000 });
  const g = grupo(gasto({ monto: 9000 }), gasto({ monto: 3000, tipo: 'pago', pagador: 'bbbb', para: { aaaa: 1 } }));
  assert.deepEqual(saldos(g), { aaaa: 3000, bbbb: 0, cccc: -3000 });
  assert.equal(resumen(g).total, 9000);
  assert.deepEqual(saldos(grupo(gasto({ monto: 600, moneda: 'USD', cambio: 1450 }))), { aaaa: 580000, bbbb: -290000, cccc: -290000 });
});
test('los pagos propuestos dejan a todos en cero', () => {
  for (let i = 0; i < 2000; i++) {
    const n = 2 + i % 9, s = {};
    for (let k = 0; k < n; k++) s['p' + k] = Math.floor(Math.random() * 20000) - 10000;
    s.p0 -= suma(s);
    const pagos = pagosParaSaldar(s);
    assert.ok(pagos.length <= n - 1);
    for (const p of pagos) { assert.ok(p.monto > 0); s[p.de] += p.monto; s[p.a] -= p.monto; }
    assert.ok(Object.values(s).every(v => v === 0));
  }
});
test('sanear descarta basura y repone integrantes que faltan', () => {
  const g = sanearGrupo({ nombre: 5, moneda: 'XXX', miembros: { '"><img>': {}, aaaa: { nombre: 'A'.repeat(99) } },
    gastos: { mal1: { monto: -5 }, bien: gasto({ pagador: 'zzzz', cat: 'constructor', fecha: '<b>' }) } });
  assert.deepEqual(Object.keys(g.gastos), ['bien']);
  assert.equal(g.gastos.bien.cat, 'otros');
  assert.equal(g.miembros.zzzz.nombre, 'Alguien');
  assert.equal(g.miembros.aaaa.nombre.length, 30);
  assert.equal(suma(saldos(g)), 0);
});
test('adivina la categoría y la demo cierra en cero', () => {
  assert.equal(adivinarCategoria('Nafta de ida'), 'transporte');
  assert.equal(adivinarCategoria('Fernet y coca'), 'bebidas');
  assert.equal(adivinarCategoria('xyz'), 'otros');
  for (const g of Object.values(datosDemo().grupos)) assert.equal(suma(saldos(sanearGrupo(g))), 0);
});
