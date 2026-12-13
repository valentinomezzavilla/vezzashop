// Diseñar como editor de toda la página (src/diseno-editor.js, portada-editor.js y rutas/admin-disenar.js): los colores, la letra, la franja, la cabecera, el pie, el catálogo y las
// tarjetas se cambian desde la misma pantalla que los bloques, con las mismas reglas que Diseño y cada uno según la función de su plan. Se guardan junto con los bloques y se
// deshacen junto con ellos. Los bloques solos están en disenar.test.js; qué es cada bloque, en portada.test.js.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { abrirBase } from '../src/db.js';
import { crearApp } from '../src/app.js';
import { crearTienda } from '../src/tiendas.js';
import { crearPlan } from '../src/plataforma.js';
import { AJUSTES_POR_DEFECTO, actualizarAjustes, leerAjustes } from '../src/diseno.js';
import { funcionesDePreset } from '../src/diseno-por-plan.js';
import { CLAVES_DEL_ESTILO, ELEMENTOS, ELEMENTO_DE_CAMPO, estiloParaElEditor, limpiarEstiloEnviado, validarEstilo } from '../src/diseno-editor.js';
import { PORTADA_POR_DEFECTO } from '../src/portada.js';
import { deshacerPortada, guardarDiseno, leerPortada, limpiarImagenes } from '../src/portada-editor.js';
import { crearNavegador, otraFoto, pedirConHost } from './ayudantes.js';

let db;
let servidor;
let puerto;
let dirSubidas;
let contador = 0;

before(async () => {
  dirSubidas = mkdtempSync(path.join(tmpdir(), 'disenar-estilo-'));
  db = await abrirBase(':memory:');
  const config = { produccion: false, secretoSesion: 'secreto-de-prueba-de-al-menos-32-caracteres', dominio: 'localhost', dirImportaciones: '.', dirSubidas };
  servidor = crearApp({ db, config }).listen(0);
  await once(servidor, 'listening');
  puerto = servidor.address().port;
});

after(() => {
  servidor?.closeAllConnections();
  servidor?.close();
  rmSync(dirSubidas, { recursive: true, force: true });
});

// ---------- Ayudas ----------

// Una tienda con la sesión iniciada, en un plan con esas funciones (por defecto, las de Acompañado: colores, logo y cabecera, portada, tarjetas, pie y kit de marca).
async function tienda(funciones = funcionesDePreset('acompanado')) {
  contador++;
  const slug = `estilo-${contador}`;
  const { tienda: creada, clave } = await crearTienda(db, { nombre: `Casa ${contador}`, email: `${slug}@ejemplo.com`, slug });
  const planId = await crearPlan(db, { nombre: `Plan ${contador}`, precioCentavos: 1000, maxProductos: null, maxFotos: null, maxBanners: null, activo: true, funciones });
  await db.prepare('UPDATE tiendas SET plan_id = ? WHERE id = ?').run(planId, creada.id);
  // Diseñar solo edita con el diseño dinámico en uso (ver diseno-activo.js).
  await actualizarAjustes(db, creada.id, { disenoActivo: 'dinamico' });
  const nav = crearNavegador(`http://127.0.0.1:${puerto}`);
  assert.equal((await nav.enviar('/admin/ingresar', { email: `${slug}@ejemplo.com`, clave })).status, 302);
  return { nav, tiendaId: creada.id, slug };
}

const pagina = async (t, ruta = '/admin/disenar') => (await t.nav.pedir(ruta)).text();
const datosDe = (html) => JSON.parse(html.match(/<script type="application\/json" id="datos-disenar">([\s\S]*?)<\/script>/)[1]);
const ajustes = (t) => leerAjustes(db, t.tiendaId);
const vidriera = async (t, ruta = '/') => (await pedirConHost(puerto, `${t.slug}.localhost`, ruta)).cuerpo;
const BLOQUES_DE_SIEMPRE = PORTADA_POR_DEFECTO;
// Guarda desde la pantalla, como lo hace el editor: los bloques y el estilo (solo lo que se quiere cambiar) en dos campos JSON.
const guardar = (t, estilo = {}, bloques = BLOQUES_DE_SIEMPRE) => t.nav.enviar('/admin/disenar', { bloques: JSON.stringify(bloques), estilo: JSON.stringify(estilo) }, { desde: '/admin/disenar' });
const subirImagen = (t, n, uso = 'logo') => t.nav.enviarArchivos('/admin/disenar/imagen', { uso, imagen: { contenido: otraFoto(n), nombre: 'logo.png' } }, { desde: '/admin/disenar' });
const logoSubido = async (t, n) => {
  const respuesta = await subirImagen(t, n);
  assert.equal(respuesta.status, 200);
  return (await respuesta.json()).archivo;
};
const hayArchivo = (t, archivo) => existsSync(path.join(dirSubidas, String(t.tiendaId), archivo));
const envejecerImagenes = (t) => db.prepare("UPDATE portada_imagenes SET creada_en = '2000-01-01 00:00:00' WHERE tienda_id = ?").run(t.tiendaId);

// ---------- El esquema ----------

test('esquema: cada campo dice a qué parte de la página pertenece, y su función del plan coincide con la de diseno-por-plan.js', () => {
  assert.equal(new Set(CLAVES_DEL_ESTILO).size, CLAVES_DEL_ESTILO.length, 'ningún campo repetido');
  for (const [elemento, { titulo, grupos }] of Object.entries(ELEMENTOS)) {
    assert.ok(titulo && grupos.length > 0, elemento);
    for (const { campos } of grupos) {
      for (const campo of campos) {
        assert.ok(campo.etiqueta && ['color', 'texto', 'parrafo', 'enlace', 'opciones', 'rango', 'interruptor', 'codigo', 'logo'].includes(campo.tipo), campo.clave);
        assert.equal(ELEMENTO_DE_CAMPO[campo.clave], elemento);
        if (campo.tipo === 'opciones') assert.ok(Object.keys(campo.opciones).length >= 2 && Object.values(campo.opciones).every((o) => o.titulo), campo.clave);
        if (campo.tipo === 'rango') {
          assert.ok(Number.isInteger(campo.min) && Number.isInteger(campo.max) && campo.min < campo.max && campo.paso > 0 && campo.extremos?.length === 2 && typeof campo.etiqueta === 'string', campo.clave);
          assert.ok(!('unidad' in campo), 'cómo se lee lo elegido sale de lectura() en rangos.js');
          assert.ok(campo.defecto >= campo.min && campo.defecto <= campo.max && (campo.defecto - campo.min) % campo.paso === 0, `${campo.clave}: lo de siempre cae en un paso de la barra`);
          assert.equal(campo.defecto, AJUSTES_POR_DEFECTO[campo.clave], campo.clave);
          assert.ok(Number.isInteger(AJUSTES_POR_DEFECTO[campo.clave]), `${campo.clave}: el valor por defecto es un número`);
        }
        if (['texto', 'parrafo', 'enlace', 'codigo'].includes(campo.tipo)) assert.ok(campo.max > 0, campo.clave);
      }
    }
  }
  // Todas las funciones de diseño que tocan ajustes se pueden cambiar desde acá: no queda ninguna fuera.
  const conFuncion = Object.values(ELEMENTOS).flatMap((e) => e.grupos.flatMap((g) => g.campos)).filter((c) => c.funcion).map((c) => c.funcion);
  assert.deepEqual([...new Set(conFuncion)].sort(), ['ancho', 'colores', 'css', 'fuentes', 'logo_cabecera', 'pie', 'portada', 'tarjetas']);
});

