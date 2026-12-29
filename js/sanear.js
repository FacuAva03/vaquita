// Todo lo que entra (nube, respaldo o lo guardado) pasa por acá: los grupos compartidos los escriben otras personas.
import { MONEDAS, CATEGORIAS } from './datos.js';

const ID = /^[A-Za-z0-9-]{4,40}$/;
export const idValido = id => typeof id === 'string' && ID.test(id) && !(id in Object.prototype);
const texto = (v, max) => (typeof v === 'string' ? v : '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max);
const entero = (v, max) => (Number.isFinite(v) && v > 0 ? Math.min(Math.round(v), max) : 0);
const mapa = v => (v && typeof v === 'object' && !Array.isArray(v) ? Object.entries(v).filter(([k]) => idValido(k)) : []);
const TOPE = 1e13; // centavos

export function sanearGasto(id, g) {
  if (!idValido(id) || !g || !idValido(g.pagador)) return null;
  const monto = entero(g.monto, TOPE);
  const para = Object.fromEntries(mapa(g.para).map(([k, v]) => [k, entero(v, TOPE)]).filter(([, v]) => v > 0));
  if (!monto || !Object.keys(para).length) return null;
  return {
    id, monto, para, pagador: g.pagador,
    tipo: ['ingreso', 'pago'].includes(g.tipo) ? g.tipo : 'gasto',
    titulo: texto(g.titulo, 80) || 'Sin título',
    cat: Object.hasOwn(CATEGORIAS, g.cat) ? g.cat : 'otros',
    moneda: Object.hasOwn(MONEDAS, g.moneda) ? g.moneda : 'ARS',
    cambio: Number.isFinite(g.cambio) && g.cambio > 0 && g.cambio < 1e7 ? g.cambio : 1,
    modo: ['partes', 'exacto'].includes(g.modo) ? g.modo : 'iguales',
    fecha: /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(g.fecha) ? g.fecha : '2026-01-01',
    creado: entero(g.creado, 1e14),
  };
}

export function sanearMiembro(m) {
  const limpio = { nombre: texto(m?.nombre, 30) || 'Alguien', orden: entero(m?.orden, 1e14) };
  const alias = texto(m?.alias, 40).replace(/[^\p{L}\p{N}.\-_@ ]/gu, '');
  if (alias) limpio.alias = alias;
  return limpio;
}

export function sanearGrupo(g) {
  if (!g || typeof g !== 'object') return null;
  const miembros = Object.fromEntries(mapa(g.miembros).map(([id, m]) => [id, sanearMiembro(m)]));
  const gastos = Object.fromEntries(mapa(g.gastos).map(([id, x]) => [id, sanearGasto(id, x)]).filter(([, x]) => x));
  // Si alguien borró a un integrante mientras otro le cargaba un gasto, se lo repone para que las cuentas cierren.
  for (const x of Object.values(gastos)) {
    for (const id of [x.pagador, ...Object.keys(x.para)]) miembros[id] ??= sanearMiembro(null);
  }
  return {
    nombre: texto(g.nombre, 50) || 'Grupo', emoji: texto(g.emoji, 8) || '🐄',
    moneda: Object.hasOwn(MONEDAS, g.moneda) ? g.moneda : 'ARS',
    creado: entero(g.creado, 1e14), miembros, gastos,
  };
}
