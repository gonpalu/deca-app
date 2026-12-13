/* Gonpalu DeCAs - generador de Documentos electrónicos de Control Administrativo */
const $ = id => document.getElementById(id);
const LS = "gonpalu-deca-v1";

const DEF = {
  token: "",
  transportista: {
    empresa: "Gonpalu Transportes y Servicios SL",
    nif: "B19312131",
    domicilio: "C/ Echegaray 535, Montecalderón, 19170 El Casar (Guadalajara)",
    matricula: "9794KGR",
    conductor: "Gonzalo Martín Jiménez",
    dni: "03120567L",
    telefono: "+34659088499"
  },
  clientes: [
    { nombre: "Bcn New Logistics SL", nif: "B61588026",
      domicilio: "Ricardo de la Cierva, 28-30, 08635 Sant Esteve Sesrovires (Barcelona)" }
  ],
  lugares: [
    "Bcn New Logistics SL, Avenida de Europa 5, 19290 Fontanar (Guadalajara)",
    "Rhenus Logística, Av. Anselmo Lorenzo, 3. Parque Logístico Barral, 28831 San Fernando de Henares (Madrid)",
    "Centros comerciales Carrefour SA, Avenida construcción 2-4 Polígono Industrial Miralcampo, 19200 Azuqueca de Henares (Guadalajara)"
  ],
  mercancias: [
    "Vinotecas y equipos de frío (Enterprise Ibérica)",
    "Cosméticos y bazar (cliente Albert Roger)",
    "Pellets"
  ],
  plantillas: [
    { nombre: "Lanzadera BCN → Rhenus", cliente: "Bcn New Logistics SL",
      origen: "Bcn New Logistics SL, Avenida de Europa 5, 19290 Fontanar (Guadalajara)",
      destino: "Rhenus Logística, Av. Anselmo Lorenzo, 3. Parque Logístico Barral, 28831 San Fernando de Henares (Madrid)",
      mercancia: "", peso: "", bultos: "", vol: "" }
  ],
  historial: []
};

let db = cargar();
["clientes","lugares","mercancias","vehiculos","plantillas","historial","eventos"].forEach(k => { if (!Array.isArray(db[k])) db[k] = []; });
if (!db.alias || typeof db.alias !== "object" || Array.isArray(db.alias)) db.alias = {};
function aliasAuto(l){ return String(l).split(/[\n,]/)[0].trim() || String(l).trim(); }
function aliasDe(l){ return (db.alias && db.alias[l]) || aliasAuto(l); }
function asegurarAlias(){ let c = false; db.lugares.forEach(l => { if (!db.alias[l]) { db.alias[l] = aliasAuto(l); c = true; } }); if (c) guardar(); }

function cargar(){
  try {
    const d = JSON.parse(localStorage.getItem(LS));
    if (d) {
      // migración: unificar origenes+destinos en la libreta única de lugares
      if (!d.lugares) {
        const l = [];
        (d.origenes||[]).concat(d.destinos||[]).forEach(x => { if (x && !l.includes(x)) l.push(x); });
        if (l.length) d.lugares = l;
      }
      // migración: vehículos guardados, sembrados con la matrícula de Ajustes
      if (!d.vehiculos) {
        d.vehiculos = (d.transportista && d.transportista.matricula) ? [d.transportista.matricula] : [];
      }
      delete d.origenes; delete d.destinos;
      return Object.assign(JSON.parse(JSON.stringify(DEF)), d);
    }
  } catch(e){}
  return JSON.parse(JSON.stringify(DEF));
}
function guardar(){ localStorage.setItem(LS, JSON.stringify(db)); }

$("logo-img").src = GONPALU_LOGO;

/* ---------- navegación ---------- */
const vistas = ["nuevo","historial","datos","ajustes","firmar"];
function ir(v){
  vistas.forEach(x => {
    const s = $("vista-"+x); if (s) s.classList.toggle("oculto", x!==v);
    const n = $("nav-"+x); if (n) n.classList.toggle("activo", x===v || (v==="firmar" && x==="historial"));
  });
  if (v==="historial") pintarHistorial();
  if (v==="datos") pintarDatos();
  if (v==="ajustes") pintarRegistro();
  window.scrollTo(0,0);
  try { localStorage.setItem("gonpalu-vista", JSON.stringify({ v: (v==="firmar" ? "historial" : v), t: Date.now() })); } catch(e) {}
}
vistas.forEach(x => { const n = $("nav-"+x); if (n) n.onclick = () => ir(x); });
$("cabecera").onclick = () => ir("nuevo");

/* ---------- limpiar formulario ---------- */
$("btn-limpiar").onclick = () => {
  modificando = null; if ($("banner-mod")) actualizarBannerMod();
  ["c-nombre","c-nif","c-dom","observ-t","observ-c"].forEach(id => $(id).value = "");
  $("vehiculo").value = db.transportista.matricula || "";
  $("envios").innerHTML = "";
  nuevoEnvio();
  $("estado").className = ""; $("estado").textContent = "";
  window.scrollTo(0,0);
};

/* ---------- helpers ---------- */
function hoyISO(){ const d=new Date(); const p=n=>String(n).padStart(2,"0"); return d.getFullYear()+"-"+p(d.getMonth()+1)+"-"+p(d.getDate()); }
function fmtFecha(iso){ const p=iso.split("-"); return p[2]+"/"+p[1]+"/"+p[0]; }
function fmtFechaHora(iso){
  const d = new Date(iso);
  const p = n => String(n).padStart(2, "0");
  return p(d.getDate()) + "/" + p(d.getMonth()+1) + "/" + d.getFullYear() + " a las " + p(d.getHours()) + ":" + p(d.getMinutes());
}
function ddmmyy(iso){ const p=iso.split("-"); return p[2]+p[1]+p[0].slice(2); }
function slugCliente(n){
  const t = (n||"").normalize("NFD").replace(/[̀-ͯ]/g,"")
    .split(/[^A-Za-z0-9]+/).filter(Boolean)[0] || "deca";
  return t.toLowerCase().slice(0,12);
}
function azar(n){
  const c="abcdefghijklmnopqrstuvwxyz0123456789"; let s="";
  const a = new Uint32Array(n); crypto.getRandomValues(a);
  for (let i=0;i<n;i++) s += c[a[i]%c.length];
  return s;
}
function estado(tipo, msg){
  const e=$("estado"); e.className = "estado estado-"+tipo; e.innerHTML = msg;
}
function numTxt(v, suf){ v=(v||"").trim(); return v ? v + suf : ""; }

/* ---------- pizarras de firma ---------- */
function pizarra(canvasId, limpiarId){
  const cv = $(canvasId);
  const esc = 2;
  let dibujado = false, trazando = false, lx = 0, ly = 0;
  function ajustar(){
    const r = cv.getBoundingClientRect();
    if (!cv._init && r.width > 0) {
      cv.width = r.width * esc; cv.height = 150 * esc; cv._init = true;
      const ctx = cv.getContext("2d");
      ctx.fillStyle = "#ffffff"; ctx.fillRect(0,0,cv.width,cv.height);
      ctx.lineWidth = 2.2 * esc; ctx.lineCap = "round"; ctx.lineJoin = "round";
      ctx.strokeStyle = "#101418";
    }
  }
  function pos(ev){
    const r = cv.getBoundingClientRect();
    const t = ev.touches ? ev.touches[0] : ev;
    return [ (t.clientX - r.left) * esc, (t.clientY - r.top) * esc ];
  }
  function empezar(ev){ ajustar(); trazando = true; [lx,ly] = pos(ev); ev.preventDefault(); }
  function mover(ev){
    if (!trazando) return;
    const [x,y] = pos(ev);
    const ctx = cv.getContext("2d");
    ctx.beginPath(); ctx.moveTo(lx,ly); ctx.lineTo(x,y); ctx.stroke();
    lx = x; ly = y; dibujado = true; ev.preventDefault();
  }
  function terminar(){ trazando = false; }
  cv.addEventListener("touchstart", empezar, {passive:false});
  cv.addEventListener("touchmove", mover, {passive:false});
  cv.addEventListener("touchend", terminar);
  cv.addEventListener("mousedown", empezar);
  cv.addEventListener("mousemove", mover);
  cv.addEventListener("mouseup", terminar);
  function limpiar(){
    ajustar();
    const ctx = cv.getContext("2d");
    ctx.fillStyle = "#ffffff"; ctx.fillRect(0,0,cv.width,cv.height);
    dibujado = false;
  }
  $(limpiarId).onclick = limpiar;
  return {
    vacia: () => !dibujado,
    png: () => dibujado ? cv.toDataURL("image/png") : null,
    limpiar
  };
}
const pizarraEntrega = pizarra("f-pad", "f-limpiar");

/* ---------- QR ---------- */
function qrDataURL(txt, cell){
  const qr = qrcode(0, "M"); qr.addData(txt); qr.make();
  const n = qr.getModuleCount(), m = 4, s = (n + m*2) * cell;
  const cv = document.createElement("canvas"); cv.width = cv.height = s;
  const ctx = cv.getContext("2d");
  ctx.fillStyle = "#ffffff"; ctx.fillRect(0,0,s,s);
  ctx.fillStyle = "#000000";
  for (let r=0;r<n;r++) for (let c=0;c<n;c++)
    if (qr.isDark(r,c)) ctx.fillRect((c+m)*cell,(r+m)*cell,cell,cell);
  return cv.toDataURL("image/png");
}

/* ---------- envíos UI ---------- */
function renumerarEnvios(){
  const todos = document.querySelectorAll("#envios .envio");
  todos.forEach((d, i) => {
    d.querySelector("h3").firstChild.textContent = "Envío " + (i+1) + " ";
    const b = d.querySelector(".borrar"); if (b) b.style.display = todos.length > 1 ? "" : "none";
  });
}
function nuevoEnvio(datos){
  const div = document.createElement("div");
  div.className = "envio";
  div.innerHTML = `
    <h3>Envío  <button class="borrar" title="Quitar envío">✕</button></h3>
    <label>Fecha</label><input type="date" class="e-fecha" value="${hoyISO()}">
    <label>Albarán</label><input class="e-albaran">
    <label>Origen</label><div class="combo"><textarea class="e-origen" rows="2" placeholder="Escribe o toca ▼"></textarea><button type="button" class="btn-combo" data-combo="lugares">▼</button></div>
    <label>Destino</label><div class="combo"><textarea class="e-destino" rows="2" placeholder="Escribe o toca ▼"></textarea><button type="button" class="btn-combo" data-combo="lugares">▼</button></div>
    <label>Mercancía</label><div class="combo"><input class="e-mercancia" placeholder="Escribe o toca ▼ para elegir"><button type="button" class="btn-combo" data-combo="mercancias">▼</button></div>
    <div class="fila">
      <div><label>Cantidad *</label><input class="e-bultos" inputmode="numeric"></div>
      <div><label>Son *</label><div class="tipo"><button type="button" class="tipo-op" data-t="Bultos">Bultos</button><button type="button" class="tipo-op sel" data-t="Palets">Palets</button></div></div>
    </div>
    <div class="fila">
      <div><label>Peso (kg) *</label><input class="e-peso" inputmode="decimal"></div>
      <div><label>Vol. (m³) *</label><input class="e-vol" inputmode="decimal"></div>
    </div>`;
  div.querySelectorAll(".tipo-op").forEach(b => b.onclick = () => {
    div.querySelectorAll(".tipo-op").forEach(x => x.classList.toggle("sel", x === b));
  });
  div.querySelector(".borrar").onclick = () => {
    if (document.querySelectorAll(".envio").length > 1) { div.remove(); renumerarEnvios(); }
    else estado("aviso","Tiene que haber al menos un envío.");
  };
  selectsEnvio(div);
  $("envios").appendChild(div);
  renumerarEnvios();
  if (datos) {
    if (datos.fecha) div.querySelector(".e-fecha").value = datos.fecha;
    if (datos.tipo) div.querySelectorAll(".tipo-op").forEach(x => x.classList.toggle("sel", x.dataset.t === datos.tipo));
    ["albaran","origen","destino","mercancia","peso","bultos","vol"].forEach(k => {
      if (datos[k] != null) div.querySelector(".e-"+k).value = datos[k];
    });
  }
  return div;
}
$("btn-envio").onclick = () => nuevoEnvio();

function leerEnvios(){
  return [...document.querySelectorAll(".envio")].map(d => ({
    fecha: d.querySelector(".e-fecha").value,
    albaran: d.querySelector(".e-albaran").value.trim(),
    origen: d.querySelector(".e-origen").value.trim(),
    destino: d.querySelector(".e-destino").value.trim(),
    mercancia: d.querySelector(".e-mercancia").value.trim(),
    peso: d.querySelector(".e-peso").value.trim(),
    bultos: d.querySelector(".e-bultos").value.trim(),
    tipo: (d.querySelector(".tipo-op.sel") || {dataset:{t:"Palets"}}).dataset.t,
    vol: d.querySelector(".e-vol").value.trim()
  }));
}

