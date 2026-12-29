// Adaptador de Firebase. Se carga solo si hay grupos compartidos. Cada grupo es un documento `grupos/{id}`;
// se entra con sesión anónima (sin cuentas) y quien tiene el enlace puede ver y editar, como en Tricount.
import { firebaseConfig } from '../config.js';

const SDK = 'https://www.gstatic.com/firebasejs/11.0.2';
export const hayNube = Boolean(firebaseConfig.apiKey);

const conTope = promesa => Promise.race([
  promesa.catch(err => {
    console.error(err);
    throw new Error({ 'permission-denied': 'La nube rechazó el pedido.', 'resource-exhausted': 'La nube llegó al límite gratis de hoy. Probá mañana.' }[err.code]
      || 'No se pudo conectar con la nube. Probá de nuevo en un rato.');
  }),
  new Promise((_, mal) => setTimeout(() => mal(new Error('No hay conexión. Probá de nuevo en un rato.')), 15000))]);

export async function abrirNube() {
  const [appMod, auth, fs] = await Promise.all(['app', 'auth', 'firestore'].map(m => import(`${SDK}/firebase-${m}.js`)));
  const app = appMod.getApps()[0] || appMod.initializeApp(firebaseConfig);
  let sesion;
  try { sesion = auth.initializeAuth(app, { persistence: [auth.indexedDBLocalPersistence, auth.browserLocalPersistence] }); }
  catch { sesion = auth.getAuth(app); }
  await sesion.authStateReady();
  if (!sesion.currentUser) await conTope(auth.signInAnonymously(sesion));
  const db = fs.getFirestore(app);
  const ref = id => fs.doc(db, 'grupos', id);
  return {
    async leer(id) { const s = await conTope(fs.getDocFromServer(ref(id))); return s.exists() ? s.data() : null; },
    crear: (id, datos) => conTope(fs.setDoc(ref(id), datos)),
    // Sin señal, la promesa queda esperando y se resuelve cuando el servidor confirma.
    escribir: (id, ruta, valor) => fs.updateDoc(ref(id), new fs.FieldPath(...ruta), valor === null ? fs.deleteField() : valor),
    escuchar: (id, fn, mal) => fs.onSnapshot(ref(id), s => s.exists() && fn(s.data()), mal),
  };
}
