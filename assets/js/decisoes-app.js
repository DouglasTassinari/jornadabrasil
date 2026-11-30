/* ============================================================
   Jornada Brasil — tela das ferramentas de decisão (window.JBDecisoes).
   Cada <form data-decisao="licenca|seguro|declarar"> mostra o resultado
   no elemento seguinte .dec-saida. Nada do que é digitado é enviado.
   ============================================================ */
(function () {
  'use strict';
  var M = window.JBDecisoes;
  if (!M) return;

  function track(nome, params) {
    try { if (typeof window.gtag === 'function') window.gtag('event', nome, params || {}); } catch (e) { /* sem analytics */ }
  }

  function hojeBrasilia() {
    try { return new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' }); }
    catch (e) { var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  }

  function ler(form) {
    var v = {};
    Array.prototype.forEach.call(form.elements, function (el) {
      if (el.name) v[el.name] = el.type === 'checkbox' ? el.checked : el.value;
    });
    return v;
  }

  function iniciar(form) {
    var tipo = form.getAttribute('data-decisao');
    var caixa = form.parentNode;
    var saida = caixa.querySelector('.dec-saida');
    var acoes = caixa.querySelector('.dec-acoes');
    var retorno = caixa.querySelector('.dec-feedback');
    var atual = null, calculou = false;

    function atualizar(peloUsuario) {
      var v = ler(form);
      // campos que só fazem sentido em algumas escolhas
      Array.prototype.forEach.call(form.querySelectorAll('[data-quando]'), function (bloco) {
        var par = bloco.getAttribute('data-quando').split('=');
        bloco.hidden = v[par[0]] !== par[1];
      });
      var rotulo = form.querySelector('[data-rotulo-meses]');
      if (rotulo) {
        rotulo.textContent = v.categoria === 'domestico' ? 'Meses trabalhados nos últimos 24'
          : v.solicitacao === '1' ? 'Meses trabalhados nos últimos 18'
            : v.solicitacao === '2' ? 'Meses trabalhados nos últimos 12' : 'Meses seguidos antes da demissão (de 6)';
      }
      atual = M[tipo](v, hojeBrasilia());
      saida.innerHTML = M.html(atual);
      acoes.hidden = !atual.texto;
      retorno.textContent = '';
      if (peloUsuario && !atual.vazio && !calculou) { calculou = true; track('decisao_' + tipo); }
    }

    function copiar() {
      function ok() { retorno.textContent = 'Resultado copiado.'; track('decisao_copiar_' + tipo); }
      function manual() { window.prompt('Copie o resultado:', atual.texto.replace(/\n/g, ' | ')); }
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(atual.texto).then(ok, manual);
      else manual();
    }

    function baixarAgenda() {
      var link = document.createElement('a');
      link.href = URL.createObjectURL(new Blob([M.agenda(atual)], { type: 'text/calendar;charset=utf-8' }));
      link.download = 'licenca-maternidade.ics';
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(function () { URL.revokeObjectURL(link.href); }, 1000);
      track('decisao_agenda');
    }

    form.addEventListener('input', function () { atualizar(true); });
    form.addEventListener('change', function () { atualizar(true); });
    form.addEventListener('submit', function (ev) { ev.preventDefault(); atualizar(true); });
    caixa.querySelector('[data-acao="copiar"]').addEventListener('click', copiar);
    var ics = caixa.querySelector('[data-acao="agenda"]');
    if (ics) ics.addEventListener('click', baixarAgenda);
    atualizar(false);
  }

  Array.prototype.forEach.call(document.querySelectorAll('form[data-decisao]'), iniciar);
})();