/* ---------- desplegables de valores guardados ---------- */
/* combos: campo de texto + botón ▼ con lista de guardados (compatible con iPhone) */
const COMBOS = {
  clientes:   { valores: () => db.clientes.map(c => c.nombre) },
  vehiculos:  { valores: () => Array.from(new Set([db.transportista.matricula].concat(db.vehiculos).filter(Boolean))) },
  mercancias: { valores: () => db.mercancias },
  lugares:    { valores: () => db.lugares }
};
function crearOpcion(esLugar, v){
  const b = document.createElement("button"); b.type = "button";
  if (esLugar) {
    const s1 = document.createElement("div"); s1.textContent = aliasDe(v); s1.style.fontWeight = "700";
    const s2 = document.createElement("div"); s2.textContent = String(v).replace(/\n/g, ", "); s2.style.cssText = "font-size:13px;color:#9aa7b5;white-space:nowrap;overflow:hidden;text-overflow:ellipsis";
    b.appendChild(s1); b.appendChild(s2);
  } else b.textContent = v;
  return b;
}
function cerrarCombos(){ document.querySelectorAll(".lista-combo").forEach(l => l.remove()); }
function abrirRutas(btn){
  const cont = btn.parentElement;
  const sigR = cont.nextElementSibling; const abierta = sigR && sigR.classList.contains("lista-combo");
  cerrarCombos(); if (abierta) return;
  const lista = document.createElement("div"); lista.className = "lista-combo";
  const ps = db.plantillas.slice().sort((a,b) => a.nombre.localeCompare(b.nombre,"es"));
  if (!ps.length) { const b=document.createElement("button"); b.type="button"; b.disabled=true; b.textContent="(todavía no hay rutas; créalas en Datos)"; lista.appendChild(b); }
  ps.forEach(p => { const b=document.createElement("button"); b.type="button"; b.textContent="🔁 "+p.nombre; b.onclick=()=>{ aplicarPlantilla(p); cerrarCombos(); if ($("ruta-buscar")) $("ruta-buscar").value = ""; }; lista.appendChild(b); });
  cont.after(lista);
}
function abrirCombo(btn){
  if (btn.dataset.combo === "rutas") return abrirRutas(btn);
  const cfg = COMBOS[btn.dataset.combo]; if (!cfg) return;
  const input = btn.parentElement.querySelector("input,textarea");
  if (!input) return;
  const sig = btn.parentElement.nextElementSibling; const abierta = sig && sig.classList.contains("lista-combo");
  cerrarCombos();
  if (abierta) return; // estaba abierta: solo cerrar
  const lista = document.createElement("div"); lista.className = "lista-combo";
  const esL = btn.dataset.combo === "lugares";
  const vals = cfg.valores().slice().sort((a, b) => (esL ? aliasDe(a) : a).localeCompare(esL ? aliasDe(b) : b, "es"));
  if (!vals.length) {
    const b = document.createElement("button"); b.type = "button"; b.textContent = "(todavía no hay nada guardado)"; b.disabled = true; lista.appendChild(b);
  }
  vals.forEach(v => {
    const b = crearOpcion(esL, v);
    b.onclick = () => { input.value = v; input.dispatchEvent(new Event("change")); cerrarCombos(); autoAjustar(input); };
    lista.appendChild(b);
  });
  btn.parentElement.after(lista);
}
document.addEventListener("click", ev => {
  const btn = ev.target.closest(".btn-combo");
  if (btn) { abrirCombo(btn); return; }
  if (!ev.target.closest(".lista-combo")) cerrarCombos();
});
function pintarSelPlantillas(){}
function selectsEnvio(){
  document.querySelectorAll(".envio").forEach(e => {
    [[".sel-o", ".e-origen"], [".sel-d", ".e-destino"]].forEach(([selSel, campo]) => {
      const el = e.querySelector(selSel); if (!el) return;
      el.innerHTML = "";
      const p0 = document.createElement("option"); p0.value = ""; p0.textContent = "📍 guardados…"; el.appendChild(p0);
      db.lugares.map((l, idx) => ({l, idx})).sort((a, b) => a.l.localeCompare(b.l, "es")).forEach(({l, idx}) => {
        const o = document.createElement("option"); o.value = idx; o.textContent = l.length > 28 ? l.slice(0, 28) + "…" : l; el.appendChild(o);
      });
      el.onchange = () => { const l = db.lugares[+el.value]; if (l) e.querySelector(campo).value = l; el.value = ""; };
    });
  });
}
function pintarSelects(){
  cerrarCombos();
  pintarSelPlantillas();
  selectsEnvio();
}
$("nc-nombre").addEventListener("change", () => {
  const c = db.clientes.find(x => x.nombre.toLowerCase() === $("nc-nombre").value.trim().toLowerCase());
  if (c) { $("nc-nombre").value = c.nombre; $("nc-nif").value = c.nif || ""; $("nc-dom").value = c.domicilio || ""; }
});
$("c-nombre").addEventListener("change", () => {
  const v = $("c-nombre").value.trim().toLowerCase();
  const c = db.clientes.find(x => x.nombre.toLowerCase() === v);
  if (c) { $("c-nombre").value = c.nombre; $("c-nif").value = c.nif || ""; $("c-dom").value = c.domicilio || ""; }
});
function aplicarPlantilla(p){
  const c = db.clientes.find(x => x.nombre === p.cliente);
  if (c) { $("c-nombre").value=c.nombre; $("c-nif").value=c.nif||""; $("c-dom").value=c.domicilio||""; }
  else if (p.cliente) $("c-nombre").value = p.cliente;
  let e = document.querySelector(".envio");
  if (!e) { nuevoEnvio(); e = document.querySelector(".envio"); }
  const set = (sel, v) => { if (v) e.querySelector(sel).value = v; };
  set(".e-origen", p.origen); set(".e-destino", p.destino); set(".e-mercancia", p.mercancia);
  set(".e-peso", p.peso); set(".e-bultos", p.bultos); set(".e-vol", p.vol);
  window.scrollTo({top:0, behavior:"smooth"});
}


/* ---------- nombre de fichero ---------- */
function nombreDeCA(cliente){
  const iso = hoyISO();
  const nHoy = db.historial.filter(h => h.fechaISO === iso).length;
  return "deca" + slugCliente(cliente) + ddmmyy(iso) + "_" + (nHoy+1) + azar(4) + ".pdf";
}
const URL_BASE = "https://gonpalu.github.io/Deca/";

/* ---------- PDF ---------- */
function construirPDF(datos, url, qrPng){
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ unit:"mm", format:"a4" });
  try {
    const modsMeta = Array.isArray(datos.modificaciones) ? datos.modificaciones : [];
    const ultMod = modsMeta.length ? modsMeta[modsMeta.length-1].fechaHora : "";
    if (datos.creadoISO) doc.setCreationDate(new Date(datos.creadoISO));
    doc.setProperties({
      title: "DeCA " + url.split("/").pop(),
      subject: "DeCA. Creado: " + (datos.creadoISO || "") + (ultMod ? ". Última modificación: " + ultMod + " (" + modsMeta.length + " modificación/es)" : ""),
      keywords: "creado=" + (datos.creadoISO || "") + (ultMod ? "; modificado=" + ultMod : ""),
      creator: "Gonpalu DeCA"
    });
  } catch(e) {}
  const T = db.transportista;
  const M = 14, ANCHO = 210 - M*2;
  let y = 10;

  // Logo arriba a la izquierda
  const logoW = 42, logoH = logoW * GONPALU_LOGO_RATIO;
  doc.addImage(GONPALU_LOGO, "PNG", M, y, logoW, logoH);

  // QR arriba a la derecha con la URL debajo
  const qs = 28, qx = 210 - M - qs;
  doc.addImage(qrPng, "PNG", qx, y, qs, qs);
  doc.setFontSize(5.5); doc.setTextColor(120);
  const urlLineas = doc.splitTextToSize(url, qs);
  doc.text(urlLineas, qx + qs/2, y + qs + 2.5, { align:"center" });

  y = Math.max(y + logoH, y + qs + 3 + urlLineas.length*2.6) + 8;

  doc.setTextColor(0);
  doc.setFontSize(14); doc.setFont("helvetica","bold");
  doc.text("Documento electrónico de Control Administrativo (DeCA)", M, y);
  y += 5;
  doc.setFontSize(8.5); doc.setFont("helvetica","normal"); doc.setTextColor(90);
  doc.text("Resolución de 5 de junio de 2026 · Orden FOM/2861/2012, art. 6", M, y);
  y += 5;
  const firmasDoc = Array.isArray(datos.firmas) ? datos.firmas : [];
  const mods = Array.isArray(datos.modificaciones) ? datos.modificaciones : [];
  mods.forEach(m => {
    doc.setTextColor(180, 40, 40);
    doc.setFontSize(9); doc.setFont("helvetica","bold");
    const ls = doc.splitTextToSize("DOCUMENTO MODIFICADO el " + fmtFechaHora(m.fechaHora) + ". Motivo: " + (m.motivo || "—"), ANCHO);
    doc.text(ls, M, y); y += ls.length * 4;
    doc.setFontSize(8.5); doc.setFont("helvetica","normal");
    (m.cambios || []).forEach(c => {
      const t = typeof c === "string" ? c : "· " + c.c + " — valor anterior (SIN VALIDEZ): " + c.a + "  |  valor nuevo: " + c.n;
      const l2 = doc.splitTextToSize(t, ANCHO); doc.text(l2, M, y); y += l2.length * 3.8;
    });
    y += 1.5;
  });
  if (firmasDoc.length) {
    const cuando = firmasDoc[0].fechaHora ? fmtFechaHora(firmasDoc[0].fechaHora) : "";
    doc.setFontSize(9); doc.setFont("helvetica","bold"); doc.setTextColor(180, 40, 40);
    doc.text("DOCUMENTO MODIFICADO: firma de entrega añadida" + (cuando ? " el " + cuando : "") + ".", M, y);
  }
  doc.setFont("helvetica","normal"); doc.setTextColor(90);
  y += 5;

  function seccion(t){
    if (y > 268) { doc.addPage(); y = 16; }
    doc.setFontSize(11); doc.setFont("helvetica","bold"); doc.setTextColor(0);
    doc.text(t, M, y); y += 6;
  }
  function fila(etq, val, x, wEtq, wVal){
    doc.setFontSize(8.5); doc.setFont("helvetica","bold"); doc.setTextColor(0);
    doc.text(etq, x, y);
    doc.setFontSize(9.5); doc.setFont("helvetica","normal");
    const lns = String(val||"—").split("\n").flatMap(p => doc.splitTextToSize(p, wVal));
    doc.text(lns, x + wEtq, y);
    return lns.length * 4.2;
  }
  function dosBloques(izq, dch){
    const colW = ANCHO/2 - 4;
    const y0 = y;
    seccionEn(izq.t, M, colW);
    const h1 = y - y0;
    y = y0;
    seccionEn(dch.t, M + ANCHO/2, colW);
    const h2 = y - y0;
    y = y0 + Math.max(h1,h2) + 4;
    function seccionEn(t, x, w){
      doc.setFontSize(11); doc.setFont("helvetica","bold"); doc.setTextColor(0);
      doc.text(t, x, y); y += 6;
    }
  }
  // Cargador / Transportista (dos columnas)
  const yB = y;
  const colX = [M, M + ANCHO/2], colW = ANCHO/2 - 4, etqW = 20;
  doc.setFontSize(11); doc.setFont("helvetica","bold");
  doc.text("CARGADOR CONTRACTUAL", colX[0], yB);
  doc.text("TRANSPORTISTA EFECTIVO", colX[1], yB);
  let yL = yB + 6, yR = yB + 6;
  const rowsL = [["Nombre", datos.cliente.nombre], ["NIF", datos.cliente.nif], ["Domicilio", datos.cliente.domicilio]];
  const rowsR = [["Nombre", T.empresa], ["NIF", T.nif], ["Domicilio", T.domicilio]];
  rowsL.forEach(r => { y = yL; yL += fila(r[0], r[1], colX[0], etqW, colW - etqW) + 1.2; });
  rowsR.forEach(r => { y = yR; yR += fila(r[0], r[1], colX[1], etqW, colW - etqW) + 1.2; });
  y = Math.max(yL, yR) + 4;

  // Conductor / Vehículo
  const yV = y;
  doc.setFontSize(11); doc.setFont("helvetica","bold");
  doc.text("CONDUCTOR", colX[0], yV);
  doc.text("VEHÍCULO", colX[1], yV);
  yL = yV + 6; yR = yV + 6;
  [["Nombre", T.conductor], ["DNI", T.dni], ["Teléfono", T.telefono]].forEach(r => {
    y = yL; yL += fila(r[0], r[1], colX[0], etqW, colW - etqW) + 1.2;
  });
  y = yR; yR += fila("Matrícula", datos.vehiculo || T.matricula, colX[1], etqW, colW - etqW) + 1.2;
  y = Math.max(yL, yR) + 5;

  // Envíos (tabla compacta sin bordes)
  seccion("ENVÍOS AGRUPADOS (" + datos.envios.length + ")");
  const mid = M + ANCHO/2, wVal = ANCHO/2 - etqW - 6;
  datos.envios.forEach((e, i) => {
    if (y > 235) { doc.addPage(); y = 16; }
    doc.setFontSize(10); doc.setFont("helvetica","bold"); doc.setTextColor(0);
    doc.text("Envío " + (i+1) + " · " + fmtFecha(e.fecha), M, y); y += 5.5;
    const wL = ANCHO/2 - etqW - 6;
    const xR = M + ANCHO/2;
    const par = (e1, v1, e2, v2) => {
      if (!v1 && !v2) return;
      if (y > 268) { doc.addPage(); y = 16; }
      const h1 = v1 ? fila(e1, v1, M, etqW, wL) : 0;
      const h2 = v2 ? fila(e2, v2, xR, e2 ? etqW + 2 : 0, e2 ? wL - 2 : ANCHO/2 - 2) : 0;
      y += Math.max(h1, h2) + 1.5;
    };
    const linea1 = [
      e.albaran ? "Albarán: " + e.albaran : "",
      e.bultos ? (e.tipo || "Bultos") + ": " + e.bultos : ""
    ].filter(Boolean).join("  ·  ");
    const linea2 = [
      e.peso ? "Peso: " + e.peso + " kg" : "",
      e.vol ? "Vol.: " + e.vol + " m³" : ""
    ].filter(Boolean).join("  ·  ");
    par("Origen", e.origen, "Mercancía", e.mercancia);
    par("Destino", e.destino, "", [linea1, linea2].filter(Boolean).join("\n"));
    y += 2.5;
  });

  // Observaciones (solo si hay)
  const obT = (datos.observT || datos.observ || "").trim(), obC = (datos.observC || "").trim();
  if (obT || obC) {
    seccion("OBSERVACIONES");
    [["Transportista", obT], ["Cargador", obC]].forEach(p => {
      if (!p[1]) return;
      if (y > 268) { doc.addPage(); y = 16; }
      y += fila(p[0], p[1], M, 26, ANCHO - 26) + 1.5;
    });
    y += 2.5;
  }

  // Firmas (opcional): lista [{titulo, nombre, png}]; admite el formato antiguo {origen,destino}
  let listaFirmas = [];
  const f = datos.firmas;
  if (Array.isArray(f)) listaFirmas = f;
  else if (f) {
    if (f.origen && (f.origen.png || f.origen.nombre)) listaFirmas.push({ titulo:"ORIGEN", nombre:f.origen.nombre, png:f.origen.png });
    if (f.destino && (f.destino.png || f.destino.nombre)) listaFirmas.push({ titulo:"DESTINO", nombre:f.destino.nombre, png:f.destino.png });
  }
  listaFirmas = listaFirmas.filter(x => x && (x.png || x.nombre));
  if (listaFirmas.length) {
    if (y > 225) { doc.addPage(); y = 16; }
    seccion("FIRMAS");
    const sigW = 62, sigH = 26;
    listaFirmas.forEach((c, i) => {
      const x = M + (i % 2) * (ANCHO/2);
      if (i > 0 && i % 2 === 0) y += sigH + 12;
      doc.setFontSize(8.5); doc.setFont("helvetica","bold"); doc.setTextColor(0);
      doc.text(c.titulo || "FIRMA", x, y);
      doc.setFontSize(9.5); doc.setFont("helvetica","normal");
      doc.text("Firma: " + (c.nombre || ""), x + 24, y);
      if (c.png) doc.addImage(c.png, "PNG", x, y + 3, sigW, sigH);
    });
    y += sigH + 8;
  }
  return doc;
}

