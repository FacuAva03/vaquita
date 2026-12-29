export const MONEDAS = { ARS: 'Peso argentino', USD: 'Dólar', EUR: 'Euro', BRL: 'Real', UYU: 'Peso uruguayo', CLP: 'Peso chileno', PYG: 'Guaraní', BOB: 'Boliviano', PEN: 'Sol', COP: 'Peso colombiano', MXN: 'Peso mexicano', GBP: 'Libra' };
export const EMOJIS = ['🏖️', '🏔️', '🏠', '🍖', '🎉', '✈️', '🚗', '⚽', '🎁', '💼', '❤️', '🐄'];

// La categoría se adivina por el título; se puede cambiar a mano.
export const CATEGORIAS = {
  comida: ['🍽️', 'Comida', /asad|carne|comid|cena|almuerz|desayun|pizza|empanad|restaur|hambur|sushi|helad|merienda|caf[eé]|lomito|choripan|parrilla|delivery|pedidosya/],
  super: ['🛒', 'Súper', /s[uú]per|mercado|almac[eé]n|verdul|carnicer|kiosco|coto|carrefour|disco|jumbo|d[ií]a\b|pan\b|hielo|carb[oó]n/],
  bebidas: ['🍻', 'Bebidas', /birra|cerve|vino|fernet|bebid|trago|gaseos|coca|bar\b|escabio|gin\b/],
  transporte: ['🚗', 'Transporte', /nafta|uber|taxi|cabify|didi|peaje|combust|estacion|auto|colectivo|bondi|tren|gnc|remis/],
  alojamiento: ['🏠', 'Alojamiento', /alquil|hotel|airbnb|caba[ñn]a|hostel|departam|depto|camping|expensas/],
  viaje: ['✈️', 'Viaje', /vuelo|avi[oó]n|pasaje|excursi|valija|micro/],
  salidas: ['🎟️', 'Salidas', /entrada|cine|boliche|recital|teatro|fiesta|cancha|f[uú]tbol|p[aá]del|museo/],
  servicios: ['💡', 'Servicios', /luz|gas\b|internet|agua|wifi|netflix|spotify|limpieza|celular/],
  regalos: ['🎁', 'Regalos', /regal|cumple|torta/],
  salud: ['💊', 'Salud', /farmac|remedio|m[eé]dic/],
  otros: ['🧾', 'Otros', null],
};
export function adivinarCategoria(titulo) {
  const t = titulo.toLowerCase();
  return Object.keys(CATEGORIAS).find(k => CATEGORIAS[k][2]?.test(t)) || 'otros';
}

export function hoyISO(dias = 0) {
  const d = new Date();
  d.setDate(d.getDate() + dias);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function datosDemo() {
  const g = (id, dias, titulo, cat, monto, pagador, para, mas = {}) => [id, { tipo: 'gasto', titulo, cat, monto: monto * 100, moneda: 'ARS', cambio: 1, pagador, modo: 'iguales', para: Object.fromEntries(para.map(x => [x, 1])), fecha: hoyISO(dias), creado: 1e12 + dias * 1e6, ...mas }];
  const t = ['ana1', 'beto', 'caro', 'dani'];
  return {
    yo: { 'demo-costa': 'ana1', 'demo-asado': 'yo01' },
    grupos: {
      'demo-costa': {
        nombre: 'Finde en la costa', emoji: '🏖️', moneda: 'ARS', creado: 2,
        miembros: { ana1: { nombre: 'Ana', orden: 1, alias: 'ana.ejemplo' }, beto: { nombre: 'Beto', orden: 2, alias: 'beto.ejemplo' }, caro: { nombre: 'Caro', orden: 3 }, dani: { nombre: 'Dani', orden: 4 } },
        gastos: Object.fromEntries([
          g('gas1', -3, 'Cabaña, 2 noches', 'alojamiento', 180000, 'ana1', t),
          g('gas2', -3, 'Nafta de ida', 'transporte', 52000, 'beto', t),
          g('gas3', -2, 'Súper', 'super', 74350, 'caro', t),
          g('gas4', -2, 'Birras', 'bebidas', 21000, 'dani', ['ana1', 'beto', 'dani']),
          g('gas5', -1, 'Excursión en lancha', 'viaje', 60, 'beto', ['ana1', 'beto'], { moneda: 'USD', cambio: 1450 }),
          g('gas6', 0, 'Caro → Ana', 'otros', 20000, 'caro', ['ana1'], { tipo: 'pago' }),
        ]),
      },
      'demo-asado': {
        nombre: 'Asado del viernes', emoji: '🍖', moneda: 'ARS', creado: 1,
        miembros: { yo01: { nombre: 'Ana', orden: 1 }, fede: { nombre: 'Fede', orden: 2 }, lula: { nombre: 'Lula', orden: 3 } },
        gastos: Object.fromEntries([g('asa1', -8, 'Carne y carbón', 'comida', 48000, 'fede', ['yo01', 'fede', 'lula'])]),
      },
    },
  };
}
