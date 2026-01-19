let cnv;

// Alias obligatorio (tú lo llamas así siempre)
const jetlabfont = "jetlab-variable";

// Estado
const S = {
  mode: "animation",
  theme: "night",           // night | day
  orientation: "horizontal",
  rows: 14,
  cols: 22,
  rowOffset: 18,
  ease: 0.72,

  // Velocidad target (slider) y velocidad actual suavizada
  speed: 0.70,              // 0..2 aprox (target)
  speedNow: 0.70,           // suavizada

  invertBg: false,
  bw: false,
  colors: ["#d86db8","#62c3d5","#ff6b6b","#2f7a64"],

  glyph: "S",
  typeScale: 1.0,           // tamaño tipografía (0.5..2.5)

  deform: 0.45,

  playing: true,
  frameNow: 0.0,            // ✅ float
  frameMax: 800,

  fontChoice: "system",     // system | custom
  loopOn: false,

  // NUEVO: modo slots
  useSlots: false,
  slots: ["S","I","G","N","E","1","3"]
};

/* ---------------- VIEW (pan + zoom real) ---------------- */

const V = {
  x: 0,
  y: 0,
  z: 1,
  minZ: 0.25,
  maxZ: 6.0
};

let isPanning = false;
let panStart = { mx: 0, my: 0, vx: 0, vy: 0 };

function setup(){
  cnv = createCanvas(1080,1080);
  cnv.parent("stage");
  pixelDensity(2);
  textAlign(CENTER,CENTER);

  // Evita “flash” de system font (Adobe Fonts tarda a veces 0.2s)
  noLoop();
  setTimeout(() => loop(), 220);

  // Asegura que el wheel no scrollee la página cuando estás en el canvas
  attachStageWheelBlock();

  applyThemeToDOM();
  bindUI();

  // Estado inicial: usa el slider zoom como zoom real
  const zoomEl = document.getElementById("zoom");
  if (zoomEl){
    V.z = constrain(Number(zoomEl.value)/100, V.minZ, V.maxZ);
  }
}

function draw(){
  // ✅ animación fluida basada en tiempo real
  if (S.playing && S.mode === "animation"){
    // suavizado de velocidad (evita tirones al mover el slider)
    S.speedNow = lerp(S.speedNow, S.speed, 0.08);

    // deltaTime viene en ms. Convertimos a segundos.
    const dt = Math.min(0.05, deltaTime / 1000); // cap 50ms para evitar saltos grandes

    // Avance continuo: "frames por segundo" internos.
    const fpsInternal = 120;
    const step = S.speedNow * fpsInternal * dt;

    S.frameNow += step;

    if (S.loopOn){
      // loop: envuelve
      S.frameNow = S.frameNow % (S.frameMax + 1);
    } else {
      // no loop: se queda al final
      if (S.frameNow > S.frameMax) S.frameNow = S.frameMax;
    }

    const scrub = document.getElementById("scrub");
    if (scrub) scrub.value = String(Math.floor(S.frameNow));
  }

  // Tema canvas
  const isDay = S.theme === "day";
  const baseBg = isDay ? 245 : 10;
  const bg = S.invertBg ? (255 - baseBg) : baseBg;
  background(bg);

  // Tipografía
  if (S.fontChoice === "custom"){
    textFont(jetlabfont);
  } else {
    textFont("system-ui");
  }

  const pad = 40;
  const W = width - pad*2;
  const H = height - pad*2;
  const cw = W / S.cols;
  const ch = H / S.rows;

  // ✅ t continuo (usa frameNow float)
  const t = (S.frameNow / Math.max(1, S.frameMax)) * 2.0;

  push();
  translate(pad,pad);

  // Cámara: pan + zoom (sin sliders de desplazamiento)
  applyViewTransform();

  for (let r=0;r<S.rows;r++){
    for (let c=0;c<S.cols;c++){
      const u = S.cols<=1?0:c/(S.cols-1);
      const v = S.rows<=1?0:r/(S.rows-1);

      const ro = S.rowOffset/100;

      let phase = (S.orientation==="horizontal")
        ? (u + v*ro)
        : (v + u*ro);

      phase += t;

      const p = fract(phase);
      const e = easePow(p, lerp(1.0,7.0, constrain(S.ease,0,1)));

      const mainScale = lerp(0.18, 1.60, e);
      const secScale  = lerp(0.85, 1.10, easePow(fract(phase+0.22), 2.2));

      const w0 = cw * (S.orientation==="horizontal" ? mainScale : secScale);
      const h0 = ch * (S.orientation==="horizontal" ? secScale : mainScale);

      const x = c*cw + cw*0.5;
      const y = r*ch + ch*0.5;

      const col = pickColor(u,v,p,bg);

      drawGlyphTypo(x,y,w0,h0,col,p,u,v,r,c);
    }
  }

  pop();

  // UI readouts
  const frameNowEl = document.getElementById("frameNow");
  if (frameNowEl) frameNowEl.textContent = `${Math.floor(S.frameNow)}f`;
  const frameMaxEl = document.getElementById("frameMax");
  if (frameMaxEl) frameMaxEl.textContent = `${S.frameMax}f`;
}