/* ---------- subida a GitHub ---------- */
function fetchT(url, opts, ms){
  const c = new AbortController(); const t = setTimeout(() => c.abort(), ms || 30000);
  return fetch(url, Object.assign({}, opts, { signal: c.signal })).finally(() => clearTimeout(t));
}
async function subirAGitHub(filename, base64, sobrescribir){
  let sha = null;
  if (sobrescribir) {
    try {
      const g = await fetchT("https://api.github.com/repos/gonpalu/Deca/contents/" + encodeURIComponent(filename), {
        headers: { "Authorization": "Bearer " + db.token, "Accept": "application/vnd.github+json" }
      });
      if (g.ok) { const j = await g.json(); sha = j.sha || null; }
    } catch(e) {}
  }
  const cuerpo = { message: "DeCA " + filename, content: base64 };
  if (sha) cuerpo.sha = sha;
  const resp = await fetchT("https://api.github.com/repos/gonpalu/Deca/contents/" + encodeURIComponent(filename), {
    method: "PUT",
    headers: {
      "Authorization": "Bearer " + db.token,
      "Accept": "application/vnd.github+json",
      "Content-Type": "application/json"
    },
    body: JSON.stringify(cuerpo)
  });
  if (resp.status === 201 || resp.status === 200) return { ok:true };
  if (resp.status === 401) return { ok:false, error:"La clave de GitHub no es válida. Revísala en Ajustes." };
  if (resp.status === 403 || resp.status === 404)
    return { ok:false, error:"La clave no tiene permiso sobre el repositorio Deca (código " + resp.status + ")." };
  let msg = "Error " + resp.status + " al subir.";
  try { const j = await resp.json(); if (j.message) msg += " " + j.message; } catch(e){}
  return { ok:false, error: msg };
}

/* ---------- registro de eventos y aviso emergente ---------- */
function logEvento(txt){
  if (!Array.isArray(db.eventos)) db.eventos = [];
  db.eventos.unshift({ ts: new Date().toISOString(), txt });
  if (db.eventos.length > 300) db.eventos.length = 300;
  try { guardar(); } catch(e) {}
  pintarRegistro();
}
function pintarRegistro(){
  const t = $("registro-eventos"); if (!t) return;
  t.value = (db.eventos || []).map(e => fmtFechaHora(e.ts).replace(" a las ", " ") + "  " + e.txt).join("\n");
}
let avisoPend = null, avisoTimer = null;
function mostrarAviso(){
  if (!avisoPend) return;
  const [tipo, html] = avisoPend; avisoPend = null; clearTimeout(avisoTimer);
  logEvento("Visor del PDF cerrado; aviso mostrado");
  const m = $("aviso-modal");
  $("aviso-caja").className = "aviso-caja estado-" + tipo;
  $("aviso-txt").innerHTML = html; m.classList.remove("oculto");
}
function programarAviso(av){
  if (!av) return;
  avisoPend = av; clearTimeout(avisoTimer);
  // si la app sale al visor del PDF, se muestra al volver; si no sale, a los 3 s
  avisoTimer = setTimeout(() => { if (!document.hidden) mostrarAviso(); }, 3000);
}
document.addEventListener("visibilitychange", () => { if (!document.hidden && avisoPend) setTimeout(mostrarAviso, 300); });
window.addEventListener("pageshow", () => { if (avisoPend) setTimeout(mostrarAviso, 300); });
$("aviso-ok").onclick = () => $("aviso-modal").classList.add("oculto");
if ($("btn-borrar-registro")) $("btn-borrar-registro").onclick = () => { if (confirm("¿Borrar el registro de eventos?")) { db.eventos = []; guardar(); pintarRegistro(); } };

/* ---------- modificar un DeCA emitido (mismo QR) ---------- */
let modificando = null; // {i, filename, url, original}
function recortar(v){ v = String(v == null ? "" : v).replace(/\s*\n\s*/g, ", ").trim(); return v ? (v.length > 45 ? v.slice(0,42) + "…" : v) : "(vacío)"; }
function calcularCambios(o, n){
  const c = [];
  const cmp = (et, a1, b1) => { if (String(a1 == null ? "" : a1).trim() !== String(b1 == null ? "" : b1).trim()) c.push({ c: et, a: recortar(a1), n: recortar(b1) }); };
  cmp("Cargador", o.cliente.nombre, n.cliente.nombre);
  cmp("NIF del cargador", o.cliente.nif, n.cliente.nif);
  cmp("Domicilio del cargador", o.cliente.domicilio, n.cliente.domicilio);
  cmp("Vehículo", o.vehiculo, n.vehiculo);
  cmp("Observaciones del transportista", o.observT || o.observ, n.observT);
  cmp("Observaciones del cargador", o.observC, n.observC);
  const oe = o.envios || [], ne = n.envios || [];
  const campos = [["fecha","Fecha"],["albaran","Albarán"],["origen","Origen"],["destino","Destino"],["mercancia","Mercancía"],["bultos","Cantidad"],["tipo","Tipo"],["peso","Peso"],["vol","Volumen"]];
  for (let i = 0; i < Math.max(oe.length, ne.length); i++) {
    const suf = Math.max(oe.length, ne.length) > 1 ? " (envío " + (i+1) + ")" : "";
    if (!oe[i]) { c.push({ c: "Envío " + (i+1), a: "(no existía)", n: "añadido" }); continue; }
    if (!ne[i]) { c.push({ c: "Envío " + (i+1), a: "(existía)", n: "eliminado" }); continue; }
    campos.forEach(p => {
      let x = oe[i][p[0]], y = ne[i][p[0]];
      if (p[0] === "fecha") { x = x ? fmtFecha(x) : ""; y = y ? fmtFecha(y) : ""; }
      if (p[0] === "tipo") { x = x || y; }
      cmp(p[1] + suf, x, y);
    });
  }
  return c;
}
function actualizarBannerMod(){
  const b = $("banner-mod"); if (!b) return;
  if (modificando) { b.classList.remove("oculto"); $("banner-mod-txt").textContent = "✏️ Modificando " + modificando.filename + " (mismo QR)"; $("btn-generar").textContent = "💾 Guardar modificación"; $("mod-motivo").style.borderColor = ""; }
  else { b.classList.add("oculto"); $("btn-generar").textContent = "📄 Emitir DeCA"; $("mod-motivo").value = ""; }
}
function salirModificar(){ modificando = null; actualizarBannerMod(); }
$("btn-cancelar-mod").onclick = () => { salirModificar(); $("btn-limpiar").onclick(); };
function modificarEntrada(i){
  const h = db.historial[i]; if (!h || !h.datos) return;
  reusarEntrada(i);
  modificando = { i, filename: h.filename, url: h.url, original: JSON.parse(JSON.stringify(h.datos)) };
  actualizarBannerMod();
  estado("aviso","✏️ Cambia lo que haga falta y pulsa <strong>Guardar modificación</strong>. Se mantiene el mismo QR y el PDF lleva una línea roja con lo que has cambiado.");
}

/* ---------- confirmación para guardar datos nuevos (cliente, lugares, mercancía) ---------- */
function datosNuevos(datos){
  const n = [];
  if (datos.cliente.nombre && !db.clientes.some(c => c.nombre === datos.cliente.nombre))
    n.push({ tipo:"cliente", etiqueta:"Cliente", valor:datos.cliente.nombre });
  const vistos = new Set();
  datos.envios.forEach(e => {
    [["origen","Origen"],["destino","Destino"]].forEach(p => {
      const v = (e[p[0]] || "").trim();
      if (v && !db.lugares.includes(v) && !vistos.has("L" + v)) { vistos.add("L" + v); n.push({ tipo:"lugar", etiqueta:p[1], valor:v }); }
    });
    const m = (e.mercancia || "").trim();
    if (m && !db.mercancias.includes(m) && !vistos.has("M" + m)) { vistos.add("M" + m); n.push({ tipo:"mercancia", etiqueta:"Mercancía", valor:m }); }
  });
  return n;
}
function confirmarGuardado(nuevos){
  return new Promise(res => {
    const m = $("guardar-modal"), lista = $("guardar-lista");
    lista.innerHTML = "";
    nuevos.forEach((n, i) => {
      const lab = document.createElement("label");
      lab.className = "guardar-fila";
      const cb = document.createElement("input");
      cb.type = "checkbox"; cb.checked = true; cb.dataset.i = i;
      const txt = document.createElement("span");
      const b = document.createElement("strong"); b.textContent = n.etiqueta + ": ";
      txt.appendChild(b);
      txt.appendChild(document.createTextNode(n.valor));
      lab.appendChild(cb); lab.appendChild(txt);
      lista.appendChild(lab);
    });
    const checks = () => [...lista.querySelectorAll("input[type=checkbox]")];
    $("guardar-todos").onclick = () => checks().forEach(c => c.checked = true);
    $("guardar-ninguno").onclick = () => checks().forEach(c => c.checked = false);
    $("guardar-ok").onclick = () => {
      m.classList.add("oculto");
      res(checks().filter(c => c.checked).map(c => nuevos[+c.dataset.i]));
    };
    m.classList.remove("oculto");
  });
}
function aplicarGuardado(sel, datos){
  sel.forEach(n => {
    if (n.tipo === "cliente") db.clientes.push(datos.cliente);
    else if (n.tipo === "lugar") { db.lugares.push(n.valor); db.alias[n.valor] = aliasAuto(n.valor); }
    else if (n.tipo === "mercancia") db.mercancias.push(n.valor);
  });
}

/* ---------- generar ---------- */
let ultimo = null; // {file, url, filename}
let emitiendo = false;
$("btn-generar").onclick = async () => {
  if (emitiendo) return;
  emitiendo = true;
  try { await emitirDeca(); } finally { emitiendo = false; }
};
async function emitirDeca(){
  let aviso = null;
  const datos = {
    cliente: { nombre: $("c-nombre").value.trim(), nif: $("c-nif").value.trim(), domicilio: $("c-dom").value.trim() },
    envios: leerEnvios().filter(e => e.origen || e.destino || e.mercancia || e.peso || e.bultos || e.vol || e.albaran),
    vehiculo: $("vehiculo").value.trim(),
    observT: $("observ-t").value.trim(),
    observC: $("observ-c").value.trim()
  };
  // campos obligatorios: cargador, y por envío fecha, origen, destino, mercancía, cantidad (bultos/palets), peso y volumen. Albarán es opcional.
  const faltan = [];
  if (!datos.cliente.nombre) faltan.push("Cargador contractual (nombre)");
  const filasEnvio = [...document.querySelectorAll(".envio")];
  const marcar = (el, mal) => { el.style.borderColor = mal ? "#c05555" : ""; };
  marcar($("c-nombre"), !datos.cliente.nombre);
  const usados = filasEnvio.filter(d => ["e-origen","e-destino","e-mercancia","e-peso","e-bultos","e-vol","e-albaran"].some(c => d.querySelector("."+c).value.trim()));
  const revisar = usados.length ? usados : filasEnvio.slice(0,1);
  let primerMal = $("c-nombre").value.trim() ? null : $("c-nombre");
  revisar.forEach((d, i) => {
    const f = [];
    [["e-fecha","fecha"],["e-origen","origen"],["e-destino","destino"],["e-mercancia","mercancía"],["e-bultos","cantidad de bultos/palets"],["e-peso","peso"],["e-vol","volumen"]].forEach(p => {
      const el = d.querySelector("."+p[0]); const mal = !el.value.trim();
      marcar(el, mal); if (mal) { f.push(p[1]); if (!primerMal) primerMal = el; }
    });
    if (f.length) faltan.push((revisar.length > 1 ? "Envío " + (i+1) + ": " : "") + f.join(", "));
  });
  filasEnvio.filter(d => !revisar.includes(d)).forEach(d => d.querySelectorAll(".e-fecha,.e-origen,.e-destino,.e-mercancia,.e-bultos,.e-peso,.e-vol").forEach(el => marcar(el, false)));
  if (faltan.length) {
    estado("error","⚠️ <strong>Faltan datos obligatorios, no se ha emitido:</strong><br>" + faltan.join("<br>"));
    if (primerMal) primerMal.scrollIntoView({ behavior:"smooth", block:"center" });
    return;
  }

  const esMod = !!(modificando && db.historial[modificando.i] && db.historial[modificando.i].filename === modificando.filename);
  const hMod = esMod ? db.historial[modificando.i] : null;
  if (esMod) {
    const cambios = calcularCambios(modificando.original, datos);
    if (!cambios.length) { estado("aviso","No has cambiado ningún dato. Cambia algo o cancela la modificación."); return; }
    const motivo = $("mod-motivo").value.trim();
    if (!motivo) {
      estado("error","⚠️ <strong>Falta el motivo de la modificación</strong> (es obligatorio). Escríbelo arriba y vuelve a guardar.");
      $("mod-motivo").style.borderColor = "#c05555"; $("mod-motivo").scrollIntoView({ behavior:"smooth", block:"center" }); return;
    }
    datos.creadoISO = modificando.original.creadoISO || (db.historial[modificando.i].fechaISO + "T12:00:00");
    datos.modificaciones = (modificando.original.modificaciones || []).concat([{ fechaHora: new Date().toISOString(), motivo, cambios }]);
  }
  const filename = esMod ? modificando.filename : nombreDeCA(datos.cliente.nombre);
  const url = esMod ? modificando.url : URL_BASE + filename;
  if (!esMod) datos.creadoISO = new Date().toISOString();
  const qrPng = qrDataURL(url, 5);
  const datosPDF = (esMod && hMod.firma) ? Object.assign({}, datos, { firmas: [{ titulo:"ENTREGA", nombre:hMod.firma.nombre, png:hMod.firma.png, fechaHora:hMod.firma.fechaHora }] }) : datos;
  const doc = construirPDF(datosPDF, url, qrPng);
  const base64 = doc.output("datauristring").split(",")[1];

  let entrada;
  if (esMod) { entrada = hMod; entrada.datos = datos; entrada.cliente = datos.cliente.nombre; entrada.subido = false; }
  else { entrada = { filename, url, fechaISO: hoyISO(), cliente: datos.cliente.nombre, subido: false, datos }; db.historial.unshift(entrada); }

  // aprender datos nuevos SOLO tras confirmar en la pantalla emergente
  const nuevos = datosNuevos(datos);
  if (nuevos.length) {
    const sel = await confirmarGuardado(nuevos);
    aplicarGuardado(sel, datos);
    logEvento("Datos nuevos guardados en las libretas: " + sel.length + " de " + nuevos.length);
  }
  if (datos.vehiculo && !db.vehiculos.includes(datos.vehiculo)) db.vehiculos.push(datos.vehiculo);

  ultimo = { filename, url, datos };
  guardar(); // queda registrado como pendiente ANTES de subir

  logEvento((esMod ? "DeCA modificado: " : "DeCA creado: ") + filename);

  // subir ANTES de guardar en el móvil: en iPhone, descargar el PDF sale de la app
  // y cortaría la subida si fuera después
  if (db.token) {
    estado("aviso","⏳ Subiendo el DeCA a tu GitHub…");
    try {
      const r = await subirAGitHub(filename, base64, esMod);
      if (r.ok) {
        entrada.subido = true;
        logEvento("Subido correctamente a la nube: " + filename);
        aviso = ["ok","✅ <strong>" + (esMod ? "DeCA modificado y subido a la nube." : "DeCA subido a la nube.") + "</strong><br><span style='font-size:15px'>La web puede tardar hasta 10 minutos en actualizarse; el QR funciona en cuanto se actualiza.</span>"];
      } else {
        logEvento("ERROR al subir " + filename + ": " + r.error);
        aviso = ["error","⚠️ <strong>No se pudo subir</strong>: " + r.error + "<br>La app lo reintenta sola."];
      }
    } catch(e) {
      logEvento("SIN CONEXIÓN al subir " + filename + " (se reintentará)");
      aviso = ["error","⚠️ <strong>Sin conexión</strong>: no se pudo subir. <strong>La app lo reintenta sola</strong> cuando haya cobertura."];
    }
  } else {
    logEvento("NO subido (falta la llave de GitHub): " + filename);
    aviso = ["error","📥 El DeCA se ha guardado en tu móvil, pero <strong>NO se sube a la nube: falta la llave</strong>.<br>Pon la llave en ⚙️ Ajustes y luego súbelo desde 📂 Historial."];
  }
  guardar();
  pintarHistorial();
  // limpiar el formulario para el siguiente DeCA (se conserva el aviso, el QR y Compartir)
  ["c-nombre","c-nif","c-dom","observ-t","observ-c"].forEach(id => $(id).value = "");
  $("vehiculo").value = db.transportista.matricula || "";
  $("envios").innerHTML = ""; nuevoEnvio();
  if (esMod) salirModificar();
  // guardar en el móvil (al final: en iPhone abre el PDF fuera de la app)
  $("estado").className = ""; $("estado").textContent = "";
  logEvento("PDF guardado/visualizado en el móvil: " + filename);
  doc.save(filename);
  pintarSelects();
  programarAviso(aviso);
  actualizarBanner();
  if (!entrada.subido && db.token) setTimeout(() => reintentarPendientes(false), 4000);
}

