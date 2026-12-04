const INITIAL = { 'lager-degustacion': 48, 'lager-venta': 96, 'scottish-venta': 48 };
const LABELS = {
  'lager-degustacion': 'Lager · Degustación',
  'lager-venta': 'Lager · Venta',
  'scottish-venta': 'Scottish · Venta',
};
const ROLES = {
  'promotora-1': 'Saray',
  'promotora-2': 'Juliana',
};
const ADMIN_NAME = 'Admin';
const ASSET_BASE = window.ASSET_BASE || '';
const FORCED_ROLE = window.FORCED_ROLE || null;
const REGISTROS_COLLECTION = 'activacion911_registros';

let db = null;
let registros = [];
let dbReady = false;

const viewEl = document.getElementById('view');
const toastEl = document.getElementById('toast');

function showToast(msg){
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => toastEl.classList.remove('show'), 2200);
}

const modalBackdrop = document.getElementById('modalBackdrop');
const modalTitle = document.getElementById('modalTitle');
const modalBody = document.getElementById('modalBody');
const modalYes = document.getElementById('modalYes');
const modalNo = document.getElementById('modalNo');

function showConfirm(title, body, onConfirm){
  modalTitle.textContent = title;
  modalBody.textContent = body;
  modalBackdrop.classList.add('show');
  const cleanup = () => { modalBackdrop.classList.remove('show'); modalYes.onclick = null; modalNo.onclick = null; };
  modalYes.onclick = () => { cleanup(); onConfirm(); };
  modalNo.onclick = cleanup;
}

function bucketOf(r){
  if (r.tipo === 'degustacion') return 'lager-degustacion';
  return r.sabor === 'lager' ? 'lager-venta' : 'scottish-venta';
}

function computeRemaining(){
  const used = { 'lager-degustacion': 0, 'lager-venta': 0, 'scottish-venta': 0 };
  registros.forEach(r => { const b = bucketOf(r); if (used[b] !== undefined) used[b]++; });
  const remaining = {};
  Object.keys(INITIAL).forEach(k => remaining[k] = INITIAL[k] - used[k]);
  return { used, remaining };
}

function escapeHtml(s){
  return String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}

function fmtTime(ts){
  const d = new Date(ts);
  return d.toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' });
}

const DIAS = ['DOMINGO','LUNES','MARTES','MIÉRCOLES','JUEVES','VIERNES','SÁBADO'];
function fmtDay(ts){
  const d = new Date(ts);
  return `${DIAS[d.getDay()]} ${d.getDate()}`;
}

function isToday(ts){
  const d = new Date(ts), now = new Date();
  return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate();
}

function renderTorn(){
  return `<svg class="torn" viewBox="0 0 1440 60" preserveAspectRatio="none" aria-hidden="true">
    <path d="M-20 44H1460V14C1300 2 1180 26 1010 16C850 6 700 30 540 18C380 8 230 28 -20 10Z" fill="rgba(255,255,255,.04)"/>
  </svg>`;
}

/* ───────────────────── Vistas ───────────────────── */

function logosStrip(){
  return `<div class="logos">
    <div class="logo-badge"><img src="${ASSET_BASE}logo-911.png" alt="911 Cerveza Artesanal Premium"></div>
    <div class="logo-badge"><img src="${ASSET_BASE}logo-gfo.png" alt="GFO Beer"></div>
    <small>Distribuidor oficial</small>
  </div>`;
}

function brandBar(){
  return `<div class="brand"><b>RUBIK</b><i>DEATH</i></div>${logosStrip()}`;
}

function renderRolePicker(){
  viewEl.innerHTML = `
    <div class="wrap">
      <div class="photo-hero">
        <img class="photo-hero__bg" src="${ASSET_BASE}smoke.webp" alt="">
        <div class="photo-hero__in">
          ${brandBar()}
          <p class="eyebrow"><span>Hoy</span>Activación 911</p>
          <h1 class="hero-title">Control de <span>activación</span></h1>
          <p class="hero-sub">Elige tu rol para empezar a registrar.</p>
        </div>
      </div>
      <div class="wrap__in">
        ${renderTorn()}
        <div class="roles">
          <a class="role-card" href="saray/">
            <h2>${escapeHtml(ROLES['promotora-1'])}</h2>
            <p>Registrar degustaciones y ventas en tu mesa.</p>
            <span class="go">Entrar →</span>
          </a>
          <a class="role-card" href="juliana/">
            <h2>${escapeHtml(ROLES['promotora-2'])}</h2>
            <p>Registrar degustaciones y ventas en tu mesa.</p>
            <span class="go">Entrar →</span>
          </a>
        </div>
        <p class="legal">1 cerveza por mesa · alcanza para 2 personas</p>
      </div>
    </div>
  `;
}