function drawGlyphTypo(x,y,w,h,col,p,u,v,r,c){
  push();
  translate(x,y);

  const d = constrain(S.deform,0,1);
  const osc = Math.sin((p*TWO_PI) + u*1.7 - v*1.3);

  // deformaciones
  const waveX = 1 + osc * d * 0.75;
  const waveY = 1 - osc * d * 0.45;
  scale(waveX, waveY);

  const twist = (u-0.5) * d * 1.0 + (v-0.5) * d * 0.7;
  rotate(twist);

  const shear = (osc) * d * 0.65;
  applyMatrix(1, 0, shear, 1, 0, 0);

  // glifo (texto normal o slots)
  const g = getGlyphForCell(r,c);

  // Tamaño tipográfico
  const base = min(w,h) * 1.35;
  const multi = (g.length > 1) ? 0.90 : 1.00;
  const size = base * multi * S.typeScale;
  textSize(size);

  noStroke();
  fill(col);

  // “peso” gráfico
  const passes = Math.round(lerp(1, 5, d));
  for (let k=0;k<passes;k++){
    const ox = (noise(u*3.1+k*0.2, v*3.2, p*2.0) - 0.5) * (d*2.0);
    const oy = (noise(u*3.2, v*3.1+k*0.2, p*2.0) - 0.5) * (d*2.0);
    const ink = lerpColor(color(col), color(255), 0.08*(k/max(1,passes-1)));
    fill(ink);
    text(g, ox, oy+2);
  }

  pop();
}

function getGlyphForCell(r,c){
  if (!S.useSlots){
    return sanitizeGlyph(S.glyph);
  }
  // asignación por columna (se repite en ciclo de 7)
  const idx = (c % S.slots.length);
  const ch = (S.slots[idx] ?? "S").toString();
  return sanitizeGlyph(ch);
}

function pickColor(u,v,p,bg){
  if (S.bw){
    const a = (bg>128)?10:245;
    const b = (bg>128)?245:10;
    return color(lerp(a,b, easePow(p,2.2)));
  }
  const c1 = color(S.colors[0]);
  const c2 = color(S.colors[1]);
  const c3 = color(S.colors[2]);
  const c4 = color(S.colors[3]);

  const top = lerpColor(c1,c2,u);
  const bot = lerpColor(c3,c4,u);
  const base = lerpColor(top,bot,v);
  const alt = lerpColor(c2,c3,u);
  return lerpColor(base, alt, 0.35*easePow(p,2.0));
}

function sanitizeGlyph(input){
  let t = (input ?? "").toString().replace(/\s+/g," ").trim();
  if (!t) t = "S";
  t = t.slice(0, 10);
  return t.toUpperCase();
}

function fract(x){ return x - Math.floor(x); }
function easePow(x,p){ x=constrain(x,0,1); return Math.pow(x,p); }

function clampInt(v,a,b){
  v = Math.round(v);
  return Math.max(a, Math.min(b, v));
}

/* ---------------- VIEW helpers ---------------- */

function applyViewTransform(){
  translate(V.x, V.y);
  scale(V.z);
}

function mousePressed(){
  if (!isMouseInCanvas() || isOverUI()) return;

  isPanning = true;
  panStart.mx = mouseX;
  panStart.my = mouseY;
  panStart.vx = V.x;
  panStart.vy = V.y;
}

function mouseDragged(){
  if (!isPanning) return;
  V.x = panStart.vx + (mouseX - panStart.mx);
  V.y = panStart.vy + (mouseY - panStart.my);
}

function mouseReleased(){
  isPanning = false;
}

