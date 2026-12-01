// Nodo "Armar la maqueta" del flujo de n8n "VEZZA Shop · Maquetas web".
// Arma la maqueta (una página de inicio de ejemplo, en un solo HTML) con el pedido ya validado, los textos que redactó Gemini y la marca de la tienda:
// sus colores, su logo, sus fotos, sus categorías y algunos de sus productos. Los textos los escribe la IA; el diseño es una plantilla propia, así
// la maqueta siempre se ve bien y nada de lo que diga la IA puede meter código. Si Gemini no contestó, o contestó cualquier cosa, usa textos de
// ejemplo: la maqueta sale igual.
// Devuelve lo que se le entrega a VEZZA Shop: { respuesta, token, estado: 'lista', html, resumen, textos? } o, si algo falla, { respuesta, token, estado: 'error', error }.
// `textos` (los que escribió la IA, para que el cliente pueda llevarlos a su tienda) va solo cuando de verdad los redactó la IA: los de ejemplo no se mandan.
const pedido = $('Validar y armar el pedido').first().json.pedido;
const salidaIA = (($input.all()[0] || {}).json) || {};

// ---------- Utilidades ----------

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const linea = (v, max) => String(v ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim().slice(0, max);
// Recorta en una palabra entera y con puntos suspensivos.
const recorte = (v, max) => {
  const t = linea(v, 5000);
  return t.length > max ? `${t.slice(0, max - 1).replace(/\s+\S*$/, '').trimEnd()}…` : t;
};

// ---------- Colores ----------

const aRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const aHex = (rgb) => `#${rgb.map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('')}`;
// De `a` (t = 0) a `b` (t = 1).
const mezclar = (a, b, t) => {
  const [x, y] = [aRgb(a), aRgb(b)];
  return aHex(x.map((v, i) => v + (y[i] - v) * t));
};
const luz = (h) => {
  const [r, g, b] = aRgb(h).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contraste = (a, b) => {
  const [claro, oscuro] = [luz(a), luz(b)].sort((x, y) => y - x);
  return (claro + 0.05) / (oscuro + 0.05);
};
// El casi negro o el blanco, el que mejor se lee sobre `h` (siempre 4,5 a 1 o más).
const textoSobre = (h) => {
  const oscuro = contraste(h, '#111111');
  const claro = contraste(h, '#ffffff');
  if (oscuro >= 4.5 && oscuro >= claro) return '#111111';
  return claro >= 4.5 ? '#ffffff' : '#000000';
};
// El color, oscurecido lo necesario para que se lea sobre blanco (textos y bordes de la marca).
const sobreBlanco = (h) => {
  let c = h;
  for (let i = 0; i < 10 && contraste(c, '#ffffff') < 4.5; i++) c = mezclar(c, '#000000', 0.15);
  return c;
};

// ---------- Estilos ----------

const ESTILOS = {
  moderno: { nombre: 'Moderno', titulos: 'Poppins', texto: 'Inter', familias: 'family=Poppins:wght@600;700&family=Inter:wght@400;500;600', radio: 12, peso: 700, mayus: false, espaciado: '-.01em', curva: 'cubic-bezier(.22,1,.36,1)' },
  elegante: { nombre: 'Elegante', titulos: 'Playfair Display', texto: 'Lato', familias: 'family=Playfair+Display:wght@500;700&family=Lato:wght@400;700', radio: 2, peso: 600, mayus: false, espaciado: '0', curva: 'cubic-bezier(.45,0,.15,1)' },
  calido: { nombre: 'Cálido', titulos: 'Nunito', texto: 'Nunito', familias: 'family=Nunito:wght@400;600;800', radio: 20, peso: 800, mayus: false, espaciado: '0', curva: 'cubic-bezier(.34,1.56,.64,1)' },
  audaz: { nombre: 'Audaz', titulos: 'Montserrat', texto: 'Inter', familias: 'family=Montserrat:wght@800;900&family=Inter:wght@400;600', radio: 6, peso: 800, mayus: true, espaciado: '-.02em', curva: 'cubic-bezier(.7,0,.2,1)' },
};
// Si el cliente no eligió un estilo, se deduce del rubro.
const inferirEstilo = (rubro) => {
  const r = String(rubro).toLowerCase();
  if (/joy|perfum|vino|bodega|deco|arte|libr|galer|antigu|cuero/.test(r)) return 'elegante';
  if (/ni[ñn]o|beb[eé]|mascota|jugue|pan\b|dulce|torta|artesan|vela|jab[oó]n|natural|planta|c[aá]lid/.test(r)) return 'calido';
  if (/deport|gym|moto|bici|gamer|tecno|skate|surf|urban|calzado|zapatill/.test(r)) return 'audaz';
  return 'moderno';
};

// ---------- Textos ----------

const textosDeEjemplo = (p) => ({
  anuncio: 'Tu anuncio de bienvenida va acá',
  eslogan: p.tienda.nombre,
  bajada: p.descripcion ? recorte(p.descripcion, 140) : p.rubro ? `${p.rubro}, con atención cercana.` : 'Todo lo que buscás, en un solo lugar.',
  boton: 'Ver productos',
  sobreTitulo: `Sobre ${p.tienda.nombre}`,
  sobreTexto: p.descripcion ? recorte(p.descripcion, 260) : 'Acá cuenta tu historia: quién sos, qué te mueve y por qué tus clientes te eligen.',
  valores: [
    { titulo: 'Hecho con cariño', texto: 'Cuidamos cada detalle de lo que ofrecemos.' },
    { titulo: 'Atención cercana', texto: 'Te acompañamos antes y después de tu compra.' },
    { titulo: 'Compra simple', texto: 'Elegís, pagás y lo recibís sin vueltas.' },
  ],
  cierre: 'Gracias por visitarnos.',
});

// Gemini puede devolver el JSON de varias formas (ya interpretado, como texto, con o sin bloque de código, adentro de otros campos): se lo busca.
function textoComoJson(texto) {
  const t = String(texto).trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  const desde = t.indexOf('{');
  const hasta = t.lastIndexOf('}');
  if (desde === -1 || hasta <= desde) return null;
  try {
    return JSON.parse(t.slice(desde, hasta + 1));
  } catch {
    return null;
  }
}
function buscarTextosDeLaIA(entrada) {
  const esLoBuscado = (o) => o && typeof o === 'object' && !Array.isArray(o) && ('eslogan' in o || 'bajada' in o);
  const pendientes = [entrada];
  for (let vistos = 0; pendientes.length && vistos < 200; vistos++) {
    const actual = pendientes.shift();
    if (typeof actual === 'string') {
      const interpretado = textoComoJson(actual);
      if (esLoBuscado(interpretado)) return interpretado;
    } else if (esLoBuscado(actual)) {
      return actual;
    } else if (actual && typeof actual === 'object') {
      pendientes.push(...Object.values(actual));
    }
  }
  return null;
}
// Mezcla lo que escribió la IA con los textos de ejemplo: cada campo vale si es un texto no vacío, y se recorta a su largo.
function textosFinales(ia, ejemplo) {
  if (!ia) return { textos: ejemplo, conIA: false };
  // Solo valen los textos: un número, una lista o un objeto en su lugar se ignoran.
  const texto = (v, max) => (typeof v === 'string' ? linea(v, max) : '');
  const campo = (clave, max) => texto(ia[clave], max) || ejemplo[clave];
  const valores = (Array.isArray(ia.valores) ? ia.valores : []).slice(0, 3).map((v, i) => ({
    titulo: texto(v && v.titulo, 28) || ejemplo.valores[i].titulo,
    texto: texto(v && v.texto, 90) || ejemplo.valores[i].texto,
  }));
  while (valores.length < 3) valores.push(ejemplo.valores[valores.length]);
  return {
    conIA: true,
    textos: {
      anuncio: campo('anuncio', 70),
      eslogan: campo('eslogan', 60),
      bajada: campo('bajada', 140),
      boton: campo('boton', 24),
      sobreTitulo: campo('sobreTitulo', 50),
      sobreTexto: campo('sobreTexto', 260),
      valores,
      cierre: campo('cierre', 70),
    },
  };
}

// ---------- La página ----------

const ICONOS = {
  buscar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
  bolsa: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 7h12l-1 13H7L6 7Z"/><path d="M9 7a3 3 0 0 1 6 0"/></svg>',
  corazon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 14c1.5-1.5 3-3.2 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.8 0-3 .5-4.5 2-1.5-1.5-2.7-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4 3 5.5l7 7Z"/></svg>',
  escudo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6l-8-3Z"/><path d="m9 12 2 2 4-4"/></svg>',
  estrella: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m12 3 2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.8 6.2 20.9l1.1-6.5L2.6 9.8l6.5-.9L12 3Z"/></svg>',
};

function armarPagina(p, textos, estilo, clave) {
  const nombre = esc(p.tienda.nombre);
  const P = p.colores.principal;
  const PT = textoSobre(P);
  const PC = sobreBlanco(P);
  const S = p.colores.secundario || mezclar(P, '#ffffff', 0.9);
  const ST = textoSobre(S);
  const A = p.colores.acento || P;
  const AT = textoSobre(A);
  // El botón de la portada va sobre el color principal: usa el de acento si se distingue de él y, si no, los colores invertidos.
  const botonPortada = p.colores.acento && contraste(A, P) >= 3 ? { fondo: A, texto: AT } : { fondo: PT, texto: P };
  const PIE = mezclar(P, '#000000', 0.78);
  // Los fondos en movimiento de la portada se corren siempre hacia el lado que más contrasta con su texto: así el texto se lee en cualquier cuadro de la animación.
  const lejos = luz(PT) > 0.5 ? '#000000' : '#ffffff';
  const P2 = mezclar(P, lejos, 0.22);
  const P3 = mezclar(P, lejos, 0.42);
  // La franja que corre: el acento si la marca tiene uno (si no, se confundiría con la portada) o el color del pie.
  const FRANJA = p.colores.acento ? A : PIE;
  const FRANJA_TEXTO = textoSobre(FRANJA);
  const [br, bg, bb] = aRgb(botonPortada.fondo);

  const css = `
*{box-sizing:border-box;margin:0}
:root{--p:${P};--pt:${PT};--pc:${PC};--s:${S};--st:${ST};--a:${A};--at:${AT};--p2:${P2};--p3:${P3};--fr:${FRANJA};--frt:${FRANJA_TEXTO};--bl:${br},${bg},${bb};--r:${estilo.radio}px;--ft:'${estilo.titulos}',system-ui,sans-serif;--fx:'${estilo.texto}',system-ui,sans-serif;--e:${estilo.curva};--sh:0 18px 38px -16px rgba(0,0,0,.4)}
body{font-family:var(--fx);color:#18181b;background:#fff;line-height:1.55;overflow-x:hidden}
img{display:block;max-width:100%}
h1,h2,h3{font-family:var(--ft);font-weight:${estilo.peso};line-height:1.15;letter-spacing:${estilo.espaciado}${estilo.mayus ? ';text-transform:uppercase' : ''}}
a{color:inherit}
.prog{position:fixed;top:0;left:0;right:0;height:3px;background:var(--a);transform:scaleX(0);transform-origin:0 50%;z-index:60}
.cinta{background:#18181b;color:#fff;font-size:12px;text-align:center;padding:6px 12px}
.anuncio{position:relative;overflow:hidden;background:var(--a);color:var(--at);font-size:13px;font-weight:600;text-align:center;padding:9px 16px}
.anuncio::after,.btn::before,.foto::after{content:"";position:absolute;top:0;bottom:0;left:0;width:100%;pointer-events:none;background:linear-gradient(105deg,transparent 35%,rgba(255,255,255,.4) 50%,transparent 65%);transform:translateX(-120%)}
.anuncio::after{animation:brillo 6s ease-in-out 1.5s infinite}
.cab{position:sticky;top:0;z-index:50;display:flex;align-items:center;gap:24px;padding:14px clamp(16px,5vw,56px);background:rgba(255,255,255,.86);backdrop-filter:saturate(1.4) blur(12px);border-bottom:1px solid #e4e4e7;animation:baja .8s var(--e) backwards}
.marca{display:flex;align-items:center;font-family:var(--ft);font-weight:${estilo.peso};font-size:22px;color:var(--pc);text-decoration:none;transition:transform .4s var(--e)}
.marca:hover{transform:scale(1.05)}
.marca img{max-height:40px;width:auto}
.cab nav{display:flex;gap:22px;margin-left:auto;font-size:14px;font-weight:500}
.cab nav a{position:relative;padding:4px 0;text-decoration:none}
.cab nav a::after{content:"";position:absolute;left:0;right:0;bottom:0;height:2px;background:var(--pc);transform:scaleX(0);transform-origin:right;transition:transform .4s var(--e)}
.cab nav a:hover::after{transform:scaleX(1);transform-origin:left}
.ico{display:flex;gap:14px}
.ico svg{width:22px;height:22px;transition:transform .4s var(--e)}
.ico svg:hover{transform:scale(1.2) rotate(-8deg)}
.hero{position:relative;display:grid;grid-template-columns:1.05fr 1fr;min-height:520px;overflow:hidden;color:var(--pt);background:linear-gradient(125deg,var(--p),var(--p2),var(--p3),var(--p));background-size:320% 320%;animation:fluye 18s ease-in-out infinite}
.hero::before,.hero::after{content:"";position:absolute;border-radius:50%;filter:blur(46px);opacity:.55;pointer-events:none}
.hero::before{width:380px;height:380px;left:-110px;top:-120px;background:var(--p3);animation:flota 11s ease-in-out infinite}
.hero::after{width:300px;height:300px;left:30%;bottom:-150px;background:var(--p2);animation:flota 14s ease-in-out -5s infinite reverse}
.hero-txt{position:relative;z-index:2;display:flex;flex-direction:column;justify-content:center;align-items:flex-start;gap:18px;padding:clamp(28px,6vw,72px)}
.hero h1{font-size:clamp(32px,5vw,58px);animation:sube 1s var(--e) .15s backwards}
.hero p{font-size:clamp(16px,1.6vw,19px);max-width:46ch;opacity:.92;animation:sube 1s var(--e) .35s backwards}
.btn{position:relative;overflow:hidden;display:inline-block;padding:14px 26px;border-radius:var(--r);font-weight:700;font-size:15px;text-decoration:none;transition:transform .4s var(--e);animation:sube 1s var(--e) .55s backwards,latido 2.8s ease-out 1.8s infinite;background:${botonPortada.fondo};color:${botonPortada.texto}}
.btn::before{animation:brillo 4.5s ease-in-out 2s infinite}
.btn::after{content:"→";display:inline-block;margin-left:10px;transition:transform .4s var(--e)}
.btn:hover{transform:translateY(-3px)}
.btn:hover::after{transform:translateX(7px)}
.hero-img{position:relative;z-index:1;min-height:300px;background:var(--s);overflow:hidden;animation:abre 1.3s var(--e) .1s backwards}
.hero-img img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;animation:zoom 20s ease-in-out infinite alternate}
.deco{position:absolute;inset:0;overflow:hidden;background:var(--s)}
.deco::before,.deco::after{content:"";position:absolute;aspect-ratio:1;border-radius:46% 54% 58% 42%/48% 42% 58% 52%}
.deco::before{width:64%;left:6%;top:10%;background:var(--a);animation:morph 12s ease-in-out infinite,flota 9s ease-in-out infinite}
.deco::after{width:52%;right:-6%;bottom:-8%;background:var(--p);animation:morph 15s ease-in-out -6s infinite reverse,flota 12s ease-in-out -3s infinite}
.anillo{position:absolute;z-index:2;top:7%;right:6%;width:clamp(70px,11vw,130px);aspect-ratio:1;border-radius:50%;border:3px dashed var(--a);opacity:.9;animation:gira 22s linear infinite}
.insignia{position:absolute;z-index:3;left:18px;bottom:18px;display:flex;align-items:center;gap:10px;max-width:calc(100% - 36px);padding:9px 18px 9px 9px;border-radius:999px;background:rgba(255,255,255,.93);color:#18181b;font-size:14px;font-weight:700;line-height:1.2;box-shadow:var(--sh);animation:flota 6s ease-in-out infinite,sube 1s var(--e) .9s backwards}
.insignia i{display:grid;place-items:center;flex:none;width:34px;height:34px;border-radius:50%;background:var(--a);color:var(--at)}
.insignia svg{width:18px;height:18px}
.ola{display:none;position:absolute;z-index:3;left:0;right:0;bottom:-1px;height:22px;background:radial-gradient(circle at 20px 0,transparent 19px,var(--fr) 20px) 0 0/40px 22px repeat-x}
.marq{overflow:hidden;background:var(--fr);color:var(--frt);padding:13px 0;font-family:var(--ft);font-weight:${estilo.peso};font-size:15px;white-space:nowrap}
.pista{display:flex;width:max-content;animation:corre 46s linear infinite}
.marq:hover .pista{animation-play-state:paused}
.grp{display:flex;flex:none}
.grp span{display:flex;align-items:center;gap:40px;padding-right:40px}
.grp span::after{content:"✦";opacity:.75}
.sec{padding:clamp(28px,5vw,56px) clamp(16px,5vw,56px)}
.sec h2{font-size:clamp(24px,3vw,34px);margin-bottom:22px}
.sec h2::after{content:"";display:block;width:56px;height:4px;margin-top:10px;border-radius:4px;background:var(--a);transform-origin:left}
.cats{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:14px}
.cat{position:relative;z-index:0;overflow:hidden;display:flex;align-items:center;justify-content:space-between;gap:8px;padding:22px 18px;border-radius:var(--r);background:var(--s);color:var(--st);font-family:var(--ft);font-weight:${estilo.peso};text-decoration:none;transition:color .4s var(--e),transform .5s var(--e),box-shadow .5s var(--e)}
.cat::before{content:"";position:absolute;inset:0;z-index:-1;background:var(--p);transform:translateY(101%);transition:transform .5s var(--e)}
.cat span:last-child{transition:transform .4s var(--e)}
.cat:hover{color:var(--pt);transform:translateY(-4px);box-shadow:var(--sh)}
.cat:hover::before{transform:none}
.cat:hover span:last-child{transform:translateX(7px)}
.grilla{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:22px}
.prod{display:flex;flex-direction:column;gap:6px;transition:transform .5s var(--e)}
.prod:hover{transform:translateY(-8px)}
.foto{position:relative;aspect-ratio:4/5;border-radius:var(--r);overflow:hidden;background:var(--s);color:var(--st);display:grid;place-items:center;transition:box-shadow .5s var(--e)}
.prod:hover .foto{box-shadow:var(--sh)}
.foto img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;transition:transform .9s var(--e)}
.prod:hover .foto img{transform:scale(1.09)}
.foto::after{z-index:1;transition:transform 1s var(--e)}
.prod:hover .foto::after{transform:translateX(120%)}
.foto .ini{font-family:var(--ft);font-size:44px;font-weight:${estilo.peso};opacity:.45;transition:transform .6s var(--e)}
.prod:hover .foto .ini{transform:scale(1.2) rotate(-6deg)}
.foto .fav{position:absolute;z-index:2;top:10px;right:10px;display:grid;place-items:center;width:34px;height:34px;border-radius:50%;background:#fff;color:var(--pc);font-size:0;opacity:0;transform:scale(.5) rotate(-30deg);transition:opacity .4s,transform .5s var(--e)}
.foto .fav svg{width:18px;height:18px}
.prod:hover .fav{opacity:1;transform:none}
.prod h3{font-family:var(--fx);font-size:15px;font-weight:600;letter-spacing:0;text-transform:none}
.precio{margin-bottom:6px;font-weight:800;color:var(--pc)}
.agregar{position:relative;z-index:0;overflow:hidden;margin-top:auto;padding:9px 12px;border:2px solid var(--pc);border-radius:var(--r);background:transparent;color:var(--pc);font:inherit;font-size:13px;font-weight:700;cursor:pointer;transition:color .35s}
.agregar::before{content:"";position:absolute;inset:0;z-index:-1;background:var(--pc);transform:scaleX(0);transform-origin:left;transition:transform .45s var(--e)}
.agregar:hover{color:#fff}
.agregar:hover::before{transform:none}
.valores{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:26px;border-top:1px solid #e4e4e7}
.valor{padding:22px;border-radius:var(--r);transition:transform .5s var(--e),box-shadow .5s var(--e),background .5s}
.valor:hover{transform:translateY(-6px);box-shadow:var(--sh);background:#fff}
.circ{position:relative;display:grid;place-items:center;width:52px;height:52px;margin-bottom:14px;border-radius:50%;background:var(--s);color:var(--st);transition:transform .6s var(--e)}
.circ::after{content:"";position:absolute;inset:-6px;border-radius:50%;border:2px dashed var(--a);animation:gira 16s linear infinite}
.valor:hover .circ{transform:scale(1.12) rotate(-10deg)}
.circ svg{width:26px;height:26px}
.valor h3{font-size:18px;margin-bottom:4px}
.valor p{color:#52525b;font-size:15px}
.sobre{display:grid;grid-template-columns:1fr 1fr;gap:clamp(20px,4vw,56px);align-items:center;background:var(--s);color:var(--st)}
.sobre.solo{grid-template-columns:1fr}
.sobre p{font-size:17px;max-width:56ch}
.marco{position:relative}
.marco::before{content:"";position:absolute;inset:14px -14px -14px 14px;border:3px solid var(--a);border-radius:var(--r);transition:transform .6s var(--e)}
.marco:hover::before{transform:translate(-10px,-10px)}
.sobre img{position:relative;width:100%;aspect-ratio:4/3;object-fit:cover;border-radius:var(--r)}
.galeria{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}
.gr{position:relative;overflow:hidden;aspect-ratio:4/3;border-radius:var(--r)}
.gr img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;transition:transform .9s var(--e),opacity .5s,filter .5s}
.gr:hover img{transform:scale(1.1)}
.galeria:hover .gr:not(:hover) img{opacity:.55;filter:saturate(.5)}
.galeria.bento .gr:first-child{grid-column:span 2;grid-row:span 2;aspect-ratio:auto}
.pie{position:relative;overflow:hidden;display:grid;gap:8px;padding:44px clamp(16px,5vw,56px);background:${PIE};color:#fff}
.pie::before{content:"";position:absolute;top:0;left:0;right:0;height:3px;background:linear-gradient(90deg,var(--a),var(--s),var(--a));background-size:200% 100%;animation:corre2 7s linear infinite}
.pie strong{font-family:var(--ft);font-size:clamp(24px,4vw,44px)}
.pie small{opacity:.7}
.e-elegante .hero h1{animation-name:tit}
.e-elegante .hero-img::before{content:"";position:absolute;inset:16px;z-index:2;border:1px solid rgba(255,255,255,.75);pointer-events:none}
.e-elegante .sec h2{text-align:center}
.e-elegante .sec h2::after{width:80px;height:1px;margin-inline:auto;transform-origin:center}
.e-elegante .cat::before{transform:translateX(-101%)}
.e-calido .ola{display:block}
.e-calido .prod:hover{transform:translateY(-8px) rotate(-1.2deg)}
.e-calido .insignia{animation-duration:4s,1s}
.e-audaz .hero h1{font-size:clamp(36px,6.6vw,84px);line-height:1.02}
.e-audaz .hero-img{clip-path:polygon(12% 0,100% 0,100% 100%,0 100%);animation-name:abrediag}
.e-audaz .pista{animation-duration:22s}
.e-audaz .marq{font-size:18px;text-transform:uppercase}
.e-audaz .prod:hover .foto,.e-audaz .cat:hover{box-shadow:7px 7px 0 var(--a)}
.e-audaz .valor:hover{box-shadow:7px 7px 0 var(--a)}
@keyframes sube{from{opacity:0;transform:translateY(34px);filter:blur(6px)}}
@keyframes tit{from{opacity:0;letter-spacing:.14em;filter:blur(6px)}}
@keyframes baja{from{opacity:0;transform:translateY(-100%)}}
@keyframes abre{from{clip-path:inset(0 0 0 100%)}to{clip-path:inset(0)}}
@keyframes abrediag{from{clip-path:polygon(100% 0,100% 0,100% 100%,100% 100%)}to{clip-path:polygon(12% 0,100% 0,100% 100%,0 100%)}}
@keyframes zoom{from{transform:scale(1)}to{transform:scale(1.12) translate(-1.5%,-1%)}}
@keyframes flota{0%,100%{transform:translateY(0)}50%{transform:translateY(-16px)}}
@keyframes morph{0%,100%{border-radius:46% 54% 58% 42%/48% 42% 58% 52%}50%{border-radius:58% 42% 40% 60%/40% 58% 42% 60%}}
@keyframes fluye{0%,100%{background-position:0 50%}50%{background-position:100% 50%}}
@keyframes corre{to{transform:translateX(-50%)}}
@keyframes corre2{to{background-position:-200% 0}}
@keyframes gira{to{transform:rotate(360deg)}}
@keyframes brillo{0%{transform:translateX(-120%)}35%,100%{transform:translateX(120%)}}
@keyframes latido{0%{box-shadow:0 0 0 0 rgba(var(--bl),.55)}70%,100%{box-shadow:0 0 0 18px rgba(var(--bl),0)}}
@keyframes rv{from{opacity:0;transform:translateY(48px) scale(.96)}}
@keyframes linea{from{transform:scaleX(0)}}
@keyframes prog{to{transform:scaleX(1)}}
@supports (animation-timeline:view()){
.sec h2,.cat,.prod,.valor,.gr,.sobre p,.marco,.pie>*{animation:rv linear backwards;animation-timeline:view();animation-range:entry calc(var(--i,0)*7%) entry calc(38% + var(--i,0)*7%)}
.sec h2::after{animation:linea linear backwards;animation-timeline:view();animation-range:entry 25% entry 90%}
.prog{animation:prog linear;animation-timeline:scroll(root)}
:is(.cat,.prod,.valor,.gr):nth-child(4n+2){--i:1}
:is(.cat,.prod,.valor,.gr):nth-child(4n+3){--i:2}
:is(.cat,.prod,.valor,.gr):nth-child(4n+4){--i:3}
}
@media (max-width:1000px){.grilla{grid-template-columns:repeat(3,minmax(0,1fr))}}
@media (max-width:760px){.hero{grid-template-columns:1fr}.hero-img{order:-1;min-height:240px}.cab nav{display:none}.ico{margin-left:auto}.sobre{grid-template-columns:1fr}.marco::before{inset:10px -8px -10px 8px}.e-audaz .hero-img{clip-path:none;animation-name:abre}}
@media (max-width:600px){.grilla{grid-template-columns:repeat(2,minmax(0,1fr));gap:14px}.galeria{grid-template-columns:repeat(2,minmax(0,1fr))}.galeria.bento .gr:first-child{grid-column:auto;grid-row:auto;aspect-ratio:4/3}}
@media (prefers-reduced-motion:reduce){*,*::before,*::after{animation:none!important;transition:none!important}}
`;

  const logo = p.logo ? `<img src="${esc(p.logo)}" alt="Logo de ${nombre}">` : nombre;
  const navegacion = (p.categorias.length ? p.categorias : ['Productos', 'Novedades', 'Nosotros', 'Contacto']).slice(0, 4);
  const productos = p.productos.length ? p.productos : [1, 2, 3, 4].map(() => ({ nombre: 'Producto de ejemplo', precio: '$ 0.000', foto: '' }));
  const fotos = p.fotos;
  const imagenPortada = fotos[0] ? `<img src="${esc(fotos[0].url)}" alt="">` : '<div class="deco" aria-hidden="true"></div>';
  const imagenSobre = fotos[1] || null;
  const galeria = fotos.slice(2, 8);
  const [v1, v2, v3] = textos.valores;
  const tarjeta = (pr) => {
    const imagen = pr.foto ? `<img src="${esc(pr.foto)}" alt="" loading="lazy">` : `<span class="ini">${esc(Array.from(pr.nombre)[0] || '·')}</span>`;
    return `<article class="prod"><div class="foto">${imagen}<span class="fav" aria-hidden="true">${ICONOS.corazon}</span></div><h3>${esc(pr.nombre)}</h3><div class="precio">${esc(pr.precio)}</div><button class="agregar">Agregar</button></article>`;
  };
  // La franja que corre: el anuncio, las categorías, los valores y el nombre. Va dos veces (y cada grupo repetido) para que el recorrido no tenga saltos.
  const palabras = [textos.anuncio, ...p.categorias.slice(0, 4), v1.titulo, v2.titulo, v3.titulo, p.tienda.nombre];
  const grupo = `<div class="grp">${[...palabras, ...palabras].map((t) => `<span>${esc(t)}</span>`).join('')}</div>`;

  return `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(`Maqueta · ${p.tienda.nombre}`)}</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="${esc(`https://fonts.googleapis.com/css2?${estilo.familias}&display=swap`)}">
<style>${css}</style></head><body class="e-${clave}">
<div class="prog" aria-hidden="true"></div>
<div class="cinta">MAQUETA · Así podría verse tu tienda. Los textos y los precios son de ejemplo.</div>
<div class="anuncio">${esc(textos.anuncio)}</div>
<header class="cab"><a class="marca" href="#">${logo}</a><nav aria-label="Principal">${navegacion.map((c) => `<a href="#productos">${esc(c)}</a>`).join('')}</nav><div class="ico">${ICONOS.buscar}${ICONOS.bolsa}</div></header>
<main>
<section class="hero"><div class="hero-txt"><h1>${esc(textos.eslogan)}</h1><p>${esc(textos.bajada)}</p><a class="btn" href="#productos">${esc(textos.boton)}</a></div><div class="hero-img">${imagenPortada}<span class="anillo" aria-hidden="true"></span><div class="insignia"><i aria-hidden="true">${ICONOS.estrella}</i><span>${esc(v1.titulo)}</span></div></div><div class="ola" aria-hidden="true"></div></section>
<div class="marq" aria-hidden="true"><div class="pista">${grupo}${grupo}</div></div>
${p.categorias.length ? `<section class="sec"><h2>Categorías</h2><div class="cats">${p.categorias.map((c) => `<a class="cat" href="#productos"><span>${esc(c)}</span><span aria-hidden="true">→</span></a>`).join('')}</div></section>` : ''}
<section class="sec" id="productos"><h2>${p.productos.length ? 'Productos destacados' : 'Tus productos van acá'}</h2><div class="grilla">${productos.map(tarjeta).join('')}</div></section>
<section class="sec valores"><div class="valor"><div class="circ">${ICONOS.corazon}</div><h3>${esc(v1.titulo)}</h3><p>${esc(v1.texto)}</p></div><div class="valor"><div class="circ">${ICONOS.escudo}</div><h3>${esc(v2.titulo)}</h3><p>${esc(v2.texto)}</p></div><div class="valor"><div class="circ">${ICONOS.estrella}</div><h3>${esc(v3.titulo)}</h3><p>${esc(v3.texto)}</p></div></section>
<section class="sec sobre${imagenSobre ? '' : ' solo'}"><div><h2>${esc(textos.sobreTitulo)}</h2><p>${esc(textos.sobreTexto)}</p></div>${imagenSobre ? `<div class="marco"><img src="${esc(imagenSobre.miniatura || imagenSobre.url)}" alt="" loading="lazy"></div>` : ''}</section>
${galeria.length ? `<section class="sec"><h2>En imágenes</h2><div class="galeria${galeria.length === 3 || galeria.length === 6 ? ' bento' : ''}">${galeria.map((f) => `<figure class="gr"><img src="${esc(f.miniatura || f.url)}" alt="" loading="lazy"></figure>`).join('')}</div></section>` : ''}
</main>
<footer class="pie"><strong>${nombre}</strong><span>${esc(textos.cierre)}</span><small>Maqueta de ejemplo hecha con VEZZA Shop. No es tu tienda real.</small></footer>
</body></html>`;
}

try {
  const estilo = ESTILOS[pedido.estilo] ? pedido.estilo : inferirEstilo(pedido.rubro);
  const { textos, conIA } = textosFinales(buscarTextosDeLaIA(salidaIA), textosDeEjemplo(pedido));
  const html = armarPagina(pedido, textos, ESTILOS[estilo], estilo);
  if (html.length > 250000) throw new Error('La maqueta quedó demasiado grande');
  const colores = [pedido.colores.principal, pedido.colores.secundario, pedido.colores.acento].filter(Boolean).join(' · ');
  const { titulos, texto } = ESTILOS[estilo];
  const resumen = `Colores ${colores}. Estilo ${ESTILOS[estilo].nombre.toLowerCase()} (${titulos === texto ? titulos : `${titulos} y ${texto}`}). ${conIA ? 'Textos redactados con IA' : 'Textos de ejemplo'}.`;
  return [{ json: { respuesta: pedido.respuesta, token: pedido.token, estado: 'lista', html, resumen, ...(conIA ? { textos } : {}) } }];
} catch (error) {
  return [{ json: { respuesta: pedido.respuesta, token: pedido.token, estado: 'error', error: 'No pudimos armar la maqueta. Probá de nuevo.' } }];
}
