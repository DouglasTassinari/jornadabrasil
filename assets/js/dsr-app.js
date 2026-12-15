/* ============================================================
   Jornada Brasil — tela da calculadora de DSR (usa window.JBDsr).
   - abre no mês do holerite mais recente (data de Brasília);
   - aceita ?m=11&a=2026 para abrir num mês;
   - nada é enviado: a conta roda no aparelho e os valores não vão
     para a medição de acessos.
   ============================================================ */
(function () {
  'use strict';
  var D = window.JBDsr;
  var form = document.getElementById('dsr-form');
  var saida = document.getElementById('dsr-resultado');
  if (!D || !form || !saida) return;

  var URL_PAGINA = 'https://jornadabrasil.com.br/calculadora-dsr/';
  var caixaRh = document.getElementById('dsr-rh');
  var textoRh = document.getElementById('dsr-rh-texto');
  var feedback = document.getElementById('dsr-feedback');
  var calculou = false, divisorEscolhido = false;

  function track(nome, params) {
    try { if (typeof window.gtag === 'function') window.gtag('event', nome, params || {}); } catch (e) { /* sem analytics */ }
  }

  function hojeBrasilia() {
    try { return new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' }); }
    catch (e) { var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  }

  // Do dia 25 em diante já existe o holerite do mês corrente; antes, o do anterior
  function mesDoHolerite() {
    var h = hojeBrasilia(), ano = +h.slice(0, 4), mes = +h.slice(5, 7);
    if (+h.slice(8, 10) < 25) { mes--; if (mes < 1) { mes = 12; ano--; } }
    return { ano: ano, mes: mes };
  }

  function garantirAno(ano) {
    var sel = form.elements.ano;
    var existe = Array.prototype.some.call(sel.options, function (o) { return +o.value === ano; });
    if (!existe) {
      var op = document.createElement('option');
      op.value = String(ano); op.textContent = String(ano);
      sel.appendChild(op);
    }
  }

  function ler() {
    var el = form.elements;
    return {
      ano: +el.ano.value, mes: +el.mes.value, modo: el.modo.value,
      salario: el.salario.value, divisor: el.divisor.value,
      h1: el.h1.value, p1: el.p1.value, h2: el.h2.value, p2: el.p2.value,
      valorVariavel: el.variavel.value,
      periodo: el.periodo.value,
      feriados: el.feriados.value, sabadoDescanso: el.sabado.checked,
      pagoExtra: el.pagoextra.value, pagoDsr: el.pagodsr.value,
    };
  }

  function atualizar(peloUsuario) {
    var e = ler();
    var nova = D.regraNova(e.ano, e.mes, e.periodo);
    document.getElementById('dsr-campo-periodo').hidden = !(e.ano === 2026 && e.mes === 12);
    // na conta nova (1/6), feriados e sábado não entram
    Array.prototype.forEach.call(form.querySelectorAll('[data-conta-antiga]'), function (b) { b.hidden = nova; });
    // jornada de 42 horas a partir de 16/12/2026: o divisor usual passa a 210 (200 em 2028)
    if (!divisorEscolhido) {
      form.elements.divisor.value = e.ano >= 2028 ? '200' : nova ? '210' : '220';
      e.divisor = form.elements.divisor.value;
    }
    Array.prototype.forEach.call(form.querySelectorAll('[data-modo]'), function (bloco) {
      bloco.hidden = bloco.getAttribute('data-modo') !== e.modo;
    });
    var r = D.calcular(e);
    saida.innerHTML = D.resultadoHTML(r);
    var msg = r.vazio ? '' : D.mensagemRh(r);
    caixaRh.hidden = !msg;
    textoRh.value = msg;
    feedback.textContent = '';
    if (peloUsuario && !r.vazio && !calculou) {
      calculou = true;
      track('dsr_calculo', { modo: r.modo, conferiu: r.conferencia ? r.conferencia.situacao : 'nao' });
    }
  }

  function copiar() {
    function ok() { feedback.textContent = 'Mensagem copiada.'; track('dsr_copiar_mensagem'); }
    function manual() {
      textoRh.focus(); textoRh.select();
      try { if (document.execCommand('copy')) return ok(); } catch (e) { /* segue para o aviso */ }
      feedback.textContent = 'Selecione o texto e copie.';
    }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(textoRh.value).then(ok, manual);
    else manual();
  }

  function iniciar() {
    var p = null;
    try { p = new URLSearchParams(window.location.search); } catch (e) { /* navegador antigo */ }
    var alvo = mesDoHolerite();
    var m = p && +p.get('m'), a = p && +p.get('a');
    if (m >= 1 && m <= 12) alvo.mes = m;
    if (a > 2000 && a < 2100) alvo.ano = a;
    garantirAno(alvo.ano);
    form.elements.mes.value = String(alvo.mes);
    form.elements.ano.value = String(alvo.ano);
    atualizar(false);

    form.addEventListener('input', function (ev) {
      if (ev.target.name === 'divisor') divisorEscolhido = true;
      atualizar(true);
    });
    form.addEventListener('change', function (ev) {
      if (ev.target.name === 'divisor') divisorEscolhido = true;
      atualizar(true);
    });
    form.addEventListener('submit', function (ev) { ev.preventDefault(); atualizar(true); });
    document.getElementById('dsr-copiar').addEventListener('click', copiar);
    var wa = document.getElementById('dsr-wa');
    if (wa) wa.href = 'https://wa.me/?text=' + encodeURIComponent('Dá para conferir se a hora extra e o DSR vieram certos no holerite: ' + URL_PAGINA + '?utm_source=whatsapp&utm_medium=compartilhamento&utm_campaign=dsr');
  }

  iniciar();
})();