test('estiloParaElEditor y limpiarEstiloEnviado: cada campo con el tipo que le toca, y lo que llega con otro tipo se descarta', () => {
  const guardado = estiloParaElEditor({ colorPrincipal: '#aa3300', cabeceraFija: false, logo: null, franjaTexto: 'Hola', fuente: undefined, logoTamano: 72 });
  assert.equal(guardado.cabeceraFija, false);
  assert.equal(guardado.logoTamano, 72, 'las barras son números');
  assert.equal(estiloParaElEditor({}).logoTamano, 40, 'sin valor, el de siempre');
  assert.equal(estiloParaElEditor({ logoTamano: 'grande' }).logoTamano, 40, 'y un nombre de los de antes tampoco vale');
  assert.equal(guardado.logo, null);
  assert.equal(guardado.franjaTexto, 'Hola');
  assert.equal(guardado.fuente, '', 'lo que no hay es un texto vacío');
  assert.deepEqual(Object.keys(guardado), CLAVES_DEL_ESTILO);
  const limpio = limpiarEstiloEnviado({ colorFondo: '#ffffff', cabeceraFija: 'si', logo: 7, franjaTexto: 3, intruso: 'x', cssPropio: 'a{}', logoTamano: ['grande'] });
  assert.deepEqual(limpio, { colorFondo: '#ffffff', cssPropio: 'a{}' });
  assert.deepEqual(limpiarEstiloEnviado({ logo: '', cabeceraFija: false }), { logo: null, cabeceraFija: false });
  assert.deepEqual(limpiarEstiloEnviado({ logoTamano: 80 }), { logoTamano: 80 }, 'un número entero pasa');
  for (const raro of ['80', 80.5, NaN, null, true, 'grande']) assert.deepEqual(limpiarEstiloEnviado({ logoTamano: raro }), {}, String(raro));
  for (const raro of [null, undefined, 'texto', 5, [1, 2]]) assert.deepEqual(limpiarEstiloEnviado(raro), {}, String(raro));
});

test('validarEstilo: usa las reglas de Diseño; lo que el plan no incluye se ignora y lo que no viene queda como estaba', async () => {
  const t = await tienda();
  const actuales = { ...(await ajustes(t)), colorPrincipal: '#111111', franjaTexto: 'Antes', whatsapp: '5493511234567', colorFondo: '', colorTexto: '' };
  const todo = funcionesDePreset('a_medida');
  const sin = funcionesDePreset('esencial');
  const ok = validarEstilo({ colorFondo: '#111111', colorTexto: '#ffffff', franjaTexto: 'Nuevo' }, actuales, todo);
  assert.deepEqual(ok.errores, {});
  assert.equal(ok.ajustes.colorFondo, '#111111');
  assert.equal(ok.ajustes.franjaTexto, 'Nuevo');
  assert.equal(ok.ajustes.whatsapp, '5493511234567', 'lo que no vino queda como estaba');
  assert.equal(ok.efectivos.colorFondo, '#111111');
  // Sin la función "colores", el color de fondo no cuenta (ni para el plan: efectivos vuelve al de siempre).
  const ignorado = validarEstilo({ colorFondo: '#111111', franjaTexto: 'Nuevo' }, actuales, sin);
  assert.equal(ignorado.ajustes.colorFondo, undefined);
  assert.equal(ignorado.efectivos.colorFondo, '');
  assert.equal(ignorado.ajustes.franjaTexto, 'Nuevo', 'lo básico lo tienen todos los planes');
  // Errores por campo, con los mensajes de siempre.
  const malos = validarEstilo({ colorPrincipal: 'rojo', colorFondo: '#ffffff', colorTexto: '#eeeeee', whatsapp: 'abc', franjaEnlace: 'javascript:alert(1)', emailContacto: 'x', instagram: '@mi tienda' }, actuales, todo);
  assert.deepEqual(Object.keys(malos.errores).sort(), ['colorPrincipal', 'colorTexto', 'emailContacto', 'franjaEnlace', 'instagram', 'whatsapp']);
  assert.match(malos.errores.colorTexto, /no se lee bien/);
});

// ---------- La pantalla ----------

test('la pantalla trae el estilo guardado de la tienda y qué parte de la página incluye cada plan', async () => {
  const t = await tienda(['portada', 'pie']);
  await actualizarAjustes(db, t.tiendaId, { colorPrincipal: '#aa3300', franjaTexto: 'Envíos a todo el país', pieEstilo: 'oscuro', instagram: 'https://www.instagram.com/mitienda' });
  const datos = datosDe(await pagina(t));
  assert.equal(datos.estilo.colorPrincipal, '#aa3300');
  assert.equal(datos.estilo.franjaTexto, 'Envíos a todo el país');
  assert.equal(datos.estilo.pieEstilo, 'oscuro');
  assert.equal(datos.estilo.instagram, 'https://www.instagram.com/mitienda');
  assert.equal(datos.estilo.logo, null);
  assert.deepEqual(datos.plan.puede, { colores: false, logo_cabecera: false, portada: true, tarjetas: false, pie: true, fuentes: false, ancho: false, css: false, dominio: false, codigos: false, kit_de_marca: false, casilla: false });
  assert.ok(Array.isArray(datos.plan.incluyen.colores));
});

