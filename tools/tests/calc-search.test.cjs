const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { buscar, calculadoras } = require('../../assets/js/calc-search.js');

const raiz = path.join(__dirname, '..', '..');
const primeiro = (q) => (buscar(q)[0] || {}).url;

test('busca: termos comuns levam à calculadora certa', () => {
  const casos = {
    'ferias': '/ferias/',
    'FÉRIAS': '/ferias/',
    'calculadora de rescisão': '/rescisao/',
    'salario liq': '/salario-liquido/',
    'décimo terceiro': '/decimo-terceiro/',
    'deci': '/decimo-terceiro/',
    '13': '/decimo-terceiro/',
    'hora extra': '/horas-extras/',
    'dsr': '/calculadora-dsr/',
    '6x1': '/calculadora-escala-6x1/',
    'pj': '/pj-vs-clt/',
    'uber': '/meu-lucro/',
    'quanto cobrar': '/calcular-preco/',
    'seguro desemprego': '/seguro-desemprego/',
  };
  for (const [consulta, url] of Object.entries(casos)) {
    assert.strictEqual(primeiro(consulta), url, `consulta "${consulta}"`);
  }
});

test('busca: "ir" traz só o que fala de imposto de renda', () => {
  assert.deepStrictEqual(buscar('ir').map((c) => c.url).sort(), ['/imposto-de-renda-salario/', '/imposto-de-renda/']);
});

test('busca: vazio e sem resultado', () => {
  assert.strictEqual(buscar('   ').length, 0);
  assert.strictEqual(buscar('xyzabc').length, 0);
});

test('busca: todo endereço do índice existe no site', () => {
  for (const [, url] of calculadoras) {
    assert.ok(fs.existsSync(path.join(raiz, url, 'index.html')), url);
  }
});

test('busca: toda calculadora do catálogo está no índice', () => {
  const html = fs.readFileSync(path.join(raiz, 'calculadoras', 'index.html'), 'utf8');
  const indice = new Set(calculadoras.map((c) => c[1]));
  const cards = [...html.matchAll(/<a href="(\/[^"]+)" class="calc-card[ "]/g)].map((m) => m[1]);
  assert.ok(cards.length >= 18);
  for (const url of cards.filter((u) => !u.startsWith('/blog/'))) assert.ok(indice.has(url), url);
});
