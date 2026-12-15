// Grava em /calculadora-dsr/ as tabelas de dias úteis e descansos de 2026 e 2027,
// calculadas pelo mesmo motor da calculadora (para o Google e para quem abre sem
// JavaScript). Rode depois de mudar o motor ou para virar o ano:
//   node tools/gerar-dsr.cjs
const fs = require('node:fs');
const path = require('node:path');

const raiz = path.resolve(__dirname, '..');
const D = require(path.join(raiz, 'assets/js/dsr.js'));
const Q = require(path.join(raiz, 'assets/js/quinto-dia-util.js'));
const ARQ = path.join(raiz, 'calculadora-dsr', 'index.html');
const EXEMPLO = 400;

function bloco(ano) {
  if (D.regraNova(ano, 1)) {
    return `<p>Em ${ano}, pela regra de 1/6 (Portaria MTE 2.041/2026, art. 11), os mesmos ${D.brl(EXEMPLO)} de hora extra habitual geram <strong>${D.brl(EXEMPLO / 6)}</strong> de DSR em qualquer mês. Só com os feriados nacionais:</p>`
      + `<div style="overflow-x:auto">${D.tabelaAnoHTML(ano, EXEMPLO)}</div>`;
  }
  const { min, max } = D.extremos(ano);
  const valor = (x) => D.brl(EXEMPLO / x.c.uteis * x.c.descansos);
  const perc = (x) => x.perc.toFixed(1).replace('.', ',');
  return `<p>Em ${ano}, os mesmos ${D.brl(EXEMPLO)} de hora extra geram de <strong>${valor(min)}</strong> de DSR em ${Q.nomeMes(min.mes)} (${perc(min)}%) a <strong>${valor(max)}</strong> em ${Q.nomeMes(max.mes)} (${perc(max)}%). Em dezembro, esta conta vale só para as horas feitas até o dia 15. Só com os feriados nacionais:</p>`
    + `<div style="overflow-x:auto">${D.tabelaAnoHTML(ano, EXEMPLO)}</div>`;
}

function montar(html) {
  return [2027, 2026].reduce((h, ano) => h.replace(
    new RegExp(`<!--DSR-${ano}-INICIO-->[\\s\\S]*?<!--DSR-${ano}-FIM-->`),
    () => `<!--DSR-${ano}-INICIO-->${bloco(ano)}<!--DSR-${ano}-FIM-->`), html);
}

if (require.main === module) {
  const antes = fs.readFileSync(ARQ, 'utf8');
  const depois = montar(antes);
  if (antes === depois) console.log('Nada mudou.');
  else { fs.writeFileSync(ARQ, depois); console.log('/calculadora-dsr/ atualizada.'); }
}

module.exports = { ARQ, montar };