// ---------- Guardar el estilo ----------

test('guardar: los colores, la letra, la franja, la cabecera y el pie quedan guardados y la tienda los muestra', async () => {
  const t = await tienda(funcionesDePreset('a_medida'));
  const respuesta = await guardar(t, {
    colorPrincipal: '#aa3300', colorFondo: '#111111', colorTexto: '#ffffff', colorTarjetas: '#1f1f1f', colorCabecera: '#222222',
    fuente: 'moderna', fuenteTitulos: 'Lora', esquinas: 0, anchoPagina: 960, tarjetas: 3, tarjetaEstilo: 'borde', tarjetaFoto: 75,
    franjaTexto: 'Envíos gratis desde $50.000', franjaEnlace: '/categoria/ofertas', colorFranja: '#ffd166',
    logoPosicion: 'centro', cabeceraFija: false, logoTamano: 100, menuEstilo: 'desplegable',
    pieEstilo: 'propio', colorPie: '#0a2540', descripcion: 'Velas de soja hechas a mano.', notaPie: 'Cambios hasta 30 días.',
    whatsapp: '5493511234567', emailContacto: 'hola@mitienda.com', instagram: '@mitienda', horarios: 'Lun a Vie 9 a 18',
    tituloCatalogo: 'Nuestras velas', ordenCatalogo: 'precio-menor', sinStock: 'ocultar', categoriasPortada: 'todas',
  });
  assert.equal(respuesta.status, 302);
  assert.ok((await pagina(t)).includes('guardamos tu diseño'));
  const guardado = await ajustes(t);
  assert.equal(guardado.colorPrincipal, '#aa3300');
  assert.equal(guardado.colorFondo, '#111111');
  assert.equal(guardado.cabeceraFija, false);
  assert.equal(guardado.logoTamano, 100);
  assert.equal(guardado.instagram, 'https://www.instagram.com/mitienda', '@usuario se guarda como link, como en Diseño');
  assert.equal(guardado.pieEstilo, 'propio');
  assert.equal(guardado.sinStock, 'ocultar');

  const html = await vidriera(t);
  assert.ok(html.includes('--acento: #aa3300') && html.includes('--fondo: #111111') && html.includes('--texto: #ffffff'), 'colores de la página');
  assert.ok(html.includes('--tarjeta: #1f1f1f') && html.includes('#222222'), 'tarjetas y cabecera');
  assert.ok(html.includes('Envíos gratis desde $50.000') && html.includes('--franja: #ffd166'), 'la franja y su color');
  assert.ok(html.includes('data-logo="centro"') && html.includes('data-cabecera="estatica"') && html.includes('data-menu="desplegable"') && html.includes('--logo-alto: 100px'), 'la cabecera');
  assert.ok(html.includes('data-tarjeta="borde"') && html.includes('--foto-alto: 75') && html.includes('--ancho: 960px') && html.includes('--radio: 0px') && html.includes('--columnas-media: 2; --columnas: 3'), 'tarjetas, foto, ancho, esquinas y productos por fila');
  assert.deepEqual([guardado.esquinas, guardado.tarjetas, guardado.tarjetaFoto, guardado.anchoPagina], [0, 3, 75, 960], 'las barras se guardan como números');
  assert.ok(html.includes('#0a2540') && html.includes('Velas de soja hechas a mano.') && html.includes('Cambios hasta 30 días.') && html.includes('hola@mitienda.com'), 'el pie');
  assert.ok(html.includes('"Lora"') && html.includes('family=Lora'), 'la tipografía a elección');
  assert.ok(html.includes('Nuestras velas'), 'el título del catálogo');
});

test('guardar: cada ajuste sigue la función de su plan; lo que el plan no incluye no se guarda aunque se arme el pedido a mano', async () => {
  const t = await tienda(funcionesDePreset('acompanado')); // sin tipografías a elección, ancho ni CSS propio
  const respuesta = await guardar(t, { fuenteTitulos: 'Lora', anchoPagina: 960, cssPropio: 'body { background: red }', colorFondo: '#fef3c7', franjaTexto: 'Esto sí' });
  assert.equal(respuesta.status, 302);
  const guardado = await ajustes(t);
  assert.equal(guardado.fuenteTitulos, '');
  assert.equal(guardado.anchoPagina, 1240);
  assert.equal(guardado.cssPropio, '');
  assert.equal(guardado.colorFondo, '#fef3c7', 'los colores sí los incluye');
  assert.equal(guardado.franjaTexto, 'Esto sí', 'y lo básico, todos los planes');

  const solo = await tienda(['portada']); // sin colores, logo y cabecera, tarjetas ni pie
  assert.equal((await guardar(solo, { colorFondo: '#111111', colorCabecera: '#222222', logoPosicion: 'centro', cabeceraFija: false, tarjetaEstilo: 'sombra', pieEstilo: 'oscuro', colorPrincipal: '#336699' })).status, 302);
  const g = await ajustes(solo);
  assert.deepEqual([g.colorFondo, g.colorCabecera, g.logoPosicion, g.cabeceraFija, g.tarjetaEstilo, g.pieEstilo], ['', '', 'izquierda', true, 'plana', 'claro']);
  assert.equal(g.colorPrincipal, '#336699', 'el color principal es de lo básico');
  const html = await vidriera(solo);
  assert.ok(!html.includes('--fondo: #111111') && !html.includes('data-logo=') && !html.includes('data-tarjeta='));
});

test('guardar: un valor que no sirve vuelve marcado en su campo, junto con los errores de los bloques, y no se guarda nada', async () => {
  const t = await tienda(funcionesDePreset('a_medida'));
  const bloques = [{ id: 'texto-1', tipo: 'texto', props: { titulo: 'Con link malo', botonTexto: 'Ir', botonEnlace: 'javascript:alert(1)' } }, { id: 'catalogo', tipo: 'catalogo', props: {} }];
  const respuesta = await guardar(t, { colorFondo: 'rojo', colorTexto: '#ffffff', franjaTexto: 'No debería guardarse', whatsapp: 'abc', cssPropio: '</style><script>x</script>' }, bloques);
  assert.equal(respuesta.status, 400);
  const datos = datosDe(await respuesta.text());
  assert.deepEqual(Object.keys(datos.erroresEstilo).sort(), ['colorFondo', 'cssPropio', 'whatsapp']);
  assert.deepEqual(datos.errores.map((e) => e.campo), ['botonEnlace'], 'los errores de los bloques vienen juntos con los del estilo');
  assert.equal(datos.estilo.franjaTexto, 'No debería guardarse', 'lo que se estaba armando vuelve a la pantalla');
  assert.equal(datos.estilo.colorFondo, 'rojo');
  assert.equal(datos.guardadoEstilo.franjaTexto, '', 'y lo guardado sigue siendo lo de antes');
  const g = await ajustes(t);
  assert.equal(g.franjaTexto, '');
  assert.equal(g.portadaBloques, '');
});