function actionButton(bucket, tipo, sabor, label, sub, remaining, sampleClass, showCount){
  const disabled = remaining[bucket] <= 0;
  const subText = showCount ? `${sub} · quedan ${remaining[bucket]}` : sub;
  return `<button class="action ${sampleClass || ''}" ${disabled ? 'disabled' : ''} data-tipo="${tipo}" data-sabor="${sabor}">
    <span><b>${label}</b><small>${subText}</small></span>
    <span class="chev">
      <svg width="16" height="16" viewBox="0 0 24 24"><path d="M12 5v14M5 12h14" fill="none" stroke="#fff" stroke-width="2.3" stroke-linecap="round"/></svg>
    </span>
  </button>`;
}

function bindActions(nombre){
  viewEl.querySelectorAll('.action').forEach(b => {
    b.addEventListener('click', () => {
      const tipo = b.dataset.tipo, sabor = b.dataset.sabor;
      const saborLabel = sabor === 'lager' ? 'Lager' : 'Scottish';
      const accion = tipo === 'venta' ? `Venta de ${saborLabel}` : `Degustación de ${saborLabel}`;
      showConfirm('¿Confirmas este registro?', `Vas a registrar: ${accion}, a nombre de ${nombre}.`, () => registrar(nombre, tipo, sabor));
    });
  });
}

function renderStatusPills(){
  const { remaining } = computeRemaining();
  return `<div class="status-grid">
    ${Object.keys(INITIAL).map(k => {
      const r = remaining[k];
      let tier = 'ok', label = 'Disponible';
      if (r <= 0) { tier = 'danger'; label = 'Agotado'; }
      else if (r <= INITIAL[k] * 0.15) { tier = 'warn'; label = 'Pocas unidades'; }
      return `<div class="status-card">
        <span class="pill ${tier}"><span class="dot"></span>${label}</span>
        <span class="label">${LABELS[k]}</span>
      </div>`;
    }).join('')}
  </div>`;
}

function renderPromotora(roleKey){
  const nombre = ROLES[roleKey];
  const { remaining } = computeRemaining();
  const misRegistros = registros.filter(r => r.promotora === nombre).sort((a,b) => b.ts - a.ts);

  viewEl.innerHTML = `
    <div class="wrap">
      <div class="photo-hero" style="padding-bottom:0">
        <img class="photo-hero__bg" src="${ASSET_BASE}smoke.webp" alt="">
        <div class="photo-hero__in" style="display:flex;align-items:flex-end;justify-content:space-between;gap:14px;flex-wrap:wrap">
          <div>
            ${brandBar()}
            <p class="eyebrow"><span>${nombre}</span></p>
            <h1 class="hero-title" style="font-size:clamp(24px,7vw,32px)">Registrar <span>entrega</span></h1>
          </div>
          <img src="${ASSET_BASE}lata-scottish.webp" alt="" style="width:64px;flex-shrink:0;filter:drop-shadow(0 12px 20px rgba(0,0,0,.5));transform:rotate(-4deg)">
        </div>
      </div>
      <div class="wrap__in" style="padding-top:22px">
        ${renderStatusPills()}
        <p class="section-title" style="margin-top:0">Toca lo que acabas de entregar</p>
        <div class="actions">
          ${actionButton('lager-degustacion', 'degustacion', 'lager', 'Degustación Lager', 'Muestra gratis', remaining, 'sample', false)}
          ${actionButton('lager-venta', 'venta', 'lager', 'Venta Lager', 'Se vendió', remaining, '', false)}
          ${actionButton('scottish-venta', 'venta', 'scottish', 'Venta Scottish', 'Se vendió', remaining, '', false)}
        </div>
        <p class="section-title">Tus últimos registros</p>
        ${misRegistros.length === 0 ? `<p class="empty">Aún no has registrado nada.</p>` : `
          <ul class="feed">
            ${misRegistros.slice(0, 8).map(r => `
              <li>
                <span class="day-badge">${fmtDay(r.ts)}</span>
                <span class="tag ${r.tipo}">${r.tipo === 'venta' ? 'Venta' : 'Muestra'}</span>
                <b style="flex:1">${r.sabor === 'lager' ? 'Lager' : 'Scottish'}</b>
                <span>${fmtTime(r.ts)}</span>
              </li>
            `).join('')}
          </ul>
        `}
      </div>
    </div>
  `;

  bindActions(nombre);
}

