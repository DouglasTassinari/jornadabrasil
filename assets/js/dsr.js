/* ============================================================
   Jornada Brasil — DSR do mês e conferência da hora extra no holerite
   Motor puro (sem DOM): roda no navegador (window.JBDsr) e no Node (testes).
   Usa os feriados de quinto-dia-util.js.

   Regras:
   - horas feitas a partir de 16/12/2026: DSR = 1/6 das variáveis da semana
     (Portaria MTE 2.041/2026, art. 11, § 7º); a conta abaixo vale até 15/12/2026;
   - DSR sobre variáveis = valor do mês ÷ dias úteis × dias de descanso
     (Lei 605/1949, art. 7º; Súmula 172 do TST para horas extras habituais
     e Súmula 27 para comissões);
   - dia útil = segunda a sábado que não é feriado; descanso = domingos e
     feriados (um feriado no domingo conta uma vez só);
   - convenção que trate o sábado como descanso: opção sabadoDescanso;
   - hora extra: no mínimo 50% (CF, art. 7º, XVI); 100% em domingo e feriado
     sem folga compensatória (Súmula 146 do TST);
   - a hora normal não é arredondada antes da conta; só os valores finais.
   ============================================================ */
(function (root, factory) {
  var node = typeof module === 'object' && module.exports;
  var api = factory(node ? require('./quinto-dia-util.js') : root.JBDiaUtil);
  if (node) module.exports = api;
  else root.JBDsr = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Q) {
  'use strict';

  // diferença menor que isto é tratada como arredondamento da folha
  var TOLERANCIA = 1;

  function r2(n) { return Math.round((n + Number.EPSILON) * 100) / 100; }
  function pad(n) { return (n < 10 ? '0' : '') + n; }

  function brl(n) {
    var s = Math.abs(r2(n)).toFixed(2).split('.');
    return (n < 0 ? '-' : '') + 'R$ ' + s[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ',' + s[1];
  }

  // "1.234,56", "1234,5", "1234.56" e "R$ 2.000" viram número; vazio vira null
  function lerValor(texto) {
    if (typeof texto === 'number') return isFinite(texto) ? texto : null;
    var s = String(texto == null ? '' : texto).replace(/[R$\s]/g, '');
    if (!s) return null;
    if (s.indexOf(',') >= 0) s = s.replace(/\./g, '').replace(',', '.');
    else if (!/^\d+\.\d{1,2}$/.test(s)) s = s.replace(/\./g, '');
    var n = Number(s);
    return isFinite(n) && n >= 0 ? n : null;
  }

  // "10", "10,5" e "10:30" (formato do ponto) viram horas decimais
  function lerHoras(texto) {
    var s = String(texto == null ? '' : texto).trim();
    if (!s) return 0;
    var m = s.match(/^(\d{1,3})\s*[:h]\s*([0-5]?\d)?$/i);
    if (m) return +m[1] + (+(m[2] || 0)) / 60;
    var n = Number(s.replace(',', '.'));
    return isFinite(n) && n >= 0 ? n : 0;
  }

  function calendario(ano, mes, opcoes) {
    opcoes = opcoes || {};
    var nacionais = Q.feriadosNacionais(ano);
    var locais = Q.lerFeriadosExtras(opcoes.feriados, ano, mes);
    var total = new Date(Date.UTC(ano, mes, 0)).getUTCDate();
    var uteis = 0, domingos = 0, sabados = 0, feriados = [];
    for (var dia = 1; dia <= total; dia++) {
      var data = ano + '-' + pad(mes) + '-' + pad(dia);
      var semana = new Date(Date.UTC(ano, mes - 1, dia)).getUTCDay();
      if (semana === 0) { domingos++; continue; }
      if (nacionais[data]) { feriados.push({ data: data, nome: nacionais[data] }); continue; }
      if (locais.indexOf(data) >= 0) { feriados.push({ data: data, nome: 'feriado local' }); continue; }
      if (semana === 6 && opcoes.sabadoDescanso) { sabados++; continue; }
      uteis++;
    }
    return {
      ano: ano, mes: mes, diasMes: total, uteis: uteis, domingos: domingos,
      feriados: feriados, sabados: sabados,
      descansos: domingos + feriados.length + sabados,
    };
  }

  // Dezembro de 2026 tem as duas contas: a pessoa escolhe o período (antes | depois do dia 16)
  function regraNova(ano, mes, periodo) {
    if (ano === 2026 && mes === 12) return periodo === 'depois';
    return ano > 2026;
  }

  function percentualDsr(c) { return c.descansos / c.uteis * 100; }

  function comparar(esperado, pago) {
    if (pago === null) return null;
    var dif = r2(esperado - pago);
    return { esperado: esperado, pago: pago, diferenca: dif, situacao: dif > TOLERANCIA ? 'falta' : dif < -TOLERANCIA ? 'acima' : 'ok' };
  }

  /* e = { ano, mes, modo: 'horas' | 'valor', salario, divisor, h1, p1, h2, p2,
           valorVariavel, feriados, sabadoDescanso, pagoExtra, pagoDsr } */
  function calcular(e) {
    var cal = calendario(e.ano, e.mes, e);
    var modo = e.modo === 'valor' ? 'valor' : 'horas';
    var nova = regraNova(e.ano, e.mes, e.periodo);
    var r = { modo: modo, calendario: cal, nova: nova, linhas: [] };
    var extra;

    if (modo === 'valor') {
      extra = lerValor(e.valorVariavel);
      if (!extra) return { vazio: true, modo: modo, calendario: cal, nova: nova };
      extra = r2(extra);
    } else {
      var salario = lerValor(e.salario);
      var divisor = lerValor(e.divisor) || 220;
      var faixas = [
        { horas: lerHoras(e.h1), perc: lerValor(e.p1) === null ? 50 : lerValor(e.p1) },
        { horas: lerHoras(e.h2), perc: lerValor(e.p2) === null ? 100 : lerValor(e.p2) },
      ];
      if (!salario || !(faixas[0].horas + faixas[1].horas > 0)) return { vazio: true, modo: modo, calendario: cal, nova: nova };
      r.salario = salario;
      r.divisor = divisor;
      r.valorHora = salario / divisor;
      extra = 0;
      faixas.forEach(function (f) {
        if (!f.horas) return;
        var valor = r2(r.valorHora * (1 + f.perc / 100) * f.horas);
        r.linhas.push({ horas: f.horas, perc: f.perc, valor: valor });
        extra = r2(extra + valor);
      });
    }

    r.extra = extra;
    r.dsr = nova ? r2(extra / 6) : r2(extra / cal.uteis * cal.descansos);
    r.total = r2(extra + r.dsr);
    r.fgts = r2(r.total * 0.08);

    var itens = [];
    var a = comparar(r.extra, lerValor(e.pagoExtra));
    if (a) { a.nome = modo === 'valor' ? 'Valor variável' : 'Hora extra'; itens.push(a); }
    var b = comparar(r.dsr, lerValor(e.pagoDsr));
    if (b) { b.nome = 'DSR'; itens.push(b); }
    if (itens.length) {
      var falta = r2(itens.reduce(function (s, i) { return s + (i.situacao === 'falta' ? i.diferenca : 0); }, 0));
      var acima = r2(itens.reduce(function (s, i) { return s + (i.situacao === 'acima' ? -i.diferenca : 0); }, 0));
      r.conferencia = {
        itens: itens,
        falta: falta,
        acima: acima,
        situacao: falta > 0 ? 'falta' : acima > 0 ? 'acima' : 'ok',
        fgtsFalta: r2(falta * 0.08),
        em12Meses: r2(falta * 12),
      };
    }
    return r;
  }

  function horasTexto(h) { return String(r2(h)).replace('.', ','); }
  function dataCurta(d) { return Q.dataCurta(d); }
  function mesAno(c) { return Q.nomeMes(c.mes) + ' de ' + c.ano; }

  // Texto educado para mandar ao RH (só existe quando a conta aponta falta)
  function mensagemRh(r) {
    if (!r.conferencia || r.conferencia.situacao !== 'falta') return '';
    var c = r.calendario, linhas = ['Olá! Tudo bem?', '',
      'Conferi o meu holerite de ' + mesAno(c) + ' e a minha conta deu diferente. Podem me ajudar a entender?', ''];
    r.linhas.forEach(function (l) {
      linhas.push('- ' + horasTexto(l.horas) + ' h extras com ' + horasTexto(l.perc) + '%: ' + brl(l.valor));
    });
    linhas.push('- DSR: ' + brl(r.extra) + (r.nova ? ' ÷ 6 = ' + brl(r.dsr) + ' (Portaria MTE 2.041/2026, art. 11)'
      : ' ÷ ' + c.uteis + ' dias úteis × ' + c.descansos + ' descansos = ' + brl(r.dsr)), '');
    r.conferencia.itens.forEach(function (i) {
      linhas.push(i.nome + ': pela minha conta ' + brl(i.esperado) + '; no holerite ' + brl(i.pago) + '.');
    });
    linhas.push('', 'Qual foi o critério usado (divisor, adicional, dias úteis e feriados)? Se houver diferença, como será o acerto?', '', 'Obrigado(a)!');
    return linhas.join('\n');
  }

  function linha(nome, valor, classe) {
    return '<div class="item ' + (classe || 'prov') + '"><span class="nome">' + nome + '</span><span class="val mono">' + valor + '</span></div>';
  }

  function calendarioHTML(c, nova) {
    if (nova) {
      return '<p class="dsr-mes"><strong>' + mesAno(c).replace(/^./, function (x) { return x.toUpperCase(); }) +
        ':</strong> para horas feitas a partir de 16/12/2026, o DSR equivale a <strong>1/6 (16,7%)</strong> da hora extra habitual, em qualquer mês.</p>' +
        '<p class="dsr-fer">Regra da Portaria MTE 2.041/2026 (art. 11). Se a sua convenção coletiva prevê conta melhor, vale a convenção.</p>';
    }
    var fer = c.feriados.map(function (f) { return dataCurta(f.data) + ' (' + f.nome + ')'; }).join(', ');
    return '<p class="dsr-mes"><strong>' + mesAno(c).replace(/^./, function (x) { return x.toUpperCase(); }) + ':</strong> ' +
      c.uteis + ' dias úteis e ' + c.descansos + ' de descanso (' + c.domingos + ' domingos' +
      (c.feriados.length ? ' + ' + c.feriados.length + (c.feriados.length > 1 ? ' feriados' : ' feriado') : '') +
      (c.sabados ? ' + ' + c.sabados + ' sábados' : '') + '). O DSR equivale a <strong>' +
      percentualDsr(c).toFixed(1).replace('.', ',') + '%</strong> da hora extra.</p>' +
      (fer ? '<p class="dsr-fer">Feriados na conta: ' + fer + '.</p>' : '');
  }

  function resultadoHTML(r) {
    var c = r.calendario, h = [calendarioHTML(c, r.nova)];
    if (r.vazio) {
      h.push('<p class="dsr-vazio">' + (r.modo === 'valor'
        ? 'Digite o valor das horas extras ou comissões para ver o DSR.'
        : 'Digite o salário e as horas extras para ver quanto deveria vir no holerite.') + '</p>');
      return h.join('');
    }
    // a jornada de 42 horas começa no meio do mês: dois divisores em dezembro de 2026
    if (c.ano === 2026 && c.mes === 12 && r.modo === 'horas') {
      h.push('<p class="qdu-nota">Em 16/12/2026 a jornada cai para 42 horas e o divisor de quem fazia 44 passa de 220 para 210. O DSR também muda de conta. Calcule em separado as horas feitas até o dia 15 e a partir do dia 16.</p>');
    }
    var conf = r.conferencia;
    if (conf) {
      var titulo = conf.situacao === 'falta' ? 'Pela conta, faltam ' + brl(conf.falta)
        : conf.situacao === 'acima' ? 'Veio ' + brl(conf.acima) + ' acima da conta' : 'O holerite bate com a conta';
      var texto = conf.situacao === 'falta'
        ? 'Mais ' + brl(conf.fgtsFalta) + ' de FGTS. Se a mesma diferença se repetir por 12 meses, são ' + brl(conf.em12Meses) + '. Antes de cobrar, veja os motivos possíveis abaixo.'
        : conf.situacao === 'acima'
          ? 'Isso costuma indicar adicional maior na convenção coletiva, outra parcela na base da hora ' + (r.nova ? 'ou a conta antiga do DSR, por dias úteis.' : 'ou feriado local que não entrou na conta.')
          : 'Diferenças de até ' + brl(TOLERANCIA) + ' são tratadas como arredondamento.';
      h.push('<div class="dsr-veredito dsr-' + conf.situacao + '"><strong>' + titulo + '</strong><span>' + texto + '</span></div>');
    }
    h.push('<div class="demo-corpo">');
    r.linhas.forEach(function (l) { h.push(linha(horasTexto(l.horas) + ' h extras com ' + horasTexto(l.perc) + '%', brl(l.valor))); });
    if (r.modo === 'valor') h.push(linha('Horas extras ou comissões', brl(r.extra)));
    h.push(linha('DSR (' + brl(r.extra) + (r.nova ? ' ÷ 6' : ' ÷ ' + c.uteis + ' × ' + c.descansos) + ')', brl(r.dsr)));
    h.push('<div class="total"><div class="lbl"><b>Total bruto no holerite</b><small>antes de INSS e IR · FGTS do mês: ' + brl(r.fgts) + '</small></div><span class="grande">' + brl(r.total) + '</span></div>');
    h.push('</div>');
    if (r.valorHora) h.push('<p class="dsr-fer">Hora normal usada: ' + brl(r.salario) + ' ÷ ' + horasTexto(r.divisor) + ' = ' + brl(r.valorHora) + '.</p>');
    if (conf) {
      h.push('<table class="data-table dsr-comp"><thead><tr><th>Item</th><th>Pela conta</th><th>No holerite</th><th>Diferença</th></tr></thead><tbody>');
      conf.itens.forEach(function (i) {
        h.push('<tr><td>' + i.nome + '</td><td>' + brl(i.esperado) + '</td><td>' + brl(i.pago) + '</td><td>' +
          (i.situacao === 'ok' ? 'confere' : (i.diferenca > 0 ? 'faltam ' : 'a mais ') + brl(Math.abs(i.diferenca))) + '</td></tr>');
      });
      h.push('</tbody></table>');
    }
    return h.join('');
  }

  // Tabela dos 12 meses de um ano (usada para gerar a página)
  function tabelaAnoHTML(ano, exemplo) {
    var h = ['<table class="data-table"><thead><tr><th scope="col">Mês de ' + ano + '</th><th scope="col">Dias úteis</th><th scope="col">Descansos</th><th scope="col">DSR sobre a hora extra</th><th scope="col">DSR de ' + brl(exemplo) + ' extras</th></tr></thead><tbody>'];
    for (var mes = 1; mes <= 12; mes++) {
      var c = calendario(ano, mes), nova = regraNova(ano, mes);
      h.push('<tr><td><a href="?m=' + mes + '&amp;a=' + ano + '#calculadora" rel="nofollow">' + Q.nomeMes(mes).replace(/^./, function (x) { return x.toUpperCase(); }) + '</a></td><td>' + c.uteis + '</td><td>' + c.descansos + '</td><td>' +
        (nova ? 100 / 6 : percentualDsr(c)).toFixed(1).replace('.', ',') + '%</td><td>' + brl(r2(nova ? exemplo / 6 : exemplo / c.uteis * c.descansos)) + '</td></tr>');
    }
    h.push('</tbody></table>');
    return h.join('');
  }

  // Meses com o menor e o maior DSR do ano
  function extremos(ano) {
    var min = null, max = null;
    for (var mes = 1; mes <= 12; mes++) {
      var c = calendario(ano, mes), p = percentualDsr(c);
      if (!min || p < min.perc) min = { mes: mes, perc: p, c: c };
      if (!max || p > max.perc) max = { mes: mes, perc: p, c: c };
    }
    return { min: min, max: max };
  }

  return {
    TOLERANCIA: TOLERANCIA,
    brl: brl,
    lerValor: lerValor,
    lerHoras: lerHoras,
    calendario: calendario,
    regraNova: regraNova,
    percentualDsr: percentualDsr,
    calcular: calcular,
    mensagemRh: mensagemRh,
    resultadoHTML: resultadoHTML,
    tabelaAnoHTML: tabelaAnoHTML,
    extremos: extremos,
  };
});