test('guardar: el texto tiene que leerse sobre el fondo (el mismo control que en Diseño)', async () => {
  const t = await tienda();
  const respuesta = await guardar(t, { colorFondo: '#ffffff', colorTexto: '#eeeeee' });
  assert.equal(respuesta.status, 400);
  const datos = datosDe(await respuesta.text());
  assert.match(datos.erroresEstilo.colorTexto, /no se lee bien/);
  assert.equal((await ajustes(t)).colorTexto, '');
  assert.equal((await guardar(t, { colorFondo: '#111111', colorTexto: '#eeeeee' })).status, 302);
});

test('guardar: los colores de un bloque se revisan contra el fondo de la página tal como va a quedar', async () => {
  const t = await tienda();
  const claro = [{ id: 'a', tipo: 'texto', props: { titulo: 'Texto claro', colorTexto: '#eeeeee' } }, { id: 'catalogo', tipo: 'catalogo', props: {} }];
  // Sobre la página blanca de siempre no se lee...
  const mal = await guardar(t, {}, claro);
  assert.equal(mal.status, 400);
  assert.deepEqual(datosDe(await mal.text()).errores.map((e) => [e.id, e.campo]), [['a', 'colorTexto']]);
  // ...pero si en el mismo guardado la página pasa a ser oscura, sí.
  assert.equal((await guardar(t, { colorFondo: '#111111' }, claro)).status, 302);
  // Y un bloque "del color de la marca" sigue al color principal que se va a guardar.
  const marca = [{ id: 'b', tipo: 'texto', props: { titulo: 'Con marca', colorFondo: 'marca', colorTexto: '#222222' } }, { id: 'catalogo', tipo: 'catalogo', props: {} }];
  assert.equal((await guardar(t, { colorPrincipal: '#1a1a1a', colorFondo: '' }, marca)).status, 400, 'texto oscuro sobre marca oscura');
  assert.equal((await guardar(t, { colorPrincipal: '#fde68a', colorFondo: '' }, marca)).status, 302, 'texto oscuro sobre marca clara');
});

test('guardar: sin el campo del estilo (un pedido de antes) solo se guardan los bloques; con uno roto, no se guarda nada', async () => {
  const t = await tienda();
  await actualizarAjustes(db, t.tiendaId, { franjaTexto: 'Se queda' });
  const sinEstilo = await t.nav.enviar('/admin/disenar', { bloques: JSON.stringify([{ id: 'x', tipo: 'texto', props: { titulo: 'Solo bloques' } }, { id: 'catalogo', tipo: 'catalogo', props: {} }]) }, { desde: '/admin/disenar' });
  assert.equal(sinEstilo.status, 302);
  assert.equal((await ajustes(t)).franjaTexto, 'Se queda');
  assert.ok((await ajustes(t)).portadaBloques.includes('Solo bloques'));
  for (const roto of ['{no es json', 'null', '"texto"', '[1,2]', '7']) {
    const respuesta = await t.nav.enviar('/admin/disenar', { bloques: JSON.stringify(BLOQUES_DE_SIEMPRE), estilo: roto }, { desde: '/admin/disenar' });
    assert.equal(respuesta.status, 302, roto);
    assert.equal((await ajustes(t)).franjaTexto, 'Se queda', roto);
  }
  assert.ok((await pagina(t)).includes('No pudimos leer tu diseño'));
});

test('guardar: los tipos raros se descartan sin romper nada, y guardar lo mismo no cambia nada', async () => {
  const t = await tienda();
  assert.equal((await guardar(t, { colorFondo: 123, cabeceraFija: 'si', logo: 5, franjaTexto: ['x'], intruso: 'x', tarjetaEstilo: { a: 1 } })).status, 302);
  assert.ok((await pagina(t)).includes('No había cambios'), 'todo eso se ignoró');
  assert.equal((await ajustes(t)).franjaTexto, '');
  // Con un cambio de verdad, y de nuevo lo mismo.
  assert.equal((await guardar(t, { franjaTexto: 'Hola' })).status, 302);
  assert.ok((await pagina(t)).includes('guardamos tu diseño'));
  assert.equal((await guardar(t, { franjaTexto: 'Hola' })).status, 302);
  assert.ok((await pagina(t)).includes('No había cambios'));
});

test('guardar: con Diseñar en uso, Diseño muestra su diseño desactivado y no lo pisa; lo que es de la tienda (el contacto) sí se guarda', async () => {
  const t = await tienda();
  assert.equal((await guardar(t, { colorPrincipal: '#aa3300', franjaTexto: 'Desde Diseñar' })).status, 302);
  const diseno = await pagina(t, '/admin/diseno');
  assert.ok(diseno.includes('Utilizando diseño dinámico'));
  assert.ok(diseno.includes('<fieldset class="ajuste-diseno" disabled>'), 'el diseño manual está desactivado');
  // Un pedido armado a mano no cambia el diseño: solo lo de la tienda.
  assert.equal((await t.nav.enviar('/admin/diseno', { colorPrincipal: '#336699', franjaTexto: 'Desde Diseño', ordenCatalogo: 'nombre', whatsapp: '1155551234', emailContacto: '', direccion: '' }, { desde: '/admin/diseno' })).status, 302);
  const datos = datosDe(await pagina(t));
  assert.equal(datos.estilo.colorPrincipal, '#aa3300');
  assert.equal(datos.estilo.franjaTexto, 'Desde Diseñar');
  assert.equal((await ajustes(t)).whatsapp, '1155551234');
});

// ---------- Volver a la versión anterior ----------

