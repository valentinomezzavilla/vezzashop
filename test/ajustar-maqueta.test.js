// "Ajustar diseño de maqueta" (src/ajustar-maqueta.js): la maqueta pasa a ser la portada del diseño dinámico. Una maqueta sin foto de portada tiene, del lado de la imagen, una
// decoración (óvalos y aro): tiene que llegar como imagen, no perderse (la portada quedaba solo con el texto).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { abrirBase } from '../src/db.js';
import { crearTienda } from '../src/tiendas.js';
import { pedirMaqueta } from '../src/maquetas.js';
import { ajustarMaqueta, bloquesDeLaMaqueta } from '../src/ajustar-maqueta.js';
import { decoracionDeLaPortada, svgDeLaDecoracion } from '../src/decoracion-maqueta.js';
import { leerPortada } from '../src/portada-editor.js';
import { funcionesDePreset } from '../src/diseno-por-plan.js';

const COLORES = { principal: '#4300c9', secundario: '', acento: '' };
const TEXTOS = { eslogan: 'Elevá tu rendimiento', bajada: 'Todo para entrenar.', boton: 'Ver catálogo', valores: [], sobreTitulo: '', sobreTexto: '', cierre: '' };

test('la decoración de la maqueta es una imagen con los colores de la marca', async () => {
  const svg = svgDeLaDecoracion(COLORES);
  assert.ok(svg.includes('#4300c9'), 'lleva el color principal');
  assert.ok(!/<script|javascript:|on\w+=/i.test(svg));
  const meta = await sharp(await decoracionDeLaPortada(COLORES)).metadata();
  assert.equal(meta.format, 'png');
  assert.ok(meta.width >= 800 && meta.height >= 800);
});

test('una portada sin foto en el primer lugar (pero con la del "sobre") no mezcla las fotos', () => {
  const bloques = bloquesDeLaMaqueta({ colores: COLORES, textos: { ...TEXTOS, sobreTitulo: 'Nosotros', sobreTexto: 'Hola' } }, { fotos: [null, 'sobre.webp'] });
  assert.equal(bloques.find((b) => b.id === 'portada').tipo, 'texto');
  assert.equal(bloques.find((b) => b.id === 'sobre').props.imagen, 'sobre.webp');
});

test('las fotos de la maqueta que sobran después de la portada y el "sobre" forman la galería', () => {
  const textos = { ...TEXTOS, anuncio: 'Envío gratis', sobreTitulo: 'Nosotros', sobreTexto: 'Hola' };
  const bloques = bloquesDeLaMaqueta({ colores: COLORES, textos, nombre: 'SportShop' }, { fotos: ['a.webp', 'b.webp', 'c.webp', 'd.webp', 'e.webp'] });
  const galeria = bloques.find((b) => b.tipo === 'galeria');
  assert.deepEqual([galeria.props.imagen1, galeria.props.imagen2, galeria.props.imagen3], ['c.webp', 'd.webp', 'e.webp']);
  assert.equal(galeria.props.disposicion, 'mosaico');
  assert.deepEqual(bloquesDeLaMaqueta({ colores: COLORES, textos, nombre: 'SportShop' }, { fotos: ['a.webp', 'b.webp'] }).filter((b) => b.tipo === 'galeria'), []);
  const cinta = bloques.find((b) => b.tipo === 'cinta');
  assert.deepEqual([cinta.props.frase1, cinta.props.frase2], ['Envío gratis', 'SportShop']);
  assert.equal(cinta.props.ancho, 'completo');
});

test('una maqueta sin fotos pasa al diseño dinámico con su decoración como imagen de la portada, a la derecha', async () => {
  const db = await abrirBase(':memory:');
  const dirSubidas = mkdtempSync(path.join(tmpdir(), 'ajustar-'));
  try {
    const { tienda } = await crearTienda(db, { nombre: 'SportShop', email: 'sport@ejemplo.com', slug: 'sportshop-aj' });
    const kit = { colorPrincipal: COLORES.principal, colorSecundario: '', colorAcento: '', logo: null, fotos: [], estilo: 'moderno' };
    const pedido = await pedirMaqueta(db, tienda.id, new Date(), kit);
    // La maqueta ya entregada por n8n (la entrega en sí la prueba n8n-maqueta.test.js): lista, con sus textos.
    const textos = { anuncio: 'Hola', eslogan: TEXTOS.eslogan, bajada: TEXTOS.bajada, boton: TEXTOS.boton, valores: [], sobreTitulo: '', sobreTexto: '', cierre: '' };
    await db.prepare("UPDATE maquetas SET estado = 'lista', html = ?, resumen = 'x', textos = ? WHERE id = ?").run('<section><h1>Hola</h1></section>', JSON.stringify(textos), pedido.id);

    assert.deepEqual(await ajustarMaqueta({ db, dirSubidas, tiendaId: tienda.id, maquetaId: pedido.id, funciones: funcionesDePreset('acompanado') }), { ok: true });
    const { bloques } = await leerPortada(db, tienda.id);
    const portada = bloques.find((b) => b.id === 'portada');
    assert.equal(portada.tipo, 'imagen_texto', 'la portada tiene imagen');
    assert.equal(portada.props.lado, 'derecha');
    assert.match(portada.props.imagen, /\.webp$/);
    assert.ok(existsSync(path.join(dirSubidas, String(tienda.id), portada.props.imagen)), 'la imagen quedó guardada');
    assert.equal(portada.props.titulo, TEXTOS.eslogan);
    // Y lo demás de la maqueta, en su orden: la franja que corre y las categorías van justo debajo de la portada.
    assert.deepEqual(bloques.slice(0, 4).map((b) => b.tipo), ['imagen_texto', 'cinta', 'categorias', 'destacados']);
    assert.equal(bloques.find((b) => b.tipo === 'cinta').props.frase1, 'Hola');
  } finally {
    await db.cerrar();
  }
});