$("btn-compartir").onclick = async () => {
  if (!ultimo) return;
  const doc = construirPDF(ultimo.datos, ultimo.url, qrDataURL(ultimo.url, 5));
  const blob = doc.output("blob");
  const file = new File([blob], ultimo.filename, { type: "application/pdf" });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return; } catch(e){ if (e && e.name === "AbortError") return; }
  }
  window.open("https://wa.me/?text=" + encodeURIComponent("DeCA: " + ultimo.url), "_blank");
};

/* ---------- historial ---------- */
let modoGestionHist = false;
$("btn-gestionar-hist").onclick = () => {
  modoGestionHist = !modoGestionHist;
  $("btn-gestionar-hist").textContent = modoGestionHist ? "✔️ Terminar de gestionar" : "✏️ Gestionar historial";
  pintarHistorial();
};
function nombreFirmado(filename){ return filename.replace(/\.pdf$/i, "_firmado.pdf"); }
function pintarHistorial(){
  const box = $("historial"); box.innerHTML = "";
  $("hist-vacio").style.display = db.historial.length ? "none" : "block";
  db.historial.forEach((h, i) => {
    const div = document.createElement("div"); div.className = "hist-item";
    const info = document.createElement("div"); info.className = "info";
    info.innerHTML = `<div class="nombre">${h.filename}</div>
      <div class="detalle">${fmtFecha(h.fechaISO)} · ${h.cliente}${h.firma ? " · ✍️ firmado" : ""}</div>`;
    const acc = document.createElement("div"); acc.className = "acciones";
    const bPdf = document.createElement("button"); bPdf.className = "mini"; bPdf.textContent = "📄 PDF";
    bPdf.onclick = () => construirPDF(h.datos, h.url, qrDataURL(h.url, 5)).save(h.filename);
    const bFirmar = document.createElement("button"); bFirmar.className = "mini"; bFirmar.textContent = "✍️";
    bFirmar.title = "Firmar entrega";
    bFirmar.onclick = () => abrirFirma(i);
    const bMod = document.createElement("button"); bMod.className = "mini"; bMod.textContent = "✏️ Modificar";
    bMod.title = "Modificar este DeCA (mismo QR)";
    bMod.onclick = () => { if (confirm("¿Modificar " + h.filename + "?\n\nSe mantiene el mismo QR, se sobrescribe el PDF subido y se añade una línea roja con los datos que cambies.")) modificarEntrada(i); };
    acc.appendChild(bPdf); if (!h.firma) acc.appendChild(bFirmar); acc.appendChild(bMod);
    if (h.firma) {
      const bFirmado = document.createElement("button"); bFirmado.className = "mini ok"; bFirmado.textContent = "📄✍️";
      bFirmado.title = "Comprobante firmado";
      bFirmado.onclick = async () => {
        const d = Object.assign({}, h.datos, { firmas: [{ titulo:"ENTREGA", nombre:h.firma.nombre, png:h.firma.png, fechaHora:h.firma.fechaHora }] });
        const docF = construirPDF(d, h.url, qrDataURL(h.url, 5));
        if (db.token) {
          bFirmado.textContent = "⏳";
          try {
            const r = await subirAGitHub(h.filename, docF.output("datauristring").split(",")[1], true);
            if (r.ok) { h.subido = true; h.firmaSubida = true; guardar(); pintarHistorial(); }
            else { bFirmado.textContent = "📄✍️"; alert(r.error); }
          } catch(e) { bFirmado.textContent = "📄✍️"; alert("Sin conexión. Inténtalo de nuevo."); }
        }
        docF.save(nombreFirmado(h.filename));
      };
      acc.appendChild(bFirmado);
    }
    const bSub = document.createElement("button");
    if (h.subido) { bSub.className = "mini ok"; bSub.textContent = "✅"; bSub.title = "Abrir la copia en la nube"; bSub.onclick = () => { window.open(h.url, "_blank"); }; }
    else {
      bSub.className = "mini subir"; bSub.textContent = "⬆️ Subir";
      bSub.onclick = async () => {
        if (!db.token) { alert("Falta la llave de GitHub. Pónla en ⚙️ Ajustes y vuelve aquí."); return; }
        bSub.textContent = "⏳";
        try {
          const doc = construirPDF(h.datos, h.url, qrDataURL(h.url, 5));
          const r = await subirAGitHub(h.filename, doc.output("datauristring").split(",")[1], !!(h.datos.modificaciones && h.datos.modificaciones.length));
          if (r.ok) { h.subido = true; guardar(); pintarHistorial(); }
          else { bSub.textContent = "⬆️ Subir"; alert(r.error); }
        } catch(e) { bSub.textContent = "⬆️ Subir"; alert("Sin conexión. Inténtalo de nuevo."); }
      };
    }
    acc.appendChild(bSub);
    const bReusar = document.createElement("button"); bReusar.className = "mini"; bReusar.textContent = "↩️";
    bReusar.title = "Repetir DeCA (usar como base para uno nuevo)";
    bReusar.onclick = () => reusarEntrada(i);
    acc.appendChild(bReusar);
    if (modoGestionHist) {
      const bDel = document.createElement("button"); bDel.className = "borrar"; bDel.textContent = "✕";
      bDel.title = "Quitar del historial";
      bDel.onclick = () => {
        if (!confirm("¿Quitar " + h.filename + " del historial?\n\nEl PDF subido a GitHub no se borra; su QR seguirá funcionando.")) return;
        db.historial.splice(i,1); guardar(); pintarHistorial();
      };
      acc.appendChild(bDel);
    }
    div.appendChild(info); div.appendChild(acc);
    box.appendChild(div);
  });
}

/* ---------- reusar un DeCA como base ---------- */
function reusarEntrada(i){
  modificando = null; actualizarBannerMod();
  const h = db.historial[i];
  const d = h.datos;
  $("c-nombre").value = d.cliente.nombre || "";
  $("c-nif").value = d.cliente.nif || "";
  $("c-dom").value = d.cliente.domicilio || "";
  $("observ-t").value = d.observT || d.observ || "";
  $("observ-c").value = d.observC || "";
  $("vehiculo").value = d.vehiculo || db.transportista.matricula || "";
  $("envios").innerHTML = "";
  (d.envios && d.envios.length ? d.envios : [{}]).forEach(e => nuevoEnvio(e));
  $("estado").className = ""; $("estado").textContent = "";
  ir("nuevo");
  estado("aviso","↩️ Datos cargados de " + h.filename + ". Al emitir se crea un DeCA NUEVO; el original no se modifica.");
}

/* ---------- firmar entrega ---------- */
let firmaIdx = null;
function abrirFirma(i){
  firmaIdx = i;
  const h = db.historial[i];
  if (h.firma) return;
  $("firmar-deca-nombre").textContent = h.filename + " · " + fmtFecha(h.fechaISO) + " · " + h.cliente;
  $("estado-firma").className = ""; $("estado-firma").textContent = "";
  if (h.firma) $("f-nombre").value = h.firma.nombre || "";
  ir("firmar");
}
$("btn-firmar-volver").onclick = () => ir("historial");
$("btn-firmar").onclick = async () => {
  if (firmaIdx == null) return;
  const h = db.historial[firmaIdx];
  const nombre = $("f-nombre").value.trim();
  const png = pizarraEntrega.png();
  if (!nombre) { $("estado-firma").className = "estado estado-aviso"; $("estado-firma").textContent = "Falta el nombre de quien firma."; return; }
  if (!png) { $("estado-firma").className = "estado estado-aviso"; $("estado-firma").textContent = "Falta la firma en el recuadro blanco."; return; }
  h.firma = { nombre, png, fechaISO: hoyISO(), fechaHora: new Date().toISOString() };
  guardar();
  const d = Object.assign({}, h.datos, { firmas: [{ titulo:"ENTREGA", nombre, png, fechaHora: h.firma.fechaHora }] });
  const docF = construirPDF(d, h.url, qrDataURL(h.url, 5));
  let msg = "";
  if (db.token) {
    $("estado-firma").className = "estado estado-aviso";
    $("estado-firma").textContent = "⏳ Subiendo el comprobante firmado a la nube…";
    try {
      const r = await subirAGitHub(h.filename, docF.output("datauristring").split(",")[1], true);
      if (r.ok) {
        h.subido = true; h.firmaSubida = true; guardar(); logEvento("Comprobante firmado subido: " + h.filename);
        msg = "✅ <strong>Comprobante firmado subido a la nube.</strong><br>El QR del DeCA (" + h.filename + ") enseñará el comprobante con la firma de entrega. OJO: puede tardar hasta 10 minutos; si lo abres antes verás el de antes.";
      } else {
        msg = "⚠️ No se pudo subir el firmado: " + r.error + "<br>Reinténtalo con el botón 📄✍️ del Historial.";
      }
    } catch(e) {
      msg = "⚠️ Sin conexión: no se pudo subir el firmado. Reinténtalo con el botón 📄✍️ del Historial.";
    }
  } else {
    msg = "📥 Firmado guardado en el móvil, pero <strong>no subido: falta la llave</strong> en ⚙️ Ajustes.";
  }
  $("estado-firma").className = (h.firmaSubida ? "estado estado-ok" : "estado estado-error");
  $("estado-firma").innerHTML = msg + "<br><span style='font-size:14px'>El PDF firmado se descarga ahora en tu móvil.</span>";
  // descarga local al final (en iPhone abre el PDF fuera de la app)
  docF.save(nombreFirmado(h.filename));
};