function renderAdmin(){
  const { used, remaining } = computeRemaining();
  const totalUsado = used['lager-degustacion'] + used['lager-venta'] + used['scottish-venta'];
  const totalInicial = Object.values(INITIAL).reduce((a,b) => a+b, 0);
  const totalVenta = used['lager-venta'] + used['scottish-venta'];
  const totalDegustacion = used['lager-degustacion'];
  const porPromotora = {};
  [...Object.values(ROLES), ADMIN_NAME].forEach(n => porPromotora[n] = 0);
  registros.forEach(r => { if (porPromotora[r.promotora] !== undefined) porPromotora[r.promotora]++; });

  const pct = (n, d) => d > 0 ? Math.round((n / d) * 100) : 0;
  const pctVentaTotal = pct(totalVenta, totalInicial);
  const pctDegustacionTotal = pct(totalDegustacion, totalInicial);
  const pctLagerVenta = pct(used['lager-venta'], INITIAL['lager-venta']);
  const pctScottishVenta = pct(used['scottish-venta'], INITIAL['scottish-venta']);
  const pctLagerDegustacion = pct(used['lager-degustacion'], INITIAL['lager-degustacion']);

  viewEl.innerHTML = `
    <div class="admin">
      <div class="photo-hero" style="padding-bottom:0">
        <img class="photo-hero__bg" src="${ASSET_BASE}smoke.webp" alt="">
        <div class="photo-hero__in" style="display:flex;align-items:flex-end;justify-content:space-between;gap:14px;flex-wrap:wrap">
          <div>
            ${brandBar()}
            <p class="eyebrow"><span>Admin</span></p>
            <h1 class="hero-title" style="font-size:clamp(24px,7vw,32px)">Control de <span>inventario</span></h1>
            <p class="hero-sub">Lo que va quedando de cada caja, en tiempo real.</p>
          </div>
          <span class="live-pill"><span class="blip"></span>En vivo</span>
        </div>
      </div>

      <div class="admin__body">
        <p class="section-title" style="margin-top:14px">Tú también puedes registrar</p>
        <div class="actions">
          ${actionButton('lager-degustacion', 'degustacion', 'lager', 'Degustación Lager', 'Muestra gratis', remaining, 'sample', true)}
          ${actionButton('lager-venta', 'venta', 'lager', 'Venta Lager', 'Se vendió', remaining, '', true)}
          ${actionButton('scottish-venta', 'venta', 'scottish', 'Venta Scottish', 'Se vendió', remaining, '', true)}
        </div>

        <p class="section-title">Inventario</p>
        <div class="metrics">
          ${Object.keys(INITIAL).map(k => {
            const r = remaining[k];
            const pct = Math.max(0, Math.min(100, (r / INITIAL[k]) * 100));
            const low = r <= INITIAL[k] * 0.15;
            return `<div class="metric ${low ? 'low' : ''}">
              <span class="metric__label">${LABELS[k]}</span>
              <div class="metric__num">${r}</div>
              <div class="metric__of">de ${INITIAL[k]} disponibles</div>
              <div class="bar"><i style="width:${pct}%"></i></div>
            </div>`;
          }).join('')}
        </div>

        <div class="summary">
          <div class="summary__card"><b>${totalUsado}/${totalInicial}</b><span>Total entregado</span></div>
          <div class="summary__card"><b>${totalVenta}</b><span>Vendidas</span></div>
          <div class="summary__card"><b>${totalDegustacion}</b><span>Degustadas</span></div>
          ${Object.entries(porPromotora).map(([n, c]) => `<div class="summary__card"><b>${c}</b><span>${escapeHtml(n)}</span></div>`).join('')}
        </div>

        <p class="section-title">Porcentajes</p>
        <div class="summary">
          <div class="summary__card"><b>${pctVentaTotal}%</b><span>Vendidas (total)</span></div>
          <div class="summary__card"><b>${pctDegustacionTotal}%</b><span>Degustadas (total)</span></div>
          <div class="summary__card"><b>${pctLagerVenta}%</b><span>Lager venta</span></div>
          <div class="summary__card"><b>${pctScottishVenta}%</b><span>Scottish venta</span></div>
          <div class="summary__card"><b>${pctLagerDegustacion}%</b><span>Lager degustación</span></div>
        </div>

        <p class="section-title">Últimos registros</p>
        ${registros.length === 0 ? `<p class="empty">Aún no hay registros.</p>` : `
          <ul class="feed">
            ${[...registros].sort((a,b) => b.ts - a.ts).slice(0, 12).map(r => `
              <li>
                <span class="day-badge">${fmtDay(r.ts)}</span>
                <span class="tag ${r.tipo}">${r.tipo === 'venta' ? 'Venta' : 'Muestra'}</span>
                <b style="flex:1">${r.sabor === 'lager' ? 'Lager' : 'Scottish'} · ${escapeHtml(r.promotora)}</b>
                <span>${fmtTime(r.ts)}</span>
                ${isToday(r.ts) ? `
                  <button class="del-btn" data-id="${r.id}" aria-label="Eliminar registro">
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m3 0-1 14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2L4 6"/></svg>
                  </button>
                ` : `
                  <span class="lock-badge" aria-label="Registro de un día anterior, protegido">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
                  </span>
                `}
              </li>
            `).join('')}
          </ul>
        `}
      </div>
    </div>
  `;

  bindActions(ADMIN_NAME);

  viewEl.querySelectorAll('.del-btn').forEach(b => {
    b.addEventListener('click', () => {
      const id = b.dataset.id;
      showConfirm('Eliminar registro', 'Esta acción no se puede deshacer. ¿Seguro que quieres eliminarlo?', () => eliminarRegistro(id));
    });
  });
}