test('versión anterior: vuelve también el estilo, junto con los bloques, y volver a tocarlo deshace el deshacer', async () => {
  const t = await tienda();
  const nuevos = [{ id: 'x', tipo: 'texto', props: { titulo: 'Nuevo bloque' } }, { id: 'catalogo', tipo: 'catalogo', props: {} }];
  await actualizarAjustes(db, t.tiendaId, { colorPrincipal: '#336699', franjaTexto: 'Antes', logoTamano: 72 });
  assert.equal((await guardar(t, { colorPrincipal: '#aa3300', colorFondo: '#fef3c7', franjaTexto: 'Después', pieEstilo: 'oscuro', logoTamano: 104 }, nuevos)).status, 302);
  assert.equal((await leerPortada(db, t.tiendaId)).anteriorEstilo.colorPrincipal, '#336699');
  assert.equal((await leerPortada(db, t.tiendaId)).anteriorEstilo.logoTamano, 72);

  const volver = () => t.nav.enviar('/admin/disenar/deshacer', {}, { desde: '/admin/disenar' });
  assert.equal((await volver()).status, 302);
  let g = await ajustes(t);
  assert.deepEqual([g.colorPrincipal, g.colorFondo, g.franjaTexto, g.pieEstilo, g.logoTamano], ['#336699', '', 'Antes', 'claro', 72]);
  assert.ok(!g.portadaBloques.includes('Nuevo bloque'));
  assert.ok(!(await vidriera(t)).includes('Nuevo bloque'));
  assert.ok((await pagina(t)).includes('Volvimos a la versión anterior'));

  assert.equal((await volver()).status, 302);
  g = await ajustes(t);
  assert.deepEqual([g.colorPrincipal, g.colorFondo, g.franjaTexto, g.pieEstilo, g.logoTamano], ['#aa3300', '#fef3c7', 'Después', 'oscuro', 104]);
  assert.ok(g.portadaBloques.includes('Nuevo bloque'));
});

test('versión anterior: una guardada cuando Diseñar solo manejaba bloques (sin estilo) vuelve solo a los bloques', async () => {
  const t = await tienda();
  assert.equal((await guardar(t, { colorPrincipal: '#aa3300' }, [{ id: 'x', tipo: 'texto', props: { titulo: 'Nuevo' } }, { id: 'catalogo', tipo: 'catalogo', props: {} }])).status, 302);
  await db.prepare("UPDATE portada_anterior SET ajustes = '' WHERE tienda_id = ?").run(t.tiendaId);
  assert.deepEqual(await deshacerPortada({ db, tiendaId: t.tiendaId, dirSubidas }), { ok: true });
  const g = await ajustes(t);
  assert.equal(g.colorPrincipal, '#aa3300', 'el estilo no se toca');
  assert.ok(!g.portadaBloques.includes('Nuevo'));
});

test('versión anterior: lo que ya no es válido en lo guardado no se vuelve a poner', async () => {
  const t = await tienda();
  assert.equal((await guardar(t, { franjaTexto: 'Nueva', colorPrincipal: '#aa3300' })).status, 302);
  await db.prepare("UPDATE portada_anterior SET ajustes = ? WHERE tienda_id = ?").run(JSON.stringify({ colorPrincipal: 'no-es-color', franjaTexto: 'Vieja', intruso: 'x', cabeceraFija: 'si' }), t.tiendaId);
  assert.deepEqual(await deshacerPortada({ db, tiendaId: t.tiendaId, dirSubidas }), { ok: true });
  const g = await ajustes(t);
  assert.equal(g.franjaTexto, 'Vieja');
  assert.equal(g.colorPrincipal, '#aa3300', 'el color roto no pisa al bueno');
});

// ---------- El logo ----------

test('logo: se sube desde la cabecera, se guarda con el estilo y la tienda lo muestra; se puede quitar y volver atrás', async () => {
  const t = await tienda();
  const respuesta = await subirImagen(t, 31);
  assert.equal(respuesta.status, 200);
  const subida = await respuesta.json();
  assert.match(subida.archivo, /^[\w-]+\.webp$/);
  assert.ok(subida.url.endsWith(subida.archivo), 'el logo no tiene miniaturas: se ve el archivo');
  assert.ok(hayArchivo(t, subida.archivo));

  assert.equal((await guardar(t, { logo: subida.archivo })).status, 302);
  assert.equal((await ajustes(t)).logo, subida.archivo);
  const datos = datosDe(await pagina(t));
  assert.equal(datos.estilo.logo, subida.archivo);
  assert.equal(datos.urlsImagenes[subida.archivo], subida.url);
  assert.ok((await vidriera(t)).includes(`class="logo" src="/subidas/${t.tiendaId}/${subida.archivo}"`));

  // Quitarlo: la tienda vuelve a mostrar su nombre, y el logo de antes queda para poder volver (todavía no se borra).
  assert.equal((await guardar(t, { logo: null })).status, 302);
  assert.equal((await ajustes(t)).logo, null);
  assert.ok(hayArchivo(t, subida.archivo));
  assert.equal((await t.nav.enviar('/admin/disenar/deshacer', {}, { desde: '/admin/disenar' })).status, 302);
  assert.equal((await ajustes(t)).logo, subida.archivo, 'volver atrás trae el logo');
});

