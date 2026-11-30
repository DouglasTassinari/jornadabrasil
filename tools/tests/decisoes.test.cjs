// Ferramentas de decisão: licença-maternidade, seguro-desemprego e "preciso declarar?".
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { raiz } = require('./carregar.cjs');
const M = require(path.join(raiz, 'assets/js/decisoes.js'));

const d = (x) => x.toISOString().slice(0, 10);

test('licença: mesmas datas da tabela do artigo', () => {
  const casos = [
    ['2026-12-10', '', '120', '2026-12-10', '2027-04-08', '2027-04-09'],
    ['2026-12-10', '28', '120', '2026-11-12', '2027-03-11', '2027-03-12'],
    ['2026-12-10', '', '180', '2026-12-10', '2027-06-07', '2027-06-08'],
    ['2027-01-15', '', '120', '2027-01-15', '2027-05-14', '2027-05-15'],
    ['2027-01-15', '28', '180', '2026-12-18', '2027-06-15', '2027-06-16'],
  ];
  for (const [parto, antes, duracao, inicio, fim, volta] of casos) {
    const r = M.licenca({ parto, antes, duracao });
    assert.deepEqual([d(r.inicio), d(r.fim), d(r.volta)], [inicio, fim, volta], `${parto} ${antes} ${duracao}`);
  }
});

test('licença: estabilidade, amamentação e pedido dos 60 dias', () => {
  const r = M.licenca({ parto: '2026-09-30', duracao: '180' });
  assert.equal(d(r.estabilidade), '2027-02-28'); // mês sem dia 30
  assert.equal(d(r.amamentacao), '2027-03-30');
  assert.equal(d(r.pedirProrrogacao), '2026-10-30');
  assert.match(r.notas.join(' '), /estabilidade termina antes da sua volta/);
  assert.equal(M.licenca({ parto: '2026-09-30' }).pedirProrrogacao, null);
});

test('licença: internação acima de duas semanas conta da alta', () => {
  const curta = M.licenca({ parto: '2026-12-10', alta: '2026-12-24' }); // 14 dias
  assert.equal(d(curta.fim), '2027-04-08');
  const longa = M.licenca({ parto: '2026-12-10', alta: '2027-01-09' });
  assert.equal(d(longa.fim), '2027-05-09'); // alta + 120
  const comAntes = M.licenca({ parto: '2026-12-10', antes: '10', alta: '2027-01-09' });
  assert.equal(d(comAntes.fim), '2027-04-29'); // alta + 110
});

test('licença: entradas inválidas e agenda', () => {
  assert.equal(M.licenca({}).vazio, true);
  assert.equal(M.licenca({ parto: '2026-02-30' }).vazio, true);
  assert.equal(M.licenca({ parto: '2026-12-10', antes: '40' }).vazio, true);
  assert.equal(M.licenca({ parto: '2026-12-10', alta: '2026-12-01' }).vazio, true);
  const ics = M.agenda(M.licenca({ parto: '2026-12-10' }));
  assert.equal((ics.match(/BEGIN:VEVENT/g) || []).length, 5);
  assert.match(ics, /DTSTART;VALUE=DATE:20270409\r\n/);
});

const SD = { motivo: 'sem_justa_causa', categoria: 'formal', saida: '2026-11-02', solicitacao: '1', meses: '14', meses36: '26' };

test('seguro: parcelas e prazo', () => {
  const r = M.seguro(SD, '2026-11-30');
  assert.equal(r.temDireito, true);
  assert.equal(r.parcelas, 5);
  assert.deepEqual([d(r.inicio), d(r.fim)], ['2026-11-09', '2027-03-02']);
  assert.equal(r.situacao, 'aberto');
  assert.equal(r.restam, 92);
  assert.equal(M.seguro({ ...SD, meses36: '14' }, '2026-11-30').parcelas, 4);
  assert.equal(M.seguro({ ...SD, solicitacao: '2', meses: '9', meses36: '9' }, '2026-11-30').parcelas, 3);
  assert.equal(M.seguro({ ...SD, solicitacao: '3', meses: '6', meses36: '6' }, '2026-11-30').parcelas, 3);
  assert.equal(M.seguro(SD, '2026-11-05').situacao, 'antes');
  assert.equal(M.seguro(SD, '2027-03-03').situacao, 'passou');
});