/* ---------- datos (entidades) ---------- */
const gest = {};
["lista-clientes","lista-lugares","lista-mercancias","lista-vehiculos","lista-plantillas"].forEach(k => {
  const b = $("gest-" + k); if (!b) return;
  b.onclick = () => {
    gest[k] = !gest[k];
    b.textContent = gest[k] ? "✔️ Terminar de gestionar" : "✏️ Gestionar (borrar)";
    pintarDatos();
  };
});
function pintarListaLugares(){
  const box = $("lista-lugares"); box.innerHTML = "";
  db.lugares.map((l, i) => ({l, i})).sort((x, y) => aliasDe(x.l).localeCompare(aliasDe(y.l), "es")).forEach(({l, i}) => {
    const d = document.createElement("div"); d.className = "entidad";
    const txt = document.createElement("div"); txt.className = "txt";
    const s1 = document.createElement("div"); s1.textContent = aliasDe(l); s1.style.fontWeight = "700";
    const s2 = document.createElement("div"); s2.textContent = String(l).replace(/\n/g, ", "); s2.style.cssText = "font-size:13px;color:#9aa7b5";
    txt.appendChild(s1); txt.appendChild(s2); d.appendChild(txt);
    if (gest["lista-lugares"]) {
      const inp = document.createElement("input"); inp.value = aliasDe(l); inp.placeholder = "Alias"; inp.style.cssText = "width:42%;font-size:16px;padding:8px;margin-left:6px";
      inp.onchange = () => { const v = inp.value.trim() || aliasAuto(l); db.alias[l] = v; guardar(); pintarDatos(); };
      d.appendChild(inp);
      const b = document.createElement("button"); b.className = "borrar"; b.textContent = "✕";
      b.onclick = () => { if (!confirm("¿Borrar este lugar?\n\n" + aliasDe(l) + "\n" + l)) return; db.lugares.splice(i, 1); delete db.alias[l]; guardar(); pintarDatos(); pintarSelects(); };
      d.appendChild(b);
    }
    box.appendChild(d);
  });
}
function pintarDatos(){
  const lista = (id, arr, etiqueta, onEdit) => {
    const box = $(id); box.innerHTML = "";
    const textoDe = t => typeof t === "string" ? t : (t.nombre + (t.nif ? " · " + t.nif : ""));
    arr.map((t, i) => ({t, i})).sort((a, b) => textoDe(a.t).localeCompare(textoDe(b.t), "es")).forEach(({t, i}) => {
      const d = document.createElement("div"); d.className = "entidad";
      const txt = document.createElement("div"); txt.className = "txt";
      txt.textContent = typeof t === "string" ? t : (t.nombre + (t.nif ? " · " + t.nif : ""));
      d.appendChild(txt);
      if (gest[id]) {
        if (onEdit) {
          const be = document.createElement("button"); be.className = "mini"; be.textContent = "✏️";
          be.title = "Editar";
          be.onclick = () => onEdit(t, i);
          d.appendChild(be);
        }
        const b = document.createElement("button"); b.className = "borrar"; b.textContent = "✕";
        b.onclick = () => {
          if (!confirm("¿Borrar este " + etiqueta + "?\n\n" + txt.textContent)) return;
          arr.splice(i,1); guardar(); pintarDatos(); pintarSelects();
        };
        d.appendChild(b);
      }
      box.appendChild(d);
    });
  };
  lista("lista-clientes", db.clientes, "cliente", (c, i) => {
    $("nc-nombre").value = c.nombre || "";
    $("nc-nif").value = c.nif || "";
    $("nc-dom").value = c.domicilio || "";
    editClienteIdx = i;
    $("add-cliente").textContent = "💾 Guardar cambios";
    $("nc-nombre").scrollIntoView({ block:"nearest" });
  });
  pintarListaLugares();
  lista("lista-mercancias", db.mercancias, "mercancía");
  lista("lista-vehiculos", db.vehiculos, "vehículo");
  lista("lista-plantillas", db.plantillas, "ruta", (p, i) => {
    $("p-nombre").value = p.nombre || "";
    $("p-cliente").value = p.cliente || "";
    $("p-origen").value = p.origen || "";
    $("p-destino").value = p.destino || "";
    $("p-mercancia").value = p.mercancia || "";
    $("p-peso").value = p.peso || ""; $("p-bultos").value = p.bultos || ""; $("p-vol").value = p.vol || "";
    editPlantillaIdx = i;
    $("add-plantilla").textContent = "💾 Guardar cambios";
    $("p-nombre").scrollIntoView({ block:"nearest" });
  });
}
let editClienteIdx = null;
$("add-cliente").onclick = () => {
  const nombre = $("nc-nombre").value.trim();
  if (!nombre) return;
  const c = { nombre, nif: $("nc-nif").value.trim(), domicilio: $("nc-dom").value.trim() };
  if (editClienteIdx != null) {
    db.clientes[editClienteIdx] = c;
    editClienteIdx = null;
  } else {
    const i = db.clientes.findIndex(x => x.nombre === nombre);
    if (i >= 0) db.clientes[i] = c; else db.clientes.push(c);
  }
  $("nc-nombre").value = ""; $("nc-nif").value = ""; $("nc-dom").value = "";
  $("add-cliente").textContent = "＋ Añadir cliente";
  guardar(); pintarDatos(); pintarSelects();
};
$("cancel-cliente").onclick = () => {
  $("nc-nombre").value = ""; $("nc-nif").value = ""; $("nc-dom").value = "";
  editClienteIdx = null; $("add-cliente").textContent = "＋ Añadir cliente";
};
$("cancel-lugar").onclick = () => { ["nl-alias","nl-nombre","nl-dir","nl-pob"].forEach(id => $(id).value = ""); };
$("add-lugar").onclick = () => {
  const v = ["nl-nombre","nl-dir","nl-pob"].map(id => $(id).value.trim()).filter(Boolean).join("\n");
  if (!v) { alert("Escribe al menos el nombre o la dirección del lugar."); return; }
  if (!db.lugares.includes(v)) db.lugares.push(v);
  db.alias[v] = $("nl-alias").value.trim() || db.alias[v] || aliasAuto(v);
  ["nl-alias","nl-nombre","nl-dir","nl-pob"].forEach(id => $(id).value = "");
  guardar(); pintarDatos(); pintarSelects();
};
$("add-mercancia").onclick = () => { const v=$("nueva-mercancia").value.trim(); if(v){db.mercancias.push(v);$("nueva-mercancia").value="";guardar();pintarDatos();} };
$("add-vehiculo").onclick = () => { const v=$("nuevo-vehiculo").value.trim().toUpperCase(); if(v && !db.vehiculos.includes(v)){db.vehiculos.push(v);} $("nuevo-vehiculo").value="";guardar();pintarDatos();pintarSelects(); };
let editPlantillaIdx = null;
$("cancel-plantilla").onclick = () => {
  ["p-nombre","p-cliente","p-origen","p-destino","p-mercancia","p-peso","p-bultos","p-vol"].forEach(id => $(id).value = "");
  editPlantillaIdx = null; $("add-plantilla").textContent = "＋ Añadir ruta";
};
$("add-plantilla").onclick = () => {
  const l1 = t => (t||"").split("\n")[0].trim();
  const nombre = $("p-nombre").value.trim() || (l1($("p-origen").value) + (l1($("p-destino").value) ? " → " + l1($("p-destino").value) : "")).trim();
  if (!nombre) { alert("Pon un nombre a la ruta (o al menos origen y destino)."); return; }
  const p = { nombre, cliente: $("p-cliente").value.trim(),
    origen: $("p-origen").value.trim(), destino: $("p-destino").value.trim(),
    mercancia: $("p-mercancia").value.trim(),
    peso: $("p-peso").value.trim(), bultos: $("p-bultos").value.trim(), vol: $("p-vol").value.trim() };
  if (editPlantillaIdx != null) { db.plantillas[editPlantillaIdx] = p; editPlantillaIdx = null; }
  else {
    const i = db.plantillas.findIndex(x => x.nombre === nombre);
    if (i >= 0) db.plantillas[i] = p; else db.plantillas.push(p);
  }
  ["p-nombre","p-cliente","p-origen","p-destino","p-mercancia","p-peso","p-bultos","p-vol"].forEach(id => $(id).value = "");
  $("add-plantilla").textContent = "＋ Añadir ruta";
  guardar(); pintarDatos(); pintarSelects();
};

/* ---------- ajustes ---------- */
function cargarAjustes(){
  const T = db.transportista;
  $("a-token").value = db.token || "";
  $("a-empresa").value = T.empresa; $("a-nif").value = T.nif; $("a-domicilio").value = T.domicilio;
  $("a-matricula").value = T.matricula; $("a-conductor").value = T.conductor;
  $("a-dni").value = T.dni; $("a-telefono").value = T.telefono;
}
$("btn-guardar").onclick = () => {
  db.token = $("a-token").value.trim();
  db.transportista = {
    empresa: $("a-empresa").value.trim(), nif: $("a-nif").value.trim(),
    domicilio: $("a-domicilio").value.trim(), matricula: $("a-matricula").value.trim(),
    conductor: $("a-conductor").value.trim(), dni: $("a-dni").value.trim(),
    telefono: $("a-telefono").value.trim()
  };
  guardar();
  $("guardado-ok").textContent = "✅ Guardado en este móvil.";
  setTimeout(() => $("guardado-ok").textContent = "", 2500);
};

const APP_VERSION = "v62 · 13 dic 10:50";
document.addEventListener("DOMContentLoaded", () => { const v = $("version-app"); if (v) v.textContent = "Gonpalu 2026 · " + APP_VERSION; });
const vEl = $("version-app"); if (vEl) vEl.textContent = "Gonpalu 2026 · " + APP_VERSION;

/* ---------- actualización automática de la app ---------- */
if ("serviceWorker" in navigator) {
  let recargando = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (recargando) return; recargando = true;
    const intentar = () => { if (emitiendo || subiendoPend) setTimeout(intentar, 2000); else location.reload(); };
    intentar();
  });
}

/* ---------- subidas pendientes: reintento automático ---------- */
let subiendoPend = false;
function listaPendientes(){
  const lim = Date.now() - 3*86400000;
  return db.historial.filter(h => !h.subido && !h.firma && h.datos && new Date(h.fechaISO+"T00:00:00").getTime() >= lim);
}
function actualizarBanner(msg){
  const b = $("banner-pend"); if (!b) return;
  const n = listaPendientes().length;
  if (!n || !db.token) { b.classList.add("oculto"); return; }
  b.classList.remove("oculto");
  $("banner-txt").textContent = msg || ("⚠️ " + n + (n === 1 ? " DeCA SIN SUBIR a la nube" : " DeCAs SIN SUBIR a la nube") + " · reintentando…");
}
async function reintentarPendientes(manual){
  if (subiendoPend || emitiendo || !db.token) return;
  const lista = listaPendientes();
  if (!lista.length) { actualizarBanner(); return; }
  subiendoPend = true; actualizarBanner("⏳ Subiendo " + lista.length + " DeCA…");
  let subidos = 0;
  for (const h of lista) {
    try {
      const doc = construirPDF(h.datos, h.url, qrDataURL(h.url, 5));
      const r = await subirAGitHub(h.filename, doc.output("datauristring").split(",")[1], true);
      if (r.ok) { h.subido = true; subidos++; guardar(); logEvento("Subido en reintento automático: " + h.filename); }
      else if (manual) alert(r.error);
    } catch(e) {}
  }
  subiendoPend = false;
  pintarHistorial(); actualizarBanner();
  if (subidos) estado("ok","✅ <strong>" + subidos + " DeCA subido a la nube.</strong>");
}
$("banner-btn").onclick = () => reintentarPendientes(true);
window.addEventListener("online", () => reintentarPendientes(false));
document.addEventListener("visibilitychange", () => { if (!document.hidden) reintentarPendientes(false); });
setInterval(() => { if (listaPendientes().length) reintentarPendientes(false); }, 15000);

/* ---------- forzar actualización ---------- */
if ($("btn-actualizar")) $("btn-actualizar").onclick = async () => {
  $("btn-actualizar").textContent = "⏳ Actualizando…";
  try {
    if ("serviceWorker" in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map(r => r.unregister()));
    }
    if (window.caches) { const ks = await caches.keys(); await Promise.all(ks.map(k => caches.delete(k))); }
  } catch(e) {}
  location.replace(location.pathname + "?r=" + Date.now());
};

/* ---------- inicio ---------- */
pintarSelects();
$("vehiculo").value = db.transportista.matricula || "";
nuevoEnvio();
cargarAjustes();
actualizarBanner(); setTimeout(() => reintentarPendientes(false), 1500);
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js", { updateViaCache: "none" });

/* ---------- copia de seguridad ---------- */
try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch(e){}
(function(){
  const est = m => { $("backup-estado").textContent = m; };
  $("btn-backup").onclick = async () => {
    try {
      const d = new Date(), p = n => String(n).padStart(2,"0");
      const nombre = "copia-deca-" + d.getFullYear() + p(d.getMonth()+1) + p(d.getDate()) + "-" + p(d.getHours()) + p(d.getMinutes()) + ".json";
      const copia = Object.assign({}, db); copia.token = "";
      Object.keys(copia).forEach(k => { if (/token|clave|password|secret|llave/i.test(k)) delete copia[k]; });
      const file = new File([JSON.stringify(copia)], nombre, {type:"application/json"});
      if (navigator.canShare && navigator.canShare({files:[file]})) {
        await navigator.share({files:[file], title:"Copia DeCA"});
        est("✅ Copia lista. Elige 'Guardar en Archivos'.");
      } else {
        const u = URL.createObjectURL(file), a = document.createElement("a"); a.href = u; a.download = nombre; document.body.appendChild(a); a.click(); a.remove();
        est("✅ Copia descargada.");
      }
      logEvento("Copia de seguridad guardada: " + nombre);
    } catch(e){ est("⚠️ No se guardó la copia: " + (e && e.message || e)); }
  };
  $("file-restore").onchange = async ev => {
    try {
      const f = ev.target.files[0]; if (!f) return;
      const d = JSON.parse(await f.text());
      if (!d || !Array.isArray(d.historial)) throw new Error("no es una copia de DeCA");
      if (!confirm("¿Restaurar la copia? Sustituye los datos actuales de este móvil.")) return;
      // la llave de GitHub nunca viene de la copia: se conserva la que ya hay en este móvil
      let tokenActual = "";
      try { tokenActual = (JSON.parse(localStorage.getItem(LS) || "{}").token) || ""; } catch(e) {}
      Object.keys(d).forEach(k => { if (/token|clave|password|secret|llave/i.test(k)) delete d[k]; });
      d.token = tokenActual;
      localStorage.setItem(LS, JSON.stringify(d));
      est(tokenActual ? "✅ Copia restaurada. Reiniciando…" : "✅ Copia restaurada. Vuelve a poner la llave de GitHub en ⚙️ Ajustes. Reiniciando…"); setTimeout(() => location.reload(), tokenActual ? 800 : 4000);
    } catch(e){ est("⚠️ No se pudo restaurar: " + (e && e.message || e)); }
  };
})();

/* sin zoom por pellizco (iOS ignora user-scalable) */
["gesturestart","gesturechange","gestureend"].forEach(t => document.addEventListener(t, e => e.preventDefault(), {passive:false}));
document.addEventListener("touchmove", e => { if (e.touches && e.touches.length > 1) e.preventDefault(); }, {passive:false});

/* campos de texto que crecen con su contenido */
function autoAjustar(t){ if (!t.offsetParent) return; t.style.height = "auto"; t.style.height = (t.scrollHeight + 4) + "px"; }
document.addEventListener("input", e => { if (e.target && e.target.tagName === "TEXTAREA" && e.target.id !== "registro-eventos") autoAjustar(e.target); });
setInterval(() => { document.querySelectorAll("textarea").forEach(t => { if (t.id === "registro-eventos" || !t.offsetParent) return; const k = t.value + "|" + t.offsetWidth; if (t.dataset.k !== k) { t.dataset.k = k; autoAjustar(t); } }); }, 500);