function mouseWheel(e){
  // wheel de p5: lo dejamos, pero bloqueamos scroll si está sobre canvas
  if (!isMouseInCanvas() || isOverUI()) return;

  const zoomFactor = Math.exp(-e.delta * 0.0012);
  const newZ = constrain(V.z * zoomFactor, V.minZ, V.maxZ);

  // zoom centrado en cursor: mantener el "mundo" bajo el ratón
  const wxBefore = (mouseX - V.x) / V.z;
  const wyBefore = (mouseY - V.y) / V.z;

  V.z = newZ;

  const wxAfter = (mouseX - V.x) / V.z;
  const wyAfter = (mouseY - V.y) / V.z;

  V.x += (wxAfter - wxBefore) * V.z;
  V.y += (wyAfter - wyBefore) * V.z;

  // sincroniza el slider de zoom con el valor real
  syncZoomSliderFromView();

  return false;
}

function syncZoomSliderFromView(){
  const zoomEl = document.getElementById("zoom");
  if (!zoomEl) return;
  const v = Math.round(constrain(V.z, 0.5, 2.5) * 100);
  zoomEl.value = String(v);
}

function isMouseInCanvas(){
  return mouseX >= 0 && mouseX <= width && mouseY >= 0 && mouseY <= height;
}

// Si el ratón está sobre inputs/botones del panel, no hagas pan/zoom.
function isOverUI(){
  const left = document.getElementById("left");
  if (!left) return false;
  const r = left.getBoundingClientRect();
  const mx = window.event?.clientX ?? 999999;
  const my = window.event?.clientY ?? 999999;
  return (mx >= r.left && mx <= r.right && my >= r.top && my <= r.bottom);
}

function attachStageWheelBlock(){
  const stage = document.getElementById("stage");
  if (!stage) return;

  // Bloquea scroll del navegador y deja que p5 use el wheel
  stage.addEventListener("wheel", (e)=>{
    e.preventDefault();
  }, { passive: false });
}

/* ---------------- THEME DOM ---------------- */

function applyThemeToDOM(){
  document.documentElement.dataset.theme = (S.theme === "day") ? "day" : "night";
}

/* ---------------- UI binding ---------------- */

function bindUI(){
  const $ = (id)=>document.getElementById(id);

  // modo
  $("modeSelect").addEventListener("change", e => {
    S.mode = (e.target.value === "animation") ? "animation" : "static";
  });

  // orientación
  const setOri = (v)=>{
    S.orientation = v;
    $("btnHorizontal").classList.toggle("active", v==="horizontal");
    $("btnVertical").classList.toggle("active", v==="vertical");
  };
  $("btnHorizontal").addEventListener("click", ()=>setOri("horizontal"));
  $("btnVertical").addEventListener("click", ()=>setOri("vertical"));
  setOri("horizontal");

  // sliders
  $("rows").addEventListener("input", e => S.rows = Number(e.target.value));
  $("cols").addEventListener("input", e => S.cols = Number(e.target.value));
  $("rowOffset").addEventListener("input", e => S.rowOffset = Number(e.target.value));
  $("ease").addEventListener("input", e => S.ease = Number(e.target.value)/100);
  $("deform").addEventListener("input", e => S.deform = Number(e.target.value)/100);

  // tamaño tipografía
  $("typeScale").addEventListener("input", e => {
    S.typeScale = Number(e.target.value) / 100;
  });

  // zoom (vista) -> ahora controla V.z (zoom real)
  $("zoom").addEventListener("input", e => {
    V.z = constrain(Number(e.target.value) / 100, V.minZ, V.maxZ);
  });

  // texto
  $("glyphInput").addEventListener("input", e => S.glyph = e.target.value);

  // slots
  const useSlotsEl = $("useSlots");
  const applySlotsUI = ()=>{
    S.useSlots = !!useSlotsEl.checked;
    document.body.classList.toggle("hasSlots", S.useSlots);
  };
  useSlotsEl.addEventListener("change", applySlotsUI);
  applySlotsUI();

  const slotIds = ["slot0","slot1","slot2","slot3","slot4","slot5","slot6"];
  slotIds.forEach((id, i)=>{
    const el = $(id);
    if (!el) return;
    el.addEventListener("change", (e)=>{
      S.slots[i] = e.target.value;
    });
  });

  // fuente
  $("fontSelect").addEventListener("change", e => {
    S.fontChoice = e.target.value;
    redraw();
  });

  // color
  $("invertBg").addEventListener("change", e => S.invertBg = e.target.checked);
  $("bw").addEventListener("change", e => S.bw = e.target.checked);

  ["c1","c2","c3","c4"].forEach((id,i)=>{
    $(id).addEventListener("input", e => S.colors[i] = e.target.value);
  });

  $("btnColorReset").addEventListener("click", ()=>{
    S.colors = ["#d86db8","#62c3d5","#ff6b6b","#2f7a64"];
    $("c1").value=S.colors[0]; $("c2").value=S.colors[1];
    $("c3").value=S.colors[2]; $("c4").value=S.colors[3];
    S.bw=false; $("bw").checked=false;
    S.invertBg=false; $("invertBg").checked=false;
  });

  // play
  $("btnPlay").addEventListener("click", ()=> S.playing = !S.playing);

  // scrub
  $("scrub").max = String(S.frameMax);
  $("scrub").addEventListener("input", e=>{
    S.frameNow = Number(e.target.value);
    S.playing = false;
  });

  // bucle
  $("btnLoop").addEventListener("click", ()=>{
    S.loopOn = !S.loopOn;
    $("btnLoop").textContent = `Bucle: ${S.loopOn ? "SÍ" : "NO"}`;
  });

  // velocidad
  $("speed").addEventListener("input", e=>{
    const v = Number(e.target.value);
    S.speed = (v/100); // 0..2
  });

  // tema día/noche
  const themeBtn = $("btnTheme");
  const syncTheme = () => themeBtn.textContent = (S.theme==="night") ? "NOCHE" : "DÍA";
  themeBtn.addEventListener("click", ()=>{
    S.theme = (S.theme==="night") ? "day" : "night";
    syncTheme();
    applyThemeToDOM();
  });
  syncTheme();
  applyThemeToDOM();

  // resize canvas
  const applyResize = ()=>{
    const w = clampInt(Number($("exportW").value), 300, 8000);
    const h = clampInt(Number($("exportH").value), 300, 8000);
    $("exportW").value = String(w);
    $("exportH").value = String(h);
    resizeCanvas(w,h);

    // Mantén el zoom coherente tras resize
    syncZoomSliderFromView();
  };
  $("exportW").addEventListener("change", applyResize);
  $("exportH").addEventListener("change", applyResize);

  // EXPORT VIDEO (WEBM) 1 BUCLE
  $("btnExport").addEventListener("click", async ()=>{
    const ts = new Date().toISOString().replaceAll(":","-").slice(0,19);
    await exportLoopVideo({
      filename: `laboratorio_tipografico_${ts}.webm`,
      fps: 30
    });
  });
}