test('seguro: quem não tem direito', () => {
  for (const motivo of ['pedido', 'acordo', 'justa_causa', 'fim_contrato']) assert.equal(M.seguro({ ...SD, motivo }).temDireito, false, motivo);
  assert.equal(M.seguro({ ...SD, motivo: 'indireta' }, '2026-11-30').temDireito, true);
  assert.equal(M.seguro({ ...SD, meses: '11' }).temDireito, false);
  assert.equal(M.seguro({ ...SD, solicitacao: '2', meses: '8' }).temDireito, false);
  assert.equal(M.seguro({ ...SD, solicitacao: '3', meses: '5' }).temDireito, false);
  assert.equal(M.seguro({ ...SD, beneficio: true }).temDireito, false);
  assert.equal(M.seguro({ ...SD, renda: true }).temDireito, false);
  assert.equal(M.seguro({ ...SD, meses: '' }).vazio, true);
  assert.equal(M.seguro({ ...SD, saida: '' }).vazio, true);
});

test('seguro: doméstico', () => {
  const r = M.seguro({ ...SD, categoria: 'domestico', meses: '15' }, '2026-11-30');
  assert.equal(r.parcelas, 3);
  assert.equal(d(r.fim), '2027-01-31'); // 90 dias
  assert.equal(M.seguro({ ...SD, categoria: 'domestico', meses: '14' }).temDireito, false);
});

test('declarar: limites são "acima de"', () => {
  assert.equal(M.declarar({ tributaveis: '35.584,00' }).obrigado, false);
  assert.equal(M.declarar({ tributaveis: '35.584,01' }).obrigado, true);
  assert.equal(M.declarar({ bens: '800.000' }).obrigado, false);
  assert.equal(M.declarar({ bens: '800.001' }).obrigado, true);
  assert.equal(M.declarar({ isentos: '200.001' }).obrigado, true);
  assert.equal(M.declarar({ bolsa: '40.001' }).obrigado, true);
  assert.equal(M.declarar({ rural: '177.921' }).obrigado, true);
  assert.equal(M.declarar({ ganho: true }).obrigado, true);
  assert.equal(M.declarar({}).vazio, true);
});

test('declarar: restituição, proximidade e documentos', () => {
  const r = M.declarar({ tributaveis: '34.000', retido: true });
  assert.equal(r.obrigado, false);
  assert.match(r.resumo, /restituição/);
  assert.match(r.notas.join(' '), /perto do limite/);
  assert.match(r.notas.join(' '), /2027 .* ainda não foi publicada/);
  assert.ok(M.declarar({ bolsa: '50.000' }).documentos.some((x) => /corretagem/.test(x)));
});

test('os limites do artigo são os mesmos da ferramenta', () => {
  const html = fs.readFileSync(path.join(raiz, 'blog/quem-precisa-declarar-imposto-de-renda-2027/index.html'), 'utf8');
  for (const valor of ['35.584,00', '200.000,00', '177.920,00', '800.000,00', '40.000,00']) assert.ok(html.includes(valor), valor);
});

test('cada página tem a ferramenta, os campos que o motor lê e os dois scripts', () => {
  const paginas = {
    'salario-maternidade/index.html': ['licenca', ['parto', 'antes', 'duracao', 'alta']],
    'seguro-desemprego/index.html': ['seguro', ['motivo', 'categoria', 'saida', 'solicitacao', 'meses', 'meses36', 'beneficio', 'renda']],
    'blog/quem-precisa-declarar-imposto-de-renda-2027/index.html': ['declarar', ['tributaveis', 'isentos', 'bens', 'bolsa', 'rural', 'ganho', 'outras', 'retido']],
  };
  for (const [rel, [tipo, campos]] of Object.entries(paginas)) {
    const html = fs.readFileSync(path.join(raiz, rel), 'utf8');
    const form = html.match(new RegExp(`<form data-decisao="${tipo}"[\\s\\S]*?</form>`));
    assert.ok(form, rel);
    for (const nome of campos) assert.ok(form[0].includes(`name="${nome}"`), `${rel}: ${nome}`);
    assert.ok(html.indexOf('/assets/js/decisoes.js') < html.indexOf('/assets/js/decisoes-app.js'), rel);
    assert.ok(html.includes('/assets/js/decisoes-app.js'), rel);
  }
});