/* ---------- datos añadidos desde sus DeCAs antiguos (solo se AÑADEN los que falten; una vez) ---------- */
const SEMILLA_V = 1;
const SEMILLA = {
  clientes: [
    { nombre: "Leroy Merlin España SLU", nif: "B84818442", domicilio: "Avenida de la Vega 2, 28108 Alcobendas (Madrid)" },
    { nombre: "Loaner Healthcare Services SL", nif: "B87033940", domicilio: "Avenida de Ajalvir 46 Nave 9, 28806 Alcalá de Henares (Madrid)" },
    { nombre: "Mougar Soluciones SL", nif: "B19328095", domicilio: "Robledal 5, 19290 Fontanar (Guadalajara)" },
    { nombre: "Ecomvalue 21 S.L.", nif: "B87374112", domicilio: "Calle Juan de Oro 4 Nave H, 28806 Alcalá de Henares (Madrid)" },
    { nombre: "Jaime", nif: "03126262X", domicilio: "Plaza de las Burgas 7, 2C, 19004 Guadalajara (Guadalajara)" }
  ],
  lugares: [
    "Gonpalu Transportes y Servicios SL, Calle Francisco Aritio, 156-158 Nave 22, 19004 Guadalajara (Guadalajara)",
    "Leroy Merlín SLU, Trafalgar sn. PI el Balconcillo, 19004 Guadalajara (Guadalajara)",
    "Mougar Soluciones, Francisco Calvo y Garrido, 19193 Taracena (Guadalajara)",
    "Leroy Merlin, Francisco Calvo y Garrido, 19193 Taracena (Guadalajara)",
    "Konica Minolta Taller, Calle Franklin, 28906 Getafe (Madrid)",
    "Johnson & Johnson, Avenida Fuentenueva 12, 28703 San Sebastián de los Reyes (Madrid)",
    "Feria de Valencia, Av. De les Fires, s/n Pobles de l'Oest, 46035 Valencia (Valencia)",
    "Loaner Healthcare Services SL, Avenida de Ajalvir 46 nave 9, 28806 Alcalá de Henares (Madrid)",
    "CBL Logistica, Av Fuentemar 22, 28820 Coslada (Madrid)",
    "Metro market Azuqueca, Conde Romanones 29, 19200 Azuqueca de Henares (Guadalajara)",
    "Asociación nacional de Industria, Calle Maestro Ángel Llorca, seis planta 12, 28003 Madrid (Madrid)",
    "Leroy Merlín LAS ROZAS, Autopista A6 km 22, 28232 Las Rozas (Madrid)",
    "Leroy Merlín SANSE MEGAPARK, A1 Salida 19, 28701 San Sebastián de los Reyes (Madrid)",
    "Ecomvalue 21 S.L., Calle Juan de Oro 4 Nave H, 28806 Alcalá de Henares (Madrid)",
    "Hispapost, Avenida Industria 22 nave 8, 28823 Coslada (Madrid)",
    "Cotsco Depot, Camino Lastra 101, 19190 Torija (Guadalajara)",
    "Jaime, Plaza de las Burgas 7, 2C, 19004 Guadalajara (Guadalajara)",
    "Jaime, Carretera de Almonacid, Almonacid de Zorita (Guadalajara)",
    "Complejo Pérez Mateos, Calle del Doctor Pérez Mateos SN, 03550 San Juan de Alicante (Alicante)",
    "Celia (particular), El paseo de la fraternidad 41, 28850 Torrejón (Madrid)",
    "Seitrans, Calle cerrajeros 9, 28830 San Fernando de Henares (Madrid)",
    "Estátiva proyectos y construcciones, Carrer Riu Rau, 1, 46117 Bétera (Valencia)",
    "ID Pinto, Calle Halcones 1, 28320 Pinto (Madrid)",
    "Greenvolt, Facultad de Farmacia, Pl. de Ramón y Cajal s/n, Moncloa, 28040 Madrid (Madrid)",
    "Sideraceros sl, Calle uranio 12, 28330 San Martín de la Vega (Madrid)",
    "Universidad politécnica madrid, Av complutense 30, 28040 Madrid (Madrid)",
    "Hotel Eurostars Puerta Madrid, Calle Juan Rizi 5, 28027 Madrid (Madrid)",
    "Juan Garicano (particular), Calle Menéndez Pidal número 20 3º C, 28036 Madrid (Madrid)",
    "Juan Antonio Mora, Calle Castelló 117 5º, 28006 Madrid (Madrid)",
    "Isabel (cliente particular), Calle hinojo 91 B urbanización Peña Lagos, 19129 Pareja (Guadalajara)"
  ],
  mercancias: ["Pellets", "Impresoras", "Material para cursos de medicina", "Cosméticos Bazar", "Bazar Construcción y Jardín (tienda)", "Soportes y embalajes", "Congeladores", "Vinotecas e impresoras", "Vinotecas y accesorios Feria", "Suelo vinílico", "Lastre obra", "Sobres papel", "Mudanza enseres", "Mesas cursos medicina", "Mercancía de bazar y jardín", "Varios bazar y jardín"]
};
function claveSem(s){ return String(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, ""); }
(function aplicarSemilla(){
  if ((db.semilla || 0) >= SEMILLA_V) return;
  const antes = [db.clientes.length, db.lugares.length, db.mercancias.length];
  const kc = new Set(db.clientes.map(c => claveSem(c.nombre)));
  SEMILLA.clientes.forEach(c => { if (!kc.has(claveSem(c.nombre))) { db.clientes.push(Object.assign({}, c)); kc.add(claveSem(c.nombre)); } });
  const kl = new Set(db.lugares.map(claveSem));
  SEMILLA.lugares.forEach(l => { if (!kl.has(claveSem(l))) { db.lugares.push(l); kl.add(claveSem(l)); } });
  const km = new Set(db.mercancias.map(claveSem));
  SEMILLA.mercancias.forEach(m => { if (!km.has(claveSem(m))) { db.mercancias.push(m); km.add(claveSem(m)); } });
  db.semilla = SEMILLA_V; guardar();
  try { logEvento("Datos añadidos de DeCAs antiguos: " + (db.clientes.length-antes[0]) + " clientes, " + (db.lugares.length-antes[1]) + " lugares, " + (db.mercancias.length-antes[2]) + " mercancías"); } catch(e){}
})();

/* ---------- rutas habituales sacadas de sus DeCAs antiguos (solo se AÑADEN las que falten; una vez) ---------- */
const NAVE = "Gonpalu Transportes y Servicios SL, Calle Francisco Aritio, 156-158 Nave 22, 19004 Guadalajara (Guadalajara)";
const BCN = "Bcn New Logistics SL, Avenida de Europa 5, 19290 Fontanar (Guadalajara)";
const LEROY_GU = "Leroy Merlín SLU, Trafalgar sn. PI el Balconcillo, 19004 Guadalajara (Guadalajara)";
const MOUGAR_TAR = "Mougar Soluciones, Francisco Calvo y Garrido, 19193 Taracena (Guadalajara)";
const LEROY_TAR = "Leroy Merlin, Francisco Calvo y Garrido, 19193 Taracena (Guadalajara)";
const CARREFOUR = "Centros comerciales Carrefour SA, Avenida construcción 2-4 Polígono Industrial Miralcampo, 19200 Azuqueca de Henares (Guadalajara)";
const LOANER = "Loaner Healthcare Services SL, Avenida de Ajalvir 46 nave 9, 28806 Alcalá de Henares (Madrid)";
const RUTAS_SEMILLA = [
  { nombre: "Mougar Taracena → Leroy Guadalajara (Pellets)", cliente: "Leroy Merlin España SLU", origen: MOUGAR_TAR, destino: LEROY_GU, mercancia: "Pellets" },
  { nombre: "Leroy Taracena → Leroy Guadalajara (Pellets)", cliente: "Leroy Merlin España SLU", origen: LEROY_TAR, destino: LEROY_GU, mercancia: "Pellets" },
  { nombre: "Leroy Guadalajara → Mougar Taracena (Bazar)", cliente: "Leroy Merlin España SLU", origen: LEROY_GU, destino: MOUGAR_TAR, mercancia: "Bazar Construcción y Jardín (tienda)" },
  { nombre: "Mougar Taracena → Leroy Guadalajara", cliente: "Mougar Soluciones SL", origen: MOUGAR_TAR, destino: LEROY_GU, mercancia: "" },
  { nombre: "BCN → Carrefour Azuqueca", cliente: "Bcn New Logistics SL", origen: BCN, destino: CARREFOUR, mercancia: "Vinotecas" },
  { nombre: "BCN → Nave Guadalajara (Impresoras)", cliente: "Bcn New Logistics SL", origen: BCN, destino: NAVE, mercancia: "Impresoras" },
  { nombre: "BCN → Konica Minolta Getafe", cliente: "Bcn New Logistics SL", origen: BCN, destino: "Konica Minolta Taller, Calle Franklin, 28906 Getafe (Madrid)", mercancia: "Impresoras" },
  { nombre: "Nave Guadalajara → BCN (Impresoras)", cliente: "Bcn New Logistics SL", origen: NAVE, destino: BCN, mercancia: "Impresoras" },
  { nombre: "Nave Guadalajara → Carrefour Azuqueca", cliente: "Bcn New Logistics SL", origen: NAVE, destino: CARREFOUR, mercancia: "" },
  { nombre: "CBL Coslada → Carrefour Azuqueca", cliente: "Bcn New Logistics SL", origen: "CBL Logistica, Av Fuentemar 22, 28820 Coslada (Madrid)", destino: CARREFOUR, mercancia: "Cosméticos Bazar" },
  { nombre: "Loaner: Nave → Loaner Alcalá", cliente: "Loaner Healthcare Services SL", origen: NAVE, destino: LOANER, mercancia: "Material para cursos de medicina" },
  { nombre: "Loaner: Nave → Johnson & Johnson", cliente: "Loaner Healthcare Services SL", origen: NAVE, destino: "Johnson & Johnson, Avenida Fuentenueva 12, 28703 San Sebastián de los Reyes (Madrid)", mercancia: "Material para cursos de medicina" }
];
(function aplicarRutasSemilla(){
  if (db.semillaRutas) return;
  const k = p => claveSem(p.cliente + "|" + p.origen + "|" + p.destino);
  const ks = new Set(db.plantillas.map(k)), kn = new Set(db.plantillas.map(p => claveSem(p.nombre)));
  let n = 0;
  RUTAS_SEMILLA.forEach(r => {
    if (ks.has(k(r)) || kn.has(claveSem(r.nombre))) return;
    db.plantillas.push({ nombre: r.nombre, cliente: r.cliente, origen: r.origen, destino: r.destino, mercancia: r.mercancia, peso: "", bultos: "", vol: "" });
    ks.add(k(r)); kn.add(claveSem(r.nombre)); n++;
  });
  const kl = new Set(db.lugares.map(claveSem));
  [NAVE, BCN, LEROY_GU, MOUGAR_TAR, LEROY_TAR, CARREFOUR, LOANER].forEach(l => { if (!kl.has(claveSem(l))) { db.lugares.push(l); kl.add(claveSem(l)); } });
  db.semillaRutas = 1; guardar();
  try { logEvento("Rutas habituales añadidas de DeCAs antiguos: " + n); } catch(e){}
})();