/* ---------------- EXPORT VIDEO (WEBM) ---------------- */

async function exportLoopVideo({ filename="loop.webm", fps=30 } = {}){
  const canvas = cnv.elt;

  // guardar estado
  const prevPlaying = S.playing;
  const prevFrame = S.frameNow;
  const prevLoopState = isLooping();

  // congelar animación normal y export determinista
  S.playing = false;
  noLoop();

  // inicio del bucle
  S.frameNow = 0;

  // stream del canvas
  const stream = canvas.captureStream(fps);
  const mime = pickBestMimeType();
  const recorder = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);

  const chunks = [];
  recorder.ondataavailable = (e)=>{ if (e.data && e.data.size) chunks.push(e.data); };

  recorder.start();

  // render exacto de 0..frameMax (duración = (frameMax+1)/fps)
  for (let f = 0; f <= S.frameMax; f++){
    S.frameNow = f;
    redraw();
    await nextAnimationFrame();
  }

  await stopRecorder(recorder);

  const blob = new Blob(chunks, { type: recorder.mimeType || "video/webm" });
  downloadBlob(blob, filename);

  // restaurar estado
  S.frameNow = prevFrame;
  S.playing = prevPlaying;

  // volver al estado de loop original
  if (prevLoopState) loop();
}

function nextAnimationFrame(){
  return new Promise((resolve)=>requestAnimationFrame(()=>resolve()));
}

function stopRecorder(recorder){
  return new Promise((resolve)=>{
    recorder.onstop = ()=>resolve();
    recorder.stop();
  });
}

function downloadBlob(blob, filename){
  const a = document.createElement("a");
  const url = URL.createObjectURL(blob);
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(()=>URL.revokeObjectURL(url), 2000);
}

function pickBestMimeType(){
  const candidates = [
    "video/webm;codecs=vp9",
    "video/webm;codecs=vp8",
    "video/webm"
  ];
  for (const m of candidates){
    if (window.MediaRecorder && MediaRecorder.isTypeSupported(m)) return m;
  }
  return "";
}