test('logo: no se acepta uno que no se subió desde acá, ni de otra tienda; y un logo cambiado de Diseño sigue valiendo', async () => {
  const a = await tienda();
  const b = await tienda();
  const deA = await logoSubido(a, 32);
  for (const archivo of [deA, 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee.webp', '../../etc/passwd', 'x.php']) {
    const respuesta = await guardar(b, { logo: archivo });
    assert.equal(respuesta.status, 400, archivo);
    assert.match(datosDe(await respuesta.text()).erroresEstilo.logo, /ya no está/);
  }
  assert.equal((await ajustes(b)).logo, null);
  // El logo que ya tiene la tienda (por ejemplo, el que subió desde Diseño) se puede dejar tal cual.
  await actualizarAjustes(db, b.tiendaId, { logo: 'cccccccc-0000-4000-8000-000000000000.webp' });
  assert.equal((await guardar(b, { logo: 'cccccccc-0000-4000-8000-000000000000.webp', franjaTexto: 'Sigue' })).status, 302);
});

test('logo: el de antes se borra recién pasada la hora de gracia, y solo si no lo usa ni lo actual ni la versión anterior', async () => {
  const t = await tienda();
  const uno = await logoSubido(t, 41);
  const dos = await logoSubido(t, 42);
  const tres = await logoSubido(t, 43);
  assert.equal((await guardar(t, { logo: uno })).status, 302);
  assert.equal((await guardar(t, { logo: dos })).status, 302);
  await envejecerImagenes(t);
  assert.equal(await limpiarImagenes({ db, dirSubidas, tiendaId: t.tiendaId }), 1, 'solo el que nunca se usó');
  assert.ok(hayArchivo(t, uno) && hayArchivo(t, dos), 'el actual y el anterior se conservan');
  assert.ok(!hayArchivo(t, tres));
  // Un tercer logo hace que el primero deje de ser el anterior: ahora sí se puede borrar (y el propio guardado ya limpia lo que pasó la hora).
  assert.equal((await guardar(t, { logo: tres })).status, 400, 'ese se borró: ya no es de la tienda');
  const cuatro = await logoSubido(t, 44);
  assert.equal((await guardar(t, { logo: cuatro })).status, 302);
  assert.ok(!hayArchivo(t, uno), 'el primero ya no lo usa nadie');
  assert.ok(hayArchivo(t, dos) && hayArchivo(t, cuatro), 'el anterior y el actual se conservan');
});

test('logo: el que se subió desde Diseño (y no está anotado) se anota al cambiarlo, para poder borrarlo más tarde', async () => {
  const t = await tienda();
  const viejo = await logoSubido(t, 51); // se sube desde acá, pero lo ponemos a mano como si hubiera sido de Diseño
  await db.prepare('DELETE FROM portada_imagenes WHERE tienda_id = ?').run(t.tiendaId);
  await actualizarAjustes(db, t.tiendaId, { logo: viejo });
  const nuevo = await logoSubido(t, 52);
  assert.equal((await guardar(t, { logo: nuevo })).status, 302);
  const anotadas = (await db.prepare('SELECT archivo FROM portada_imagenes WHERE tienda_id = ?').all(t.tiendaId)).map((f) => f.archivo);
  assert.ok(anotadas.includes(viejo) && anotadas.includes(nuevo));
});

test('volver atrás no trae un logo que ya no existe (Diseño borra el logo que reemplaza)', async () => {
  const t = await tienda();
  const uno = await logoSubido(t, 61);
  assert.equal((await guardar(t, { logo: uno })).status, 302);
  assert.equal((await guardar(t, { franjaTexto: 'Cambio' })).status, 302);
  // el anterior tiene el logo; si el archivo desaparece, se vuelve a lo demás pero el logo de ahora queda
  await db.prepare('DELETE FROM portada_imagenes WHERE tienda_id = ?').run(t.tiendaId);
  rmSync(path.join(dirSubidas, String(t.tiendaId), uno), { force: true });
  await actualizarAjustes(db, t.tiendaId, { logo: null });
  assert.deepEqual(await deshacerPortada({ db, tiendaId: t.tiendaId, dirSubidas }), { ok: true });
  const g = await ajustes(t);
  assert.equal(g.logo, null, 'el archivo ya no está: no se vuelve a poner');
  assert.equal(g.franjaTexto, '');
});

test('guardarDiseno: dos guardados a la vez no se pisan, y el estilo viaja entero con la versión anterior', async () => {
  const t = await tienda();
  const bloques = (titulo) => [{ id: 'x', tipo: 'texto', props: { titulo, texto: '', alineacion: 'izquierda', botonTexto: '', botonEnlace: '', colorFondo: '', colorTexto: '', ancho: 'contenedor' } }, { id: 'catalogo', tipo: 'catalogo', props: {} }];
  const [a, b] = await Promise.all([
    guardarDiseno({ db, dirSubidas, tiendaId: t.tiendaId, bloques: bloques('A'), ajustes: { franjaTexto: 'A' } }),
    guardarDiseno({ db, dirSubidas, tiendaId: t.tiendaId, bloques: bloques('B'), ajustes: { franjaTexto: 'B' } }),
  ]);
  assert.deepEqual([a.cambio, b.cambio], [true, true]);
  const g = await ajustes(t);
  const { anteriorEstilo } = await leerPortada(db, t.tiendaId);
  assert.deepEqual([g.franjaTexto, anteriorEstilo.franjaTexto].sort(), ['A', 'B']);
  assert.ok(g.portadaBloques.includes(`"titulo":"${g.franjaTexto}"`), 'los bloques y el estilo son del mismo guardado');
});

// ---------- Banners desde Diseñar ----------

const subirBanner = (t, n, campos = {}) => t.nav.enviarArchivos('/admin/disenar/banners', { imagen: { contenido: otraFoto(n), nombre: 'banner.png' }, ...campos }, { desde: '/admin/disenar' });
const accionDeBanner = (t, id, accion) => t.nav.enviar(`/admin/disenar/banners/${id}/${accion}`, {}, { desde: '/admin/disenar' });

test('banners: se cargan desde Diseñar, se ordenan y se borran (con sus archivos), y la pantalla trae los que hay', async () => {
  const t = await tienda();
  assert.deepEqual(datosDe(await pagina(t)).banners, []);
  const a = await subirBanner(t, 71, { enlace: '/categoria/ofertas', textoAlternativo: 'Ofertas de verano' });
  assert.equal(a.status, 200);
  const cuerpoA = await a.json();
  assert.equal(cuerpoA.banners.length, 1);
  assert.deepEqual([cuerpoA.banners[0].enlace, cuerpoA.banners[0].textoAlternativo], ['/categoria/ofertas', 'Ofertas de verano']);
  assert.match(cuerpoA.banners[0].url, new RegExp(`^/subidas/${t.tiendaId}/[\\w-]+\\.webp$`));
  const b = await (await subirBanner(t, 72)).json();
  assert.equal(b.banners.length, 2);
  assert.ok(b.maxBanners >= 2);
  const [primero, segundo] = b.banners;
  assert.deepEqual(datosDe(await pagina(t)).banners.map((x) => x.id), [primero.id, segundo.id]);
  assert.ok((await vidriera(t)).includes('data-carrusel'), 'la tienda los muestra');

  // ordenar
  const abajo = await (await accionDeBanner(t, primero.id, 'bajar')).json();
  assert.deepEqual(abajo.banners.map((x) => x.id), [segundo.id, primero.id]);
  const arriba = await (await accionDeBanner(t, primero.id, 'subir')).json();
  assert.deepEqual(arriba.banners.map((x) => x.id), [primero.id, segundo.id]);
  // el primero no sube más: queda igual
  assert.deepEqual((await (await accionDeBanner(t, primero.id, 'subir')).json()).banners.map((x) => x.id), [primero.id, segundo.id]);

  // borrar: la fila y los archivos
  const archivo = primero.url.split('/').pop();
  assert.ok(hayArchivo(t, archivo));
  const borrado = await (await accionDeBanner(t, primero.id, 'borrar')).json();
  assert.deepEqual(borrado.banners.map((x) => x.id), [segundo.id]);
  assert.ok(!hayArchivo(t, archivo));
});

test('banners: uno solo para PC, uno solo para celular o uno con las dos imágenes; si una no sirve, no queda nada guardado', async () => {
  const t = await tienda();
  const solaPc = (await (await subirBanner(t, 91)).json()).banners[0];
  assert.deepEqual([solaPc.pantalla, solaPc.urlMovil], ['pc', null], 'solo la de PC: es un banner solo para PC');
  const soloCelular = await t.nav.enviarArchivos('/admin/disenar/banners', { imagenMovil: { contenido: otraFoto(92), nombre: 'c.png' } }, { desde: '/admin/disenar' });
  assert.equal(soloCelular.status, 200, 'se puede subir solo la del celular, sin la de PC');
  const celular = (await soloCelular.json()).banners[1];
  assert.deepEqual([celular.pantalla, celular.urlMovil], ['celular', null], 'es un banner solo para celular');
  assert.ok(celular.url, 'su imagen es la del celular');
  const ambas = await subirBanner(t, 93, { imagenMovil: { contenido: otraFoto(94), nombre: 'celular.png' } });
  assert.equal(ambas.status, 200);
  const dos = (await ambas.json()).banners[2];
  assert.equal(dos.pantalla, 'todas');
  assert.ok(dos.url && dos.urlMovil && dos.url !== dos.urlMovil, 'cada pantalla con su imagen');

  const mala = await subirBanner(t, 95, { imagenMovil: { contenido: Buffer.from('no soy una imagen'), nombre: 'x.png' } });
  assert.equal(mala.status, 422);
  assert.equal((datosDe(await pagina(t)).banners).length, 3, 'el banner con la imagen mala no se agregó');
  const ninguna = await t.nav.enviarArchivos('/admin/disenar/banners', { enlace: '/' }, { desde: '/admin/disenar' });
  assert.equal(ninguna.status, 400, 'sin ninguna imagen no hay banner');
  assert.equal((await subirMovil(t, solaPc.id, 96)).status, 409, 'a uno de una sola pantalla no se le suma otra imagen: se agrega otro banner');
});

test('banners: la tienda marca los de una sola pantalla para esconderlos en la otra, y esconde el carrusel si no queda ninguno', async () => {
  const t = await tienda();
  await subirBanner(t, 97);
  let html = await vidriera(t);
  assert.ok(html.includes('data-pantalla="pc"') && html.includes('data-sin-celular') && !html.includes('data-sin-pc'), 'solo PC: el celular no ve el carrusel');
  await t.nav.enviarArchivos('/admin/disenar/banners', { imagenMovil: { contenido: otraFoto(98), nombre: 'c.png' } }, { desde: '/admin/disenar' });
  html = await vidriera(t);
  assert.ok(html.includes('data-pantalla="pc"') && html.includes('data-pantalla="celular"'));
  assert.ok(!html.includes('data-sin-celular') && !html.includes('data-sin-pc'), 'con uno de cada pantalla, las dos ven el carrusel');
  await db.prepare("UPDATE banners SET pantalla = 'todas' WHERE tienda_id = ?").run(t.tiendaId);
  html = await vidriera(t);
  assert.ok(!html.includes('data-pantalla=') && !html.includes('data-sin-'), 'los de las dos pantallas se ven siempre');
});

test('banners: respetan el tope del plan, el link válido y la imagen; y no se tocan los de otra tienda', async () => {
  const t = await tienda();
  const otra = await tienda();
  await db.prepare('UPDATE planes SET max_banners = 1 WHERE id = (SELECT plan_id FROM tiendas WHERE id = ?)').run(t.tiendaId);
  const mal = await subirBanner(t, 81, { enlace: 'javascript:alert(1)' });
  assert.equal(mal.status, 400);
  assert.match((await mal.json()).error, /Link del banner/);
  const noImagen = await t.nav.enviarArchivos('/admin/disenar/banners', { imagen: { contenido: Buffer.from('no soy una imagen'), nombre: 'x.png' } }, { desde: '/admin/disenar' });
  assert.equal(noImagen.status, 422);
  const sinImagen = await t.nav.enviarArchivos('/admin/disenar/banners', { enlace: '/' }, { desde: '/admin/disenar' });
  assert.equal(sinImagen.status, 400);
  assert.equal((await subirBanner(t, 82)).status, 200);
  const lleno = await subirBanner(t, 83);
  assert.equal(lleno.status, 409);
  assert.match((await lleno.json()).error, /hasta 1 banners|hasta 1 banner/);
  // los de otra tienda no se mueven ni se borran
  const ajeno = (await (await subirBanner(otra, 84)).json()).banners[0].id;
  assert.equal((await accionDeBanner(t, ajeno, 'borrar')).status, 404);
  assert.equal((await accionDeBanner(t, ajeno, 'subir')).status, 200, 'mover uno ajeno no hace nada');
  assert.equal((await (await accionDeBanner(otra, ajeno, 'subir')).json()).banners.length, 1);
  assert.equal((await accionDeBanner(t, 'x', 'borrar')).status, 404);
  assert.equal((await accionDeBanner(t, ajeno, 'inventada')).status, 404);
});

// Un banner para las dos pantallas, como los de antes de que se pudiera elegir (solo ellos admiten otra imagen para el celular después).
const paraTodas = async (t, n) => {
  const banner = (await (await subirBanner(t, n)).json()).banners.at(-1);
  await db.prepare("UPDATE banners SET pantalla = 'todas' WHERE id = ?").run(banner.id);
  return { ...banner, pantalla: 'todas' };
};
const subirMovil = (t, id, n, campos = {}) => t.nav.enviarArchivos(`/admin/disenar/banners/${id}/movil`, { imagen: { contenido: otraFoto(n), nombre: 'celular.png' }, ...campos }, { desde: '/admin/disenar' });

test('banners: se les pone otra imagen para el celular, se cambia y se saca (con sus archivos), y la tienda la usa solo en pantallas chicas', async () => {
  const t = await tienda();
  const banner = await paraTodas(t, 101);
  assert.equal(banner.urlMovil, null);
  assert.ok(!(await vidriera(t)).includes('max-width: 640px'), 'sin imagen para celular no hay otra versión');

  const [puesto] = (await (await subirMovil(t, banner.id, 102)).json()).banners;
  assert.match(puesto.urlMovil, new RegExp(`^/subidas/${t.tiendaId}/[\\w-]+\\.webp$`));
  assert.equal(puesto.url, banner.url, 'la imagen de la computadora queda como estaba');
  assert.deepEqual(datosDe(await pagina(t)).banners.map((x) => x.urlMovil), [puesto.urlMovil], 'la pantalla trae la imagen para celular');
  const html = await vidriera(t);
  assert.ok(html.includes(`<source media="(max-width: 640px)" srcset="${puesto.urlMovil}"`), 'el celular usa la suya');
  assert.ok(html.includes(`<img src="${banner.url}"`), 'y el resto, la de siempre');

  // Cambiarla borra la anterior; sacarla borra la última y el banner sigue con su imagen.
  const primera = puesto.urlMovil.split('/').pop();
  const [cambiado] = (await (await subirMovil(t, banner.id, 103)).json()).banners;
  assert.notEqual(cambiado.urlMovil, puesto.urlMovil);
  assert.ok(!hayArchivo(t, primera), 'la imagen anterior se borró');
  assert.ok(hayArchivo(t, cambiado.urlMovil.split('/').pop()));
  const [sacado] = (await (await accionDeBanner(t, banner.id, 'quitar-movil')).json()).banners;
  assert.equal(sacado.urlMovil, null);
  assert.ok(!hayArchivo(t, cambiado.urlMovil.split('/').pop()));
  assert.ok(hayArchivo(t, banner.url.split('/').pop()));
  assert.ok(!(await vidriera(t)).includes('max-width: 640px'));
  assert.equal((await accionDeBanner(t, banner.id, 'quitar-movil')).status, 200, 'sacar la que no hay no rompe nada');

  // Borrar el banner se lleva las dos imágenes.
  const [otra] = (await (await subirMovil(t, banner.id, 104)).json()).banners;
  assert.equal((await (await accionDeBanner(t, banner.id, 'borrar')).json()).banners.length, 0);
  assert.ok(!hayArchivo(t, otra.urlMovil.split('/').pop()) && !hayArchivo(t, banner.url.split('/').pop()));
});

test('banners: la imagen para celular exige imagen válida, banner propio, plan de portada y token', async () => {
  const t = await tienda();
  const otra = await tienda();
  const banner = await paraTodas(t, 111);
  const ajeno = (await (await subirBanner(otra, 112)).json()).banners[0];
  const invalida = await subirMovil(t, banner.id, 0, { imagen: { contenido: Buffer.from('no soy una imagen'), nombre: 'x.png' } });
  assert.equal(invalida.status, 422);
  assert.equal((await t.nav.enviarArchivos(`/admin/disenar/banners/${banner.id}/movil`, {}, { desde: '/admin/disenar' })).status, 400, 'sin imagen');
  assert.equal((await subirMovil(t, ajeno.id, 113)).status, 404, 'el banner de otra tienda no se toca');
  assert.equal((await subirMovil(t, 999999, 114)).status, 404);
  assert.equal((await accionDeBanner(t, ajeno.id, 'quitar-movil')).status, 404);
  assert.equal((await (await accionDeBanner(otra, ajeno.id, 'quitar-movil')).json()).banners[0].urlMovil, null, 'y el de la otra tienda sigue igual');
  const formulario = new FormData();
  formulario.set('imagen', new Blob([otraFoto(115)]), 'c.png');
  assert.equal((await t.nav.pedir(`/admin/disenar/banners/${banner.id}/movil`, { method: 'POST', body: formulario })).status, 403, 'sin token');
  const sinPlan = await tienda(['colores']);
  assert.equal((await subirMovil(sinPlan, banner.id, 116)).status, 403);
  assert.equal((await db.prepare('SELECT imagen_movil FROM banners WHERE id = ?').get(banner.id)).imagen_movil, null, 'no se guardó nada');
});

test('banners: sin el plan de portada, sin token o sin sesión no se cargan', async () => {
  const sinPlan = await tienda(['colores']);
  const rechazado = await sinPlan.nav.enviarArchivos('/admin/disenar/banners', { imagen: { contenido: otraFoto(91), nombre: 'b.png' } }, { desde: '/admin/diseno' });
  assert.equal(rechazado.status, 403);
  const t = await tienda();
  const formulario = new FormData();
  formulario.set('imagen', new Blob([otraFoto(92)]), 'b.png');
  assert.equal((await t.nav.pedir('/admin/disenar/banners', { method: 'POST', body: formulario })).status, 403);
  const anonimo = new FormData();
  anonimo.set('imagen', new Blob([otraFoto(93)]), 'b.png');
  assert.equal((await fetch(`http://127.0.0.1:${puerto}/admin/disenar/banners`, { method: 'POST', body: anonimo, redirect: 'manual' })).status, 302);
  assert.equal((await db.prepare('SELECT count(*) AS n FROM banners WHERE tienda_id = ?').get(t.tiendaId)).n, 0);
});

// Antes la base solo dejaba guardar las cinco primeras tipografías: elegir una plantilla con otra (moda, hogar, tecnología, outlet, lujo) y tocar "Guardar cambios" daba un error 500.
test('guardar desde el editor una plantilla con su estilo funciona con todas, tipografía incluida', async () => {
  const { PLANTILLAS } = await import('../src/plantillas-diseno.js');
  for (const [clave, plantilla] of Object.entries(PLANTILLAS)) {
    const t = await tienda();
    const respuesta = await guardar(t, plantilla.estilo);
    assert.equal(respuesta.status, 302, `${clave}: guardó (no dio error)`);
    assert.equal((await ajustes(t)).fuente, plantilla.estilo.fuente, `${clave}: quedó su tipografía`);
    assert.equal((await t.nav.pedir('/admin/disenar')).status, 200, `${clave}: la pantalla vuelve a abrir`);
  }
});

test('una tipografía que no es de la lista se sigue rechazando (lo valida el servidor)', async () => {
  const t = await tienda();
  const antes = (await ajustes(t)).fuente;
  const respuesta = await guardar(t, { fuente: 'Comic Sans' });
  assert.notEqual(respuesta.status, 500);
  assert.equal((await ajustes(t)).fuente, antes, 'no se guardó');
});
