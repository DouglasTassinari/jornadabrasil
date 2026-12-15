// Calculadora de DSR (/calculadora-dsr/) — contas feitas à mão.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { raiz } = require('./carregar.cjs');
const D = require(path.join(raiz, 'assets/js/dsr.js'));
const gerador = require('../gerar-dsr.cjs');

// dias úteis / descansos de cada mês, contados no calendário (só feriados nacionais)
const MESES = {
  2026: ['26/5', '24/4', '26/5', '24/6', '25/6', '26/4', '27/4', '26/5', '25/5', '26/5', '23/7', '26/5'],
  2027: ['25/6', '24/4', '26/5', '25/5', '25/6', '26/4', '27/4', '26/5', '25/5', '25/6', '23/7', '26/5'],
};

test('dias úteis e descansos de 2026 e 2027', () => {
  for (const [ano, esperado] of Object.entries(MESES)) {
    esperado.forEach((par, i) => {
      const c = D.calendario(+ano, i + 1);
      assert.equal(`${c.uteis}/${c.descansos}`, par, `${i + 1}/${ano}`);
      assert.equal(c.uteis + c.descansos, c.diasMes);
    });
  }
});

test('feriado local sai dos dias úteis; feriado no domingo não conta duas vezes', () => {
  const c = D.calendario(2026, 12, { feriados: '8' });
  assert.equal(`${c.uteis}/${c.descansos}`, '25/6');
  const dom = D.calendario(2026, 12, { feriados: '6' }); // 6/12/2026 é domingo
  assert.equal(`${dom.uteis}/${dom.descansos}`, '26/5');
});

test('sábado como descanso por convenção', () => {
  // setembro de 2026: 4 sábados, nenhum feriado em sábado
  const c = D.calendario(2026, 9, { sabadoDescanso: true });
  assert.equal(`${c.uteis}/${c.descansos}`, '21/9');
});

test('leitura de valores e de horas', () => {
  assert.equal(D.lerValor('R$ 2.500,00'), 2500);
  assert.equal(D.lerValor('2.500'), 2500);
  assert.equal(D.lerValor('1234.56'), 1234.56);
  assert.equal(D.lerValor('522,73'), 522.73);
  assert.equal(D.lerValor(''), null);
  assert.equal(D.lerValor('abc'), null);
  assert.equal(D.lerHoras('10:30'), 10.5);
  assert.equal(D.lerHoras('10h30'), 10.5);
  assert.equal(D.lerHoras('10,5'), 10.5);
  assert.equal(D.lerHoras(''), 0);
});

const BASE = { ano: 2026, mes: 11, salario: '2.500,00', divisor: '220', h1: '20', p1: '50', h2: '8', p2: '100' };

test('exemplo da página: novembro de 2026', () => {
  const r = D.calcular(BASE);
  assert.deepEqual(r.linhas.map((l) => l.valor), [340.91, 181.82]);
  assert.equal(r.extra, 522.73);
  assert.equal(r.dsr, 159.09); // 522,73 ÷ 23 × 7
  assert.equal(r.total, 681.82);
  assert.equal(r.fgts, 54.55);
  assert.equal(r.conferencia, undefined);
  assert.equal(D.mensagemRh(r), '');
});

test('conferência: DSR pago com 20% fixo', () => {
  const r = D.calcular({ ...BASE, pagoExtra: '522,73', pagoDsr: '104,55' });
  assert.equal(r.conferencia.situacao, 'falta');
  assert.equal(r.conferencia.falta, 54.54);
  assert.equal(r.conferencia.fgtsFalta, 4.36);
  assert.equal(r.conferencia.em12Meses, 654.48);
  const msg = D.mensagemRh(r);
  assert.match(msg, /novembro de 2026/);
  assert.match(msg, /DSR: pela minha conta R\$\s159,09; no holerite R\$\s104,55\./);
});

test('conferência: centavos são arredondamento; a mais não gera cobrança', () => {
  const ok = D.calcular({ ...BASE, pagoExtra: '523,00', pagoDsr: '159,00' });
  assert.equal(ok.conferencia.situacao, 'ok');
  const acima = D.calcular({ ...BASE, pagoExtra: '600,00' });
  assert.equal(acima.conferencia.situacao, 'acima');
  assert.equal(acima.conferencia.itens.length, 1);
  assert.equal(D.mensagemRh(acima), '');
});

test('diferença para menos em um item não é escondida por sobra no outro', () => {
  const r = D.calcular({ ...BASE, pagoExtra: '600,00', pagoDsr: '100,00' });
  assert.equal(r.conferencia.situacao, 'falta');
  assert.equal(r.conferencia.falta, 59.09);
});

test('modo valor (comissões) e campos vazios', () => {
  const r = D.calcular({ ano: 2026, mes: 9, modo: 'valor', valorVariavel: '400' });
  assert.equal(r.dsr, 80); // 400 ÷ 25 × 5
  assert.equal(D.calcular({ ano: 2026, mes: 9 }).vazio, true);
  assert.equal(D.calcular({ ano: 2026, mes: 9, modo: 'valor' }).vazio, true);
  assert.equal(D.calcular({ ano: 2026, mes: 9, salario: '2000' }).vazio, true);
});

test('dezembro de 2026 avisa da troca de divisor', () => {
  assert.match(D.resultadoHTML(D.calcular({ ...BASE, mes: 12 })), /divisor de quem fazia 44 passa de 220 para 210/);
  assert.doesNotMatch(D.resultadoHTML(D.calcular(BASE)), /passa de 220 para 210/);
});

test('tabelas da página em dia com o motor', () => {
  const html = fs.readFileSync(gerador.ARQ, 'utf8').replace(/\r\n/g, '\n');
  assert.match(html, /<!--DSR-2027-INICIO--><p>/);
  assert.equal(gerador.montar(html), html, 'rode node tools/gerar-dsr.cjs');
});

test('a partir de 16/12/2026 o DSR é 1/6 (Portaria MTE 2.041/2026, art. 11)', () => {
  const jan = D.calcular({ ano: 2027, mes: 1, modo: 'valor', valorVariavel: '500', sabadoDescanso: true });
  assert.equal(jan.dsr, 83.33); // 500 ÷ 6; feriado e sábado não entram
  const dez = { ano: 2026, mes: 12, modo: 'valor', valorVariavel: '520' };
  assert.equal(D.calcular({ ...dez, periodo: 'antes' }).dsr, 100); // 520 ÷ 26 × 5
  assert.equal(D.calcular({ ...dez, periodo: 'depois' }).dsr, 86.67);
  assert.equal(D.calcular({ ano: 2026, mes: 11, modo: 'valor', valorVariavel: '230', periodo: 'depois' }).dsr, 70); // novembro: conta antiga
  assert.match(D.mensagemRh(D.calcular({ ano: 2027, mes: 1, modo: 'valor', valorVariavel: '500', pagoDsr: '50' })), /÷ 6 = /);
});