/* ---------- sugerencias mientras escribe (compatible con iPhone) ---------- */
function normSug(s){ return String(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase(); }
document.addEventListener("input", ev => {
  const input = ev.target;
  if (!input || !(input.tagName === "INPUT" || input.tagName === "TEXTAREA")) return;
  const caja = input.closest(".combo"); if (!caja) return;
  const btn = caja.querySelector(".btn-combo"); const cfg = btn && COMBOS[btn.dataset.combo];
  if (!cfg) return;
  const sig = caja.nextElementSibling; if (sig && sig.classList.contains("lista-combo")) sig.remove();
  const q = normSug(input.value).trim(); if (!q) return;
  const esL = btn.dataset.combo === "lugares";
  const vals = cfg.valores();
  const empieza = [], palabra = [];
  const q1 = q.split(/\s+/).length === 1;
  vals.forEach(v => {
    const n = normSug(esL ? aliasDe(v) + " " + v : v), na = normSug(esL ? aliasDe(v) : v);
    if (normSug(v) === q || na === q) return;
    if (na.startsWith(q) || normSug(v).startsWith(q)) empieza.push(v);
    else if (q1 && n.split(/[^a-z0-9]+/).some(w => w && w.startsWith(q))) palabra.push(v);
  });
  const key = v => esL ? aliasDe(v) : v;
  const sort = (x, y) => key(x).localeCompare(key(y), "es");
  const res = empieza.sort(sort).concat(palabra.sort(sort)).slice(0, 30);
  if (!res.length) return;
  cerrarCombos();
  const lista = document.createElement("div"); lista.className = "lista-combo";
  res.forEach(v => {
    const b = crearOpcion(esL, v);
    b.onclick = () => { input.value = v; input.dispatchEvent(new Event("change")); cerrarCombos(); autoAjustar(input); };
    lista.appendChild(b);
  });
  caja.after(lista);
});

/* ---------- alias de lugares y listas de 5 filas con scroll ---------- */
asegurarAlias();
if ($("lista-lugares")) pintarDatos();
function limitar5(el){
  const hijos = Array.from(el.children);
  if (hijos.length <= 5) { el.style.maxHeight = ""; el.style.overflowY = ""; el.dataset.lim = hijos.length + "|ok"; return; }
  const h = hijos.slice(0, 5).reduce((s, c) => s + c.getBoundingClientRect().height, 0);
  if (h < 10) return;
  el.style.maxHeight = Math.ceil(h) + "px"; el.style.overflowY = "auto"; el.style.webkitOverflowScrolling = "touch";
  el.dataset.lim = hijos.length + "|" + Math.round(h);
}
setInterval(() => {
  document.querySelectorAll(".lista-combo, #lista-clientes, #lista-lugares, #lista-mercancias, #lista-vehiculos, #lista-plantillas").forEach(el => {
    if (!el.offsetParent) return;
    const n = el.children.length;
    if (!el.dataset.lim || !el.dataset.lim.startsWith(n + "|")) limitar5(el);
  });
}, 300);

/* al volver de ver/guardar un PDF (iOS recarga la app), volver a la pestaña donde estaba (si fue hace poco) */
(function restaurarVista(){
  try {
    const o = JSON.parse(localStorage.getItem("gonpalu-vista") || "null");
    if (o && ["historial","datos","ajustes"].includes(o.v) && Date.now() - o.t < 3*60*1000) ir(o.v);
  } catch(e) {}
})();

/* buscador de rutas habituales (pantalla DeCA): escribe y salen las rutas que coinciden */
if ($("ruta-buscar")) $("ruta-buscar").addEventListener("input", () => {
  const inp = $("ruta-buscar"), caja = inp.closest(".combo");
  const sig = caja.nextElementSibling; if (sig && sig.classList.contains("lista-combo")) sig.remove();
  const toks = normSug(inp.value).split(/\s+/).filter(Boolean); if (!toks.length) return;
  const res = db.plantillas.filter(p => {
    const pal = normSug(p.nombre).split(/[^a-z0-9]+/).filter(Boolean);
    return toks.every(tk => pal.some(w => w.startsWith(tk)));
  }).sort((x, y) => x.nombre.localeCompare(y.nombre, "es"));
  cerrarCombos();
  const lista = document.createElement("div"); lista.className = "lista-combo";
  if (!res.length) { const b = document.createElement("button"); b.type = "button"; b.disabled = true; b.textContent = "(ninguna ruta coincide)"; lista.appendChild(b); }
  res.forEach(p => { const b = document.createElement("button"); b.type = "button"; b.textContent = "🔁 " + p.nombre; b.onclick = () => { aplicarPlantilla(p); cerrarCombos(); inp.value = ""; }; lista.appendChild(b); });
  caja.after(lista);
});

/* ===== Dictado: rellenar el formulario del DeCA desde una frase (mismo sistema que el Calendario) ===== */
const D2_NUM = {cero:0,un:1,uno:1,una:1,dos:2,tres:3,cuatro:4,cinco:5,seis:6,siete:7,ocho:8,nueve:9,diez:10,once:11,doce:12,trece:13,catorce:14,quince:15,dieciseis:16,diecisiete:17,dieciocho:18,diecinueve:19,veinte:20,veintiuno:21,veintiun:21,veintidos:22,veintitres:23,veinticuatro:24,veinticinco:25,veintiseis:26,veintisiete:27,veintiocho:28,veintinueve:29,treinta:30,cuarenta:40,cincuenta:50,sesenta:60,setenta:70,ochenta:80,noventa:90,cien:100,ciento:100,doscientos:200,trescientos:300,cuatrocientos:400,quinientos:500,seiscientos:600,setecientos:700,ochocientos:800,novecientos:900};
const D2_DIAS = {domingo:0,lunes:1,martes:2,miercoles:3,jueves:4,viernes:5,sabado:6};
const D2_MESES = {enero:0,febrero:1,marzo:2,abril:3,mayo:4,junio:5,julio:6,agosto:7,septiembre:8,setiembre:8,octubre:9,noviembre:10,diciembre:11};
function ddNorm(s){
  return String(s).toLowerCase().replace(/[áàäâ]/g,"a").replace(/[éèëê]/g,"e").replace(/[íìïî]/g,"i").replace(/[óòöô]/g,"o").replace(/[úùüû]/g,"u").replace(/ñ/g,"n")
    .replace(/[,;¡!¿?"]/g," ").replace(/\.(?!\d)/g," ").replace(/\s+/g," ").trim();
}
function ddNumeros(t){
  const tk = t.split(" "); const out = []; let i = 0;
  const esN = w => Object.prototype.hasOwnProperty.call(D2_NUM, w) || w === "mil";
  while (i < tk.length) {
    if (!esN(tk[i])) { out.push(tk[i]); i++; continue; }
    let total = 0, cur = 0, j = i;
    while (j < tk.length) {
      const w = tk[j];
      if (w === "mil") { total += (cur || 1) * 1000; cur = 0; j++; }
      else if (Object.prototype.hasOwnProperty.call(D2_NUM, w)) { cur += D2_NUM[w]; j++; }
      else if (w === "y" && j + 1 < tk.length && Object.prototype.hasOwnProperty.call(D2_NUM, tk[j+1]) && D2_NUM[tk[j+1]] < 10 && cur >= 20) { j++; }
      else break;
    }
    out.push(String(total + cur)); i = j;
  }
  return out.join(" ");
}
function ddPad(n){ return ("0" + n).slice(-2); }
function ddISO(d){ return d.getFullYear() + "-" + ddPad(d.getMonth()+1) + "-" + ddPad(d.getDate()); }
function ddRh(x){ return x.replace(/rh/g, "r").replace(/h/g, "").replace(/v/g, "b").replace(/z/g, "s"); }
function ddLev(a, b){ const d = []; for (let i = 0; i <= a.length; i++) d[i] = [i]; for (let j = 1; j <= b.length; j++) d[0][j] = j; for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i-1][j] + 1, d[i][j-1] + 1, d[i-1][j-1] + (a[i-1] === b[j-1] ? 0 : 1)); return d[a.length][b.length]; }
/* devuelve true si la palabra w (>=3 letras) aparece en t, con tolerancia a faltas del dictado */
function ddPalOida(t, w){
  const tk = t.split(" ");
  for (const x of tk) {
    if (x.length < 3) continue;
    if (x === w) return true;
    const lim = w.length >= 8 ? 2 : 1;
    if (Math.abs(x.length - w.length) <= 1 && ddLev(ddRh(x), ddRh(w)) <= lim) return true;
  }
  return false;
}
/* puntúa cuánto coincide un nombre conocido (cliente, lugar, mercancía) con el texto */
function ddScore(t, nombre){
  const n = ddNorm(nombre);
  const ws = [...new Set(n.split(/[^a-z0-9]+/).filter(w => w.length >= 4 && !/^\d+$/.test(w)))];
  const full = n.length > 2 && t.indexOf(n) >= 0;
  if (!ws.length) return { m: full ? 1 : 0, tot: 1, full };
  let m = 0; ws.forEach(w => { if (ddPalOida(t, w)) m++; });
  return { m, tot: ws.length, full };
}
/* el mejor candidato de una lista; empate = duda (devuelve lista de nombres) */
function ddElegir(t, items, nombreDe){
  const cands = items.map(it => ({ it, n: nombreDe(it), s: ddScore(t, nombreDe(it)) })).filter(c => c.s.full || c.s.m >= 1);
  if (!cands.length) return null;
  cands.sort((x, y) => (y.s.full - x.s.full) || (y.s.m - x.s.m));
  if (cands.length > 1 && !cands[0].s.full && cands[0].s.m === cands[1].s.m && cands[0].s.m < 2) return { duda: cands.slice(0, 4).map(c => c.n) };
  return { v: cands[0].it, n: cands[0].n };
}
function ddCapital(s){ s = s.trim(); return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; }

function ddPrimeraFila(){ let e = document.querySelector("#envios .envio"); if (!e && typeof nuevoEnvio === "function") { nuevoEnvio(); e = document.querySelector("#envios .envio"); } return e; }
function ddCampo(cls){ const e = ddPrimeraFila(); return e ? e.querySelector("." + cls) : null; }
function ddVal(cls){ const e = ddCampo(cls); return (e && e.value || "").trim(); }

function ddInterpretar(orig, hoy){
  const r = { cliente:null, clienteNuevo:null, origen:null, destino:null, mercancia:null, cantidad:null, unidad:null, peso:null, vol:null, fecha:null, albaran:null, matricula:null, observ:null, dudas:{}, ok:{} };
  let t0 = ddNorm(orig);
  // observaciones (cola del texto)
  let m = t0.match(/\bobservaciones\b (.+)$/);
  if (m) {
    const mo = orig.match(/observaciones[:\s]+(.+)$/i);
    r.observ = ddCapital((mo ? mo[1] : m[1]).trim());
    t0 = t0.slice(0, m.index).trim(); r.ok.observ = true;
  }
  // albarán
  m = t0.match(/\balbaran\b (?:numero |n )?([a-z0-9\/-]+)/);
  if (m) { r.albaran = m[1].toUpperCase(); t0 = (t0.slice(0, m.index) + " " + t0.slice(m.index + m[0].length)).replace(/\s+/g," ").trim(); r.ok.albaran = true; }
  // matrícula
  m = t0.match(/\bmatricula\b ([a-z0-9]+)/);
  if (m) { r.matricula = m[1].toUpperCase(); t0 = (t0.slice(0, m.index) + " " + t0.slice(m.index + m[0].length)).replace(/\s+/g," ").trim(); r.ok.matricula = true; }
  let t = ddNumeros(t0).replace(/\b(unos|unas|aprox\w*|mas o menos|alrededor de|en torno a)\b/g, " ").replace(/\s+/g, " ").trim();

  // PESO
  let mp;
  if ((mp = t.match(/\b(\d{1,3}(?:\.\d{3})+|\d+(?:,\d+)?|\d+(?:\.\d+)?) ?(kilos?|kg|kgs|kilogramos|toneladas?|tn)\b/))) {
    let v = mp[1];
    if (/^\d{1,3}(\.\d{3})+$/.test(v)) v = v.replace(/\./g, ""); else v = v.replace(",", ".");
    let num = parseFloat(v); if (/^(tonelada|toneladas|tn)$/.test(mp[2])) num = num * 1000;
    r.peso = String(Math.round(num * 100) / 100); r.ok.peso = true;
    t = (t.slice(0, mp.index) + " " + t.slice(mp.index + mp[0].length)).replace(/\s+/g," ").trim();
  } else r.dudas.peso = "No he oído el peso.";

  // VOLUMEN
  let mv;
  if ((mv = t.match(/\b(\d+(?:[.,]\d+)?) ?(m3|mc|metros cubicos|cubos)\b/))) {
    r.vol = mv[1].replace(",", "."); r.ok.vol = true;
    t = (t.slice(0, mv.index) + " " + t.slice(mv.index + mv[0].length)).replace(/\s+/g," ").trim();
  } else r.dudas.vol = "No he oído el volumen.";

  // CANTIDAD (+ mercancía pegada: "7 palets de pellets")
  let mc;
  if ((mc = t.match(/\b(\d+) ?(palets?|pales|bultos?|unidades)(?: de ([a-z0-9 ]+?))?(?= (?:de|desde|a|hasta|para|con|y|e|o|hoy|manana|pasado|el|lunes|martes|miercoles|jueves|viernes|sabado|domingo)\b| \d|$)/))) {
    r.cantidad = mc[1]; r.unidad = /^bulto/.test(mc[2]) ? "Bultos" : "Palets"; r.ok.cantidad = true;
    if (mc[3]) r.mercancia = ddCapital(mc[3].trim());
    t = (t.slice(0, mc.index) + " " + t.slice(mc.index + mc[0].length)).replace(/\s+/g," ").trim();
  } else r.dudas.cantidad = "No he oído la cantidad de palets o bultos.";

  // FECHA
  const hoy0 = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
  let d = null, md;
  if (/\bpasado manana\b/.test(t)) { d = new Date(hoy0); d.setDate(d.getDate() + 2); }
  else if (/\bmanana\b/.test(t)) { d = new Date(hoy0); d.setDate(d.getDate() + 1); }
  else if (/\bhoy\b/.test(t)) { d = new Date(hoy0); }
  else if ((md = t.match(/\b(\d{1,2})[\/-](\d{1,2})(?:[\/-](\d{2,4}))?\b/))) {
    d = new Date(hoy0.getFullYear(), +md[2] - 1, +md[1]);
    if (md[3]) d.setFullYear(+md[3] < 100 ? 2000 + +md[3] : +md[3]); else if (d < hoy0) d.setFullYear(d.getFullYear() + 1);
  }
  else if ((md = t.match(/\b(?:el )?(?:dia )?(\d{1,2}) de (enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre)\b/))) {
    d = new Date(hoy0.getFullYear(), D2_MESES[md[2]], +md[1]); if (d < hoy0) d.setFullYear(d.getFullYear() + 1);
  }
  else if ((md = t.match(/\b(lunes|martes|miercoles|jueves|viernes|sabado|domingo)\b/))) {
    const objetivo = D2_DIAS[md[1]]; let dif = (objetivo - hoy0.getDay() + 7) % 7; if (dif === 0) dif = 7;
    d = new Date(hoy0); d.setDate(d.getDate() + dif);
  }
  if (d) { r.fecha = ddISO(d); r.ok.fecha = true;
    t = t.replace(/pasado manana|manana|hoy|lunes|martes|miercoles|jueves|viernes|sabado|domingo/g, " ").replace(/\s+/g," ").trim();
  }

  const fragALugar = frag0 => {
    let frag = frag0.trim().replace(/^(?:de|desde|a|hasta|para|con|y|e|o)\b\s*/i, "").replace(/\s*\b(?:de|a|para|con|y|e|o)$/i, "").trim();
    if (!frag) return null;
    const el = ddElegir(frag, db.lugares, l => aliasDe(l) + " " + l);
    if (el && el.v) return { v: el.v, ok: true };
    if (el && el.duda) { const corto = frag.split(" ").slice(0, 7).join(" "); return { v: ddCapital(corto), ok: false, duda: el.duda }; }
    if (frag.split(" ").length <= 7) return { v: ddCapital(frag), ok: false };
    return null;
  };
  m = t.match(/\b(?:de|desde)\b (.+?) \b(?:a|hasta)\b (.+?)(?= (?:con|para|hoy|manana|pasado|el dia|observaciones|matricula|albaran)\b| \d|$)/);
  if (m) {
    const o = fragALugar(m[1]), ds = fragALugar(m[2]);
    if (o) { r.origen = o.v; r.ok.origen = o.ok; if (!o.ok) r.dudas.origen = "Origen «" + o.v + "»: revísalo" + (o.duda ? " (¿" + o.duda.join(" / ") + "?)" : "") + "."; }
    if (ds) { r.destino = ds.v; r.ok.destino = ds.ok; if (!ds.ok) r.dudas.destino = "Destino «" + ds.v + "»: revísalo" + (ds.duda ? " (¿" + ds.duda.join(" / ") + "?)" : "") + "."; }
    t = (t.slice(0, m.index) + " " + t.slice(m.index + m[0].length)).replace(/\s+/g," ").trim();
  }

  // CLIENTE (cargador): lista conocida, si no "para X"
  const elegidoC = ddElegir(t, db.clientes, c => c.nombre);
  if (elegidoC && elegidoC.v) {
    r.cliente = elegidoC.n; r.ok.cliente = true;
    const nc = ddNorm(r.cliente);
    if (t.indexOf(nc) >= 0) t = t.replace(nc, " ").replace(/\s+/g, " ").trim();
    else { const wsc = new Set(nc.split(/[^a-z0-9]+/).filter(w => w.length >= 4)); t = t.split(" ").filter(x => !wsc.has(x)).join(" "); }
  }
  else if (elegidoC && elegidoC.duda) { r.dudas.cliente = "¿Cuál de estos cargadores? " + elegidoC.duda.join(" / "); }
  else {
    m = t.match(/\bpara ([a-z][a-z ]*?)(?= (?:de|desde|con|hoy|manana|pasado|el|a las|para el|lunes|martes|miercoles|jueves|viernes|sabado|domingo)\b| \d|$)/);
    if (m && m[1].trim().length >= 3) { r.clienteNuevo = ddCapital(m[1].trim()); r.dudas.cliente = "«" + r.clienteNuevo + "» no está en tus clientes. Lo pongo como nuevo: revisa el nombre y su NIF."; t = (t.slice(0, m.index) + " " + t.slice(m.index + m[0].length)).replace(/\s+/g," ").trim(); }
    else r.dudas.cliente = "No reconozco el cargador.";
  }

  // ORIGEN y DESTINO: "de X a Y" explícito, si no, lugares conocidos por orden de aparición
  if (!r.origen) {
    const puntuados = db.lugares.map(l => {
      const a = ddScore(t, aliasDe(l) + " " + l);
      const ws = ddNorm(aliasDe(l)).split(/[^a-z0-9]+/).filter(w => w.length >= 4);
      let pos = 999; ws.forEach(w => { const p2 = t.indexOf(w); if (p2 >= 0 && p2 < pos) pos = p2; });
      return { l, s: a, pos };
    }).filter(c => c.s.full || c.s.m >= 2 || (c.s.m >= 1 && c.s.m === c.s.tot)).sort((x, y) => x.pos - y.pos);
    if (puntuados[0]) { r.origen = puntuados[0].l; r.ok.origen = true; }
    if (puntuados[1]) { r.destino = puntuados[1].l; r.ok.destino = true; }
  }
  if (!r.origen) r.dudas.origen = r.dudas.origen || "No he oído el origen.";
  if (!r.destino) r.dudas.destino = r.dudas.destino || "No he oído el destino.";

  // MERCANCÍA: la que venía pegada a la cantidad, una conocida, o las palabras que sobren
  if (r.mercancia) {
    const el = ddElegir(r.mercancia, db.mercancias, x => x);
    if (el && el.v) r.mercancia = el.v;
    r.ok.mercancia = true;
  } else {
    const el = ddElegir(t, db.mercancias, x => x);
    if (el && el.v) { r.mercancia = el.v; r.ok.mercancia = true; }
    else {
      const rel = new Set("y e o la el los las lo un una unos unas de del al a en por para con que se son sera es hoy manana pasado esta este tarde noche dia dias deca apunta apunte apuntar anota anotar pon poner pone aviso servicio cliente cargador numero cantidad palets palet pales bultos unidades kilos kilo kg toneladas peso volumen metros cubicos m3 aproximadamente aprox hora horas matricula albaran observaciones lunes martes miercoles jueves viernes sabado domingo enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre dame mi un nuevo nueva emitir emite origen destino desde hasta".split(" "));
      if (r.cliente) ddNorm(r.cliente).split(" ").forEach(w => rel.add(w));
      if (r.origen) ddNorm(r.origen).split(/[^a-z0-9]+/).forEach(w => rel.add(w));
      if (r.destino) ddNorm(r.destino).split(/[^a-z0-9]+/).forEach(w => rel.add(w));
      const nuevo = t.split(" ").filter(w => w && !rel.has(w) && !/\d/.test(w));
      if (nuevo.length && nuevo.length <= 4) { r.mercancia = ddCapital(nuevo.join(" ")); r.ok.mercancia = true; r.dudas.mercancia = "Mercancía «" + r.mercancia + "»: revísala."; }
      else r.dudas.mercancia = "No he oído la mercancía.";
    }
  }
  return r;
}

/* Confirmaciones del dictado: último valor entendido claro por campo ("" = sin confirmar) */
let ddConf = { cliente:"", origen:"", destino:"", mercancia:"", cantidad:"", peso:"", vol:"", fecha:"" };
let ddDudas = {};
function ddConfirmados(){
  return {
    cliente: ddConf.cliente !== "" && ddConf.cliente === ($("c-nombre").value || "").trim(),
    origen: ddConf.origen !== "" && ddConf.origen === ddVal("e-origen"),
    destino: ddConf.destino !== "" && ddConf.destino === ddVal("e-destino"),
    mercancia: ddConf.mercancia !== "" && ddConf.mercancia === ddVal("e-mercancia"),
    cantidad: ddConf.cantidad !== "" && ddConf.cantidad === ddVal("e-bultos"),
    peso: ddConf.peso !== "" && ddConf.peso === ddVal("e-peso"),
    vol: ddConf.vol !== "" && ddConf.vol === ddVal("e-vol"),
    fecha: ddVal("e-fecha") !== ""
  };
}
function ddMarcarEl(el, malo){ if (el) el.classList.toggle("dud", !!malo); }
function ddPintar(){
  const res = $("dd-res");
  const conf = ddConfirmados();
  const verde = (lab, v) => "<div class='d-ok'>✔️ " + lab + ": " + v + "</div>";
  const roja = t => "<div class='d-mal'>❗ " + t + "</div>";
  const lineas = []; const faltan = [];
  if (conf.cliente) lineas.push(verde("cargador", ($("c-nombre").value || "").trim())); else { faltan.push("el cargador"); lineas.push(roja(ddDudas.cliente || "Falta el cargador.")); }
  if (conf.origen) lineas.push(verde("origen", ddVal("e-origen").replace(/\n/g, ", "))); else { faltan.push("el origen"); lineas.push(roja(ddDudas.origen || "Falta el origen.")); }
  if (conf.destino) lineas.push(verde("destino", ddVal("e-destino").replace(/\n/g, ", "))); else { faltan.push("el destino"); lineas.push(roja(ddDudas.destino || "Falta el destino.")); }
  if (conf.mercancia) lineas.push(verde("mercancía", ddVal("e-mercancia"))); else { faltan.push("la mercancía"); lineas.push(roja(ddDudas.mercancia || "Falta la mercancía.")); }
  if (conf.cantidad) { const u = (ddPrimeraFila().querySelector(".tipo-op.sel") || {}).textContent || ""; lineas.push(verde("cantidad", ddVal("e-bultos") + " " + u)); } else { faltan.push("la cantidad"); lineas.push(roja(ddDudas.cantidad || "Falta la cantidad.")); }
  if (conf.peso) lineas.push(verde("peso", ddVal("e-peso") + " kg")); else { faltan.push("el peso"); lineas.push(roja(ddDudas.peso || "Falta el peso.")); }
  if (conf.vol) lineas.push(verde("volumen", ddVal("e-vol") + " m³")); else { faltan.push("el volumen"); lineas.push(roja(ddDudas.vol || "Falta el volumen.")); }
  const f = ddVal("e-fecha");
  lineas.push(verde("fecha", f ? fmtFecha(f) + (f === hoyISO() ? " (hoy)" : "") : "(sin fecha)"));
  if (ddVal("e-albaran")) lineas.push(verde("albarán", ddVal("e-albaran")));
  const nota = faltan.length ? "Dicta solo lo que falta: " + faltan.join(", ") + ". No se emite nada solo." : "Todo listo. Revisa y pulsa:";
  res.innerHTML = lineas.join("") + "<div class='d-nota'>" + nota + "</div>";
  if (!faltan.length) {
    const b = document.createElement("button");
    b.type = "button"; b.id = "dd-emitir"; b.className = "boton d-apuntar-btn";
    b.textContent = (typeof modificando !== "undefined" && modificando) ? "✅ Guardar la modificación" : "✅ Emitir DeCA";
    b.onclick = () => { if (!b.disabled) { b.disabled = true; $("btn-generar").click(); setTimeout(() => { b.disabled = false; }, 1500); } };
    res.appendChild(b);
    b.scrollIntoView({ block:"nearest" });
  }
  return faltan;
}
function ddRefrescar(){ if ($("dd-res").innerHTML) ddPintar(); }
function ddRellenar(){
  const texto = $("dd-texto").value.trim();
  const res = $("dd-res");
  if (!texto) { res.innerHTML = ""; return; }
  ddPrimeraFila();
  const prev = ddConfirmados();
  const r = ddInterpretar(texto, new Date());
  if (!prev.cliente) {
    if (r.cliente) $("c-nombre").value = r.cliente;
    else if (r.clienteNuevo) $("c-nombre").value = r.clienteNuevo;
  }
  if (!prev.origen && r.origen) ddCampo("e-origen").value = r.origen;
  if (!prev.destino && r.destino) ddCampo("e-destino").value = r.destino;
  if (!prev.mercancia && r.mercancia) ddCampo("e-mercancia").value = r.mercancia;
  if (!prev.cantidad && r.cantidad) {
    ddCampo("e-bultos").value = r.cantidad;
    ddPrimeraFila().querySelectorAll(".tipo-op").forEach(b2 => b2.classList.toggle("sel", b2.dataset.t === (r.unidad || "Palets")));
  }
  if (!prev.peso && r.peso) ddCampo("e-peso").value = r.peso;
  if (!prev.vol && r.vol) ddCampo("e-vol").value = r.vol;
  if (r.fecha) ddCampo("e-fecha").value = r.fecha;
  if (r.albaran) ddCampo("e-albaran").value = r.albaran;
  if (r.matricula) $("vehiculo").value = r.matricula;
  if (r.observ) $("observ-t").value = r.observ;
  if (!prev.cliente && r.ok.cliente) ddConf.cliente = r.cliente;
  if (!prev.cliente && r.clienteNuevo) ddConf.cliente = r.clienteNuevo;
  if (!prev.origen && r.ok.origen) ddConf.origen = r.origen;
  if (!prev.destino && r.ok.destino) ddConf.destino = r.destino;
  if (!prev.mercancia && r.ok.mercancia) ddConf.mercancia = r.mercancia;
  if (!prev.cantidad && r.ok.cantidad) ddConf.cantidad = String(r.cantidad);
  if (!prev.peso && r.ok.peso) ddConf.peso = String(r.peso);
  if (!prev.vol && r.ok.vol) ddConf.vol = String(r.vol);
  if (r.fecha) ddConf.fecha = r.fecha; else ddConf.fecha = ddVal("e-fecha");
  ddDudas = r.dudas;
  const conf = ddConfirmados();
  ddMarcarEl($("c-nombre"), !conf.cliente);
  ddMarcarEl(ddCampo("e-origen"), !conf.origen); ddMarcarEl(ddCampo("e-destino"), !conf.destino);
  ddMarcarEl(ddCampo("e-mercancia"), !conf.mercancia); ddMarcarEl(ddCampo("e-bultos"), !conf.cantidad);
  ddMarcarEl(ddCampo("e-peso"), !conf.peso); ddMarcarEl(ddCampo("e-vol"), !conf.vol);
  const faltan = ddPintar();
  if (faltan.length) { const t = $("dd-texto"); t.value = ""; t.focus(); t.select(); }
  return r;
}
(function(){
  const caja = document.createElement("div"); caja.id = "dd-caja"; caja.className = "d-caja";
  caja.innerHTML = '<label for="dd-texto">🎙️ Dictar el DeCA</label>' +
    '<textarea id="dd-texto" rows="3" placeholder="Toca aquí y usa el micro del teclado. Ej.: Deca para Leroy Merlin de Azuqueca a Taracena, 7 palets de pellets, unos 7200 kilos y 8 metros cúbicos"></textarea>' +
    '<div class="d-fila"><button class="boton boton-principal" id="dd-rellenar" type="button" style="margin-top:0">✨ Rellenar formulario</button><button class="boton boton-suave" id="dd-limpiar" type="button" style="margin-top:0">🧹 Limpiar formulario</button></div>' +
    '<div id="dd-res"></div>';
  const anchor = document.querySelector("#vista-nuevo .combo");
  anchor.parentNode.insertBefore(caja, anchor);
  const st = document.createElement("style");
  st.textContent = ".d-caja{background:#1d2630;border-radius:14px;padding:12px;margin-bottom:14px;} .d-caja textarea{width:100%;} .d-fila{display:flex;gap:8px;margin-top:8px;} .d-fila button{flex:1;} .dud{border:2px solid #e5484d !important;background:#3a1a1c !important;} .d-ok{color:#b8f0cf;margin-top:4px;} .d-mal{color:#ff9a9a;margin-top:4px;font-weight:700;} .d-nota{opacity:.8;margin-top:8px;font-size:15px;} .d-apuntar-btn{width:100%;margin-top:10px;background:#1e9e52 !important;border-color:#1e9e52 !important;color:#fff !important;font-weight:700;font-size:18px;} .d-apuntar-btn:disabled{opacity:.6;}";
  document.head.appendChild(st);
  $("dd-rellenar").onclick = ddRellenar;
  $("dd-limpiar").onclick = () => {
    $("dd-texto").value = ""; $("dd-res").innerHTML = "";
    ddConf = { cliente:"", origen:"", destino:"", mercancia:"", cantidad:"", peso:"", vol:"", fecha:"" }; ddDudas = {};
    document.querySelectorAll("#vista-nuevo .dud").forEach(e => e.classList.remove("dud"));
    $("btn-limpiar").click();
  };
  $("c-nombre").addEventListener("input", () => { ddConf.cliente = ($("c-nombre").value || "").trim(); $("c-nombre").classList.remove("dud"); ddRefrescar(); });
  $("envios").addEventListener("input", ev => {
    const el = ev.target; if (!el || !el.classList) return;
    const mapa = { "e-origen":"origen", "e-destino":"destino", "e-mercancia":"mercancia", "e-bultos":"cantidad", "e-peso":"peso", "e-vol":"vol", "e-fecha":"fecha" };
    for (const c in mapa) if (el.classList.contains(c)) { ddConf[mapa[c]] = (el.value || "").trim(); el.classList.remove("dud"); ddRefrescar(); break; }
  });
  // limpiar el dictado cuando el DeCA se ha emitido (aparece el QR)
  const origGen = $("btn-generar").onclick;
  $("btn-generar").onclick = async ev => {
    if (document.querySelector("#vista-nuevo .dud") && $("dd-res").innerHTML) { $("estado").className = "estado-aviso estado-error"; $("estado").innerHTML = "⚠️ Revisa lo marcado en rojo antes de emitir."; return; }
    const u0 = (typeof ultimo !== "undefined") ? ultimo : null;
    const r = origGen ? await origGen(ev) : null;
    if ((typeof ultimo !== "undefined") && ultimo && ultimo !== u0) { $("dd-texto").value = ""; $("dd-res").innerHTML = ""; ddConf = { cliente:($("c-nombre").value||"").trim(), origen:"", destino:"", mercancia:"", cantidad:"", peso:"", vol:"", fecha:"" }; ddDudas = {}; document.querySelectorAll("#vista-nuevo .dud").forEach(e => e.classList.remove("dud")); }
    return r;
  };
})();