function render(){
  if (!dbReady){
    viewEl.innerHTML = `<p style="color:var(--muted);padding:24px;text-align:center">Conectando con la base de datos en vivo…</p>`;
    return;
  }
  const hash = FORCED_ROLE || location.hash.replace('#', '');
  if (hash === 'admin') renderAdmin();
  else if (ROLES[hash]) renderPromotora(hash);
  else renderRolePicker();
}

/* ───────────────────── Datos ───────────────────── */

async function registrar(promotora, tipo, sabor){
  if (!db) return;
  const data = { promotora, tipo, sabor, ts: Date.now() };
  try {
    await db.collection(REGISTROS_COLLECTION).add(data);
    showToast(`${tipo === 'venta' ? 'Venta' : 'Degustación'} registrada — ${promotora}`);
  } catch (e) {
    showToast('No se pudo registrar: revisa tu conexión a internet');
  }
}

async function eliminarRegistro(id){
  if (!db) return;
  try {
    await db.collection(REGISTROS_COLLECTION).doc(id).delete();
    showToast('Registro eliminado');
  } catch (e) {
    showToast('No se pudo eliminar');
  }
}

/* ───────────────────── Arranque (Firebase) ───────────────────── */

const firebaseConfig = {
  apiKey: "AIzaSyAMdza5pTnmajMKlhDM87u5WL1pO-F3ZtQ",
  authDomain: "rubik-intelligence.firebaseapp.com",
  projectId: "rubik-intelligence",
  storageBucket: "rubik-intelligence.firebasestorage.app",
  messagingSenderId: "1053449602265",
  appId: "1:1053449602265:web:6ba6c1dd4c302482bf2ac8"
};

window.addEventListener('hashchange', render);
render();

try {
  firebase.initializeApp(firebaseConfig);
  db = firebase.firestore();
} catch (e) {
  db = null;
}

if (!db) {
  viewEl.innerHTML = `<p style="color:var(--muted);padding:24px;text-align:center">No se pudo conectar. Revisa tu conexión a internet y recarga la página.</p>`;
} else {
  let gotFirst = false;
  const timer = setTimeout(() => {
    if (!gotFirst){ dbReady = true; render(); }
  }, 10000);

  db.collection(REGISTROS_COLLECTION).onSnapshot((snap) => {
    gotFirst = true;
    clearTimeout(timer);
    registros = snap.docs.map(d => ({ id: d.id, ...(d.data() || {}) }));
    dbReady = true;
    render();
  }, (err) => {
    gotFirst = true;
    clearTimeout(timer);
    dbReady = true;
    viewEl.innerHTML = `<p style="color:var(--muted);padding:24px;text-align:center">No se pudo leer la base de datos (${err.code}). Recarga la página.</p>`;
  });
}
