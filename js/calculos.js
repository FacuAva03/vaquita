// Cuentas de la app. Toda la plata se maneja en centavos enteros: así nunca se pierde ni aparece un centavo.

// "1.234,50", "1234,5", "1234.5" y "1.234" (mil doscientos treinta y cuatro) → número. Si no se entiende, NaN.
export function aNumero(texto) {
  let t = String(texto ?? '').replace(/[\s$]/g, '');
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
  else if (/^[1-9]\d{0,2}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '');
  return /^(\d+\.?\d*|\.\d+)$/.test(t) ? Number(t) : NaN;
}
export const aCentavos = texto => Math.round(aNumero(texto) * 100);

// Reparte un total entero según pesos. Lo que sobra por redondeo va de a un centavo a quien tenga el resto
// más grande; los empates se resuelven según `semilla` (el id del gasto), para que no pague siempre el mismo.
export function repartir(total, pesos, semilla = '') {
  const ids = Object.keys(pesos).filter(id => pesos[id] > 0).sort();
  const suma = ids.reduce((s, id) => s + pesos[id], 0);
  if (!ids.length) return {};
  let h = 0;
  for (const c of semilla) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const giro = h % ids.length;
  const filas = ids.map((id, i) => {
    const exacto = total * pesos[id] / suma;
    const base = Math.floor(exacto + 1e-9);
    return { id, base, resto: exacto - base, turno: (i - giro + ids.length) % ids.length };
  });
  let falta = total - filas.reduce((s, f) => s + f.base, 0);
  const orden = [...filas].sort((a, b) => Math.abs(b.resto - a.resto) > 1e-6 ? b.resto - a.resto : a.turno - b.turno);
  for (let i = 0; falta > 0; i++, falta--) orden[i % orden.length].base++;
  return Object.fromEntries(filas.map(f => [f.id, f.base]));
}

// Total del movimiento en la moneda del grupo.
export const enGrupo = g => Math.round(g.monto * (g.cambio || 1));

// Cuánto le toca a cada uno, en la moneda del grupo.
export function partes(g) {
  const pesos = g.modo === 'iguales' ? Object.fromEntries(Object.keys(g.para).map(id => [id, 1])) : g.para;
  return repartir(enGrupo(g), pesos, g.id);
}

// Saldo de cada integrante: positivo = le deben, negativo = debe. Siempre suman cero.
export function saldos(grupo) {
  const s = Object.fromEntries(Object.keys(grupo.miembros).map(id => [id, 0]));
  for (const g of Object.values(grupo.gastos)) {
    const signo = g.tipo === 'ingreso' ? -1 : 1; // un ingreso es un gasto al revés: quien lo cobró les debe a los demás
    s[g.pagador] += signo * enGrupo(g);
    for (const [id, c] of Object.entries(partes(g))) s[id] -= signo * c;
  }
  return s;
}

// Lista corta de pagos para quedar a mano: primero los que se cancelan justo, después el que más debe
// con el que más tiene a favor. Nunca hacen falta más pagos que integrantes menos uno.
export function pagosParaSaldar(saldo) {
  const deben = [], cobran = [], pagos = [];
  for (const [id, c] of Object.entries(saldo)) {
    if (c < 0) deben.push({ id, c: -c });
    if (c > 0) cobran.push({ id, c });
  }
  const pagar = (d, a, monto) => { pagos.push({ de: d.id, a: a.id, monto }); d.c -= monto; a.c -= monto; };
  for (const d of deben) {
    const justo = cobran.find(a => a.c === d.c && a.c > 0);
    if (justo) pagar(d, justo, d.c);
  }
  for (;;) {
    const mayor = l => l.reduce((m, x) => (x.c > (m?.c ?? 0) ? x : m), null);
    const d = mayor(deben), a = mayor(cobran);
    if (!d || !a) return pagos;
    pagar(d, a, Math.min(d.c, a.c));
  }
}

// Totales del grupo. Los pagos entre integrantes no son gasto; los ingresos restan.
export function resumen(grupo) {
  const r = { total: 0, porCategoria: {}, puso: {}, consumio: {} };
  for (const id of Object.keys(grupo.miembros)) r.puso[id] = r.consumio[id] = 0;
  for (const g of Object.values(grupo.gastos)) {
    if (g.tipo === 'pago') continue;
    const signo = g.tipo === 'ingreso' ? -1 : 1, c = signo * enGrupo(g);
    r.total += c;
    r.puso[g.pagador] += c;
    if (signo > 0) r.porCategoria[g.cat] = (r.porCategoria[g.cat] || 0) + c;
    for (const [id, x] of Object.entries(partes(g))) r.consumio[id] += signo * x;
  }
  return r;
}
