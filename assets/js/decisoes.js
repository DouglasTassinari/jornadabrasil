/* ============================================================
   Jornada Brasil — ferramentas de decisão
   1. datas da licença-maternidade;
   2. seguro-desemprego: tenho direito e até quando posso pedir;
   3. preciso declarar o Imposto de Renda.
   Motor puro (sem DOM): roda no navegador (window.JBDecisoes) e no Node.
   Datas em UTC para não depender do fuso do aparelho.
   ============================================================ */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.JBDecisoes = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  /* ---------------- Datas e textos ---------------- */
  function lerData(s) {
    var m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m || +m[1] < 2000 || +m[1] > 2100) return null;
    var d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
    return d.getUTCDate() === +m[3] && d.getUTCMonth() === +m[2] - 1 ? d : null;
  }
  function iso(d) { return d.toISOString().slice(0, 10); }
  function somarDias(d, n) { return new Date(d.getTime() + n * 86400000); }
  // 31/08 + 6 meses = último dia de fevereiro
  function somarMeses(d, n) {
    var ano = d.getUTCFullYear(), mes = d.getUTCMonth() + n;
    var ultimo = new Date(Date.UTC(ano, mes + 1, 0)).getUTCDate();
    return new Date(Date.UTC(ano, mes, Math.min(d.getUTCDate(), ultimo)));
  }
  function dias(a, b) { return Math.round((b.getTime() - a.getTime()) / 86400000); }
  function data(d) { var s = iso(d); return s.slice(8) + '/' + s.slice(5, 7) + '/' + s.slice(0, 4); }
  function numero(texto) {
    var s = String(texto == null ? '' : texto).replace(/[R$\s]/g, '');
    if (!s) return 0;
    if (s.indexOf(',') >= 0) s = s.replace(/\./g, '').replace(',', '.');
    else if (!/^\d+\.\d{1,2}$/.test(s)) s = s.replace(/\./g, '');
    var n = Number(s);
    return isFinite(n) && n > 0 ? n : 0;
  }
  function brl(n) {
    var s = n.toFixed(2).split('.');
    return 'R$ ' + s[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ',' + s[1];
  }

  /* ---------------- 1. Licença-maternidade ----------------
     CF, art. 7º, XVIII (120 dias); CLT, art. 392, § 1º (início até 28 dias
     antes do parto) e § 7º (internação, Lei 15.222/2025); Lei 11.770/2008
     (+60 dias, pedido até o fim do 1º mês após o parto); ADCT, art. 10, II,
     "b" (estabilidade até 5 meses após o parto); CLT, art. 396 (amamentação). */
  function licenca(e) {
    var parto = lerData(e.parto);
    if (!parto) return { vazio: true, aviso: 'Informe a data do parto (ou a data prevista).' };
    var antes = Math.round(numero(e.antes));
    if (antes > 28) return { vazio: true, aviso: 'A licença só pode começar até 28 dias antes do parto.' };
    var duracao = +e.duracao === 180 ? 180 : 120;
    var inicio = somarDias(parto, -antes);
    var fim120 = somarDias(inicio, 119);
    var r = { parto: parto, inicio: inicio, antes: antes, duracao: duracao, notas: [] };
    var alta = lerData(e.alta);
    if (alta) {
      var internado = dias(parto, alta);
      if (internado < 0) return { vazio: true, aviso: 'A alta não pode ser antes do parto.' };
      if (internado > 14) {
        // 120 dias contados a partir da alta, descontado o que passou antes do parto
        fim120 = somarDias(alta, 120 - antes);
        r.internacao = true;
        r.notas.push('Como a internação passou de duas semanas, a conta parte da alta (Lei 15.222/2025). Ela vale para internação ligada a complicações do parto. Confirme a data com o RH e o INSS.');
      } else {
        r.notas.push('Internação de até duas semanas não muda a contagem.');
      }
    }
    r.fim = duracao === 180 ? somarDias(fim120, 60) : fim120;
    r.volta = somarDias(r.fim, 1);
    r.estabilidade = somarMeses(parto, 5);
    r.amamentacao = somarMeses(parto, 6);
    r.pedirProrrogacao = duracao === 180 ? somarMeses(parto, 1) : null;
    r.marcos = [];
    if (r.pedirProrrogacao) r.marcos.push({ data: r.pedirProrrogacao, nome: 'Último dia para pedir os 60 dias extras (Empresa Cidadã)' });
    r.marcos.push({ data: r.inicio, nome: 'Começo da licença' });
    r.marcos.push({ data: r.estabilidade, nome: 'Fim da estabilidade (5 meses após o parto)' });
    r.marcos.push({ data: r.amamentacao, nome: 'Fim dos dois intervalos para amamentar (bebê com 6 meses)' });
    r.marcos.push({ data: r.fim, nome: 'Último dia de licença' });
    r.marcos.push({ data: r.volta, nome: 'Volta ao trabalho' });
    r.marcos.sort(function (a, b) { return a.data - b.data; });
    if (duracao === 180) r.notas.push('Os 180 dias só valem se a empresa participa do Programa Empresa Cidadã.');
    if (r.estabilidade < r.volta) r.notas.push('Atenção: a estabilidade termina antes da sua volta. A convenção coletiva pode dar um prazo maior.');
    r.titulo = 'Você volta ao trabalho em ' + data(r.volta);
    r.resumo = 'Licença de ' + data(r.inicio) + ' a ' + data(r.fim) + '.';
    r.texto = ['Minha licença-maternidade (' + duracao + ' dias)'].concat(r.marcos.map(function (m) { return data(m.data) + ': ' + m.nome; }))
      .concat(['Conta feita em jornadabrasil.com.br/salario-maternidade/']).join('\n');
    return r;
  }

  // arquivo de agenda (.ics) com os marcos da licença
  function agenda(r) {
    var l = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Jornada Brasil//Licenca//PT-BR'];
    r.marcos.forEach(function (m, i) {
      var d = iso(m.data).replace(/-/g, '');
      l.push('BEGIN:VEVENT', 'UID:' + d + '-' + i + '@jornadabrasil.com.br', 'DTSTAMP:' + d + 'T000000Z',
        'DTSTART;VALUE=DATE:' + d, 'DTEND;VALUE=DATE:' + iso(somarDias(m.data, 1)).replace(/-/g, ''),
        'SUMMARY:' + m.nome.replace(/([,;])/g, '\\$1'), 'END:VEVENT');
    });
    l.push('END:VCALENDAR');
    return l.join('\r\n') + '\r\n';
  }

  /* ---------------- 2. Seguro-desemprego ----------------
     Lei 7.998/1990, arts. 3º, 4º e 6º (redação da Lei 13.134/2015);
     Lei 8.213/1991, art. 124, parágrafo único (acúmulo com benefícios);
     LC 150/2015, arts. 26 a 30 (empregado doméstico). */
  var MOTIVOS_SEM_DIREITO = {
    pedido: 'Quem pede demissão não recebe o seguro-desemprego.',
    acordo: 'A saída por acordo (CLT, art. 484-A) não dá direito ao seguro-desemprego.',
    justa_causa: 'A dispensa por justa causa não dá direito ao seguro-desemprego.',
    fim_contrato: 'O fim de um contrato na data combinada não é dispensa sem justa causa.',
  };
  var MINIMO = { 1: { meses: 12, janela: 18 }, 2: { meses: 9, janela: 12 }, 3: { meses: 6, janela: 6 } };

  function seguro(e, hoje) {
    function nao(motivo) { return { temDireito: false, titulo: 'Pelo que você informou, não há direito', resumo: motivo, notas: [] }; }
    if (MOTIVOS_SEM_DIREITO[e.motivo]) return nao(MOTIVOS_SEM_DIREITO[e.motivo]);
    if (e.beneficio) return nao('Quem recebe benefício continuado do INSS não acumula com o seguro (a exceção são pensão por morte e auxílio-acidente).');
    if (e.renda) return nao('Quem tem renda própria suficiente para o sustento da família não tem direito.');
    var saida = lerData(e.saida);
    if (!saida) return { vazio: true, aviso: 'Informe a data da demissão.' };
    var domestico = e.categoria === 'domestico';
    var sol = Math.min(3, Math.max(1, Math.round(+e.solicitacao) || 1));
    var janela = Math.round(numero(e.meses));
    var r = { temDireito: true, domestico: domestico, notas: [] };

    if (domestico) {
      if (!String(e.meses || '').trim()) return { vazio: true, aviso: 'Informe quantos meses trabalhou como doméstico nos últimos 24.' };
      if (janela < 15) return nao('O empregado doméstico precisa de pelo menos 15 meses nos últimos 24.');
      r.parcelas = 3;
      r.notas.push('Para o empregado doméstico são até 3 parcelas de um salário mínimo (R$ 1.621,00 em 2026).');
    } else {
      if (!String(e.meses || '').trim()) return { vazio: true, aviso: 'Informe os meses trabalhados.' };
      var regra = MINIMO[sol];
      if (janela < regra.meses) {
        return nao(sol === 3 ? 'A partir do terceiro pedido é preciso ter trabalhado em cada um dos 6 meses anteriores à demissão.'
          : 'No ' + (sol === 1 ? 'primeiro' : 'segundo') + ' pedido é preciso ter trabalhado pelo menos ' + regra.meses + ' dos últimos ' + regra.janela + ' meses.');
      }
      var total = Math.max(Math.round(numero(e.meses36)), Math.min(janela, regra.janela));
      r.parcelas = total >= 24 ? 5 : total >= 12 ? 4 : 3;
      r.mesesContados = total;
      if (!String(e.meses36 || '').trim()) r.notas.push('Preencha os meses dos últimos 36 para o número de parcelas ficar certo.');
    }

    r.inicio = somarDias(saida, 7);
    r.fim = somarDias(saida, domestico ? 90 : 120);
    var agora = lerData(hoje);
    if (agora && agora > r.fim) r.situacao = 'passou';
    else if (agora && agora >= r.inicio) { r.situacao = 'aberto'; r.restam = dias(agora, r.fim); }
    else r.situacao = 'antes';
    if (saida.getUTCFullYear() >= 2027) r.notas.push('A tabela de valores muda em janeiro: confirme o valor de 2027.');
    r.titulo = 'Você tem direito a até ' + r.parcelas + ' parcelas';
    r.resumo = r.situacao === 'passou'
      ? 'Mas, pela data informada, o prazo terminou em ' + data(r.fim) + '. Confirme no atendimento do Ministério do Trabalho.'
      : r.situacao === 'aberto'
        ? 'O prazo está aberto: peça até ' + data(r.fim) + (r.restam === 0 ? ' (hoje).' : ' (faltam ' + r.restam + ' dias).')
        : 'Peça entre ' + data(r.inicio) + ' e ' + data(r.fim) + '.';
    r.marcos = [{ data: r.inicio, nome: 'Primeiro dia para pedir' }, { data: r.fim, nome: 'Último dia para pedir' }];
    r.texto = ['Seguro-desemprego', 'Demissão em ' + data(saida), 'Parcelas: até ' + r.parcelas,
      'Pedir de ' + data(r.inicio) + ' a ' + data(r.fim), 'Onde: app Carteira de Trabalho Digital ou gov.br',
      'Conta feita em jornadabrasil.com.br/seguro-desemprego/'].join('\n');
    return r;
  }

  /* ---------------- 3. Preciso declarar o IR? ----------------
     Limites da declaração de 2026 (rendimentos de 2025), usados como
     referência até a Receita publicar as regras de 2027. */
  var IR = { tributaveis: 35584, isentos: 200000, rural: 177920, bens: 800000, bolsa: 40000 };

  function declarar(e) {
    var v = {};
    Object.keys(IR).forEach(function (k) { v[k] = numero(e[k]); });
    var algum = Object.keys(IR).some(function (k) { return String(e[k] || '').trim(); }) || e.ganho || e.outras || e.retido;
    if (!algum) return { vazio: true, aviso: 'Preencha o que se aplica a você. O que não tiver, deixe em branco.' };
    var nomes = {
      tributaveis: 'rendimentos tributáveis acima de ', isentos: 'rendimentos isentos ou tributados só na fonte acima de ',
      rural: 'receita de atividade rural acima de ', bens: 'bens e direitos acima de ', bolsa: 'vendas em bolsa acima de ',
    };
    var motivos = Object.keys(IR).filter(function (k) { return v[k] > IR[k]; }).map(function (k) { return nomes[k] + brl(IR[k]); });
    if (e.ganho) motivos.push('ganho de capital sujeito a imposto na venda de bens');
    if (e.outras) motivos.push('outra situação da lista oficial (confira os detalhes)');
    var r = { obrigado: motivos.length > 0, motivos: motivos, notas: [] };
    if (r.obrigado) {
      r.titulo = 'Pela regra de 2026, você precisaria declarar';
      r.resumo = 'Motivo: ' + motivos.join('; ') + '.';
    } else {
      r.titulo = 'Pela regra de 2026, você não seria obrigado';
      r.resumo = e.retido ? 'Mas teve imposto retido: declarar pode devolver dinheiro (restituição).' : 'Nenhum dos limites foi ultrapassado pelo que você informou.';
      if (v.tributaveis > IR.tributaveis * 0.9) r.notas.push('Você está perto do limite de rendimentos. Espere o número oficial de 2027.');
    }
    r.documentos = ['Informe de rendimentos de cada empresa e do INSS', 'Informe de rendimentos de bancos e corretoras'];
    if (r.obrigado || e.retido) r.documentos.push('Recibos e notas de saúde e de educação, com CPF ou CNPJ de quem recebeu', 'CPF dos dependentes');
    if (v.bens > 0 || e.ganho) r.documentos.push('Documentos de compra e venda de imóveis e veículos');
    if (v.bolsa > 0) r.documentos.push('Notas de corretagem e comprovantes de imposto pago em bolsa');
    if (v.rural > 0) r.documentos.push('Livro-caixa e notas da atividade rural');
    r.notas.push('A regra oficial de 2027 (rendimentos de 2026) ainda não foi publicada: os limites podem mudar.');
    r.texto = [r.titulo, r.resumo, '', 'Documentos para separar:'].concat(r.documentos.map(function (d) { return '- ' + d; }))
      .concat(['Conferido em jornadabrasil.com.br']).join('\n');
    return r;
  }

  /* ---------------- Resultado em HTML (só textos fixos, datas e números) ---------------- */
  function html(r) {
    if (r.vazio) return '<p class="dec-vazio">' + r.aviso + '</p>';
    var ruim = r.temDireito === false || r.situacao === 'passou';
    var h = ['<div class="dec-veredito' + (ruim ? ' dec-nao' : '') + '"><strong>' + r.titulo + '</strong><span>' + r.resumo + '</span></div>'];
    if (r.marcos) {
      h.push('<ul class="dec-marcos">');
      r.marcos.forEach(function (m) { h.push('<li><strong>' + data(m.data) + '</strong><span>' + m.nome + '</span></li>'); });
      h.push('</ul>');
    }
    if (r.documentos) {
      h.push('<p class="dec-sub">Documentos para separar:</p><ul class="dec-docs">');
      r.documentos.forEach(function (d) { h.push('<li>' + d + '</li>'); });
      h.push('</ul>');
    }
    r.notas.forEach(function (n) { h.push('<p class="dec-nota">' + n + '</p>'); });
    return h.join('');
  }

  return { licenca: licenca, agenda: agenda, seguro: seguro, declarar: declarar, html: html, LIMITES_IR: IR };
});
