/* Jornada Brasil — barra de pesquisa de calculadoras (home e /calculadoras/).
   A busca roda no navegador; o texto digitado não é enviado a lugar nenhum.
   Calculadora nova no catálogo: acrescente uma linha em CALCULADORAS
   (o teste tools/tests/calc-search.test.cjs cobra isso). */
(function () {
  'use strict';

  // [nome, endereço, resumo, termos que as pessoas digitam]
  var CALCULADORAS = [
    ['Salário Líquido', '/salario-liquido/', 'Holerite com INSS, IRRF e descontos', 'liquido bruto holerite contracheque inss irrf desconto vale transporte insalubridade'],
    ['Rescisão', '/rescisao/', 'Verbas rescisórias por motivo da saída', 'demissao demitido acerto aviso previo multa fgts saida mandado embora'],
    ['Férias', '/ferias/', 'Férias com 1/3 e venda de dias', 'terco abono pecuniario vender descanso'],
    ['13º Salário', '/decimo-terceiro/', 'Proporcional e as duas parcelas', 'decimo terceiro 13 13o gratificacao natalina parcela'],
    ['Horas Extras', '/horas-extras/', 'Adicional de 50%, 100% e DSR', 'hora extra 50 100 banco de horas jornada'],
    ['DSR e conferência do holerite', '/calculadora-dsr/', 'Confira a hora extra e o DSR pagos', 'dsr descanso semanal remunerado reflexo holerite hora extra'],
    ['Adicional Noturno', '/adicional-noturno/', 'Hora noturna reduzida e 20%', 'noite noturna madrugada turno'],
    ['Seguro-Desemprego', '/seguro-desemprego/', 'Direito, valor e número de parcelas', 'desempregado demitido parcelas codefat'],
    ['Auxílio-Doença', '/auxilio-doenca/', 'Benefício do INSS por incapacidade', 'beneficio incapacidade afastamento atestado b31 inss'],
    ['Licença e Salário-Maternidade', '/salario-maternidade/', 'Datas e salário de 120 ou 180 dias', 'gravidez gestante bebe mae licenca maternidade'],
    ['Imposto de Renda (declaração)', '/imposto-de-renda/', 'Quanto você paga ou restitui', 'ir irpf irrf restituicao declaracao leao simulador'],
    ['Imposto de Renda no salário', '/imposto-de-renda-salario/', 'Desconto no mês, nas férias e no 13º', 'ir irpf irrf desconto isencao 5000 restituicao'],
    ['PJ vs CLT', '/pj-vs-clt/', 'Compare as duas formas de contratação', 'pessoa juridica mei simples nacional lucro presumido comparar contrato'],
    ['Comparar Propostas de Emprego', '/comparar-propostas/', 'Líquido, benefícios e valor por hora', 'proposta oferta vaga trocar de emprego beneficios'],
    ['Escala 6x1 para 5x2', '/calculadora-escala-6x1/', 'Quantos dias de folga você ganha', '6x1 5x2 fim da escala folga jornada 40 44 42 horas'],
    ['Quinto Dia Útil', '/quinto-dia-util/', 'Quando cai o salário em cada mês', '5 dia util data pagamento salario quando cai calendario feriado'],
    ['Guia de Demissão', '/guia-demissao/', 'Checklist de direitos e prazos', 'demitido pedido de demissao justa causa documentos prazos checklist'],
    ['Planejador Financeiro', '/planejador-financeiro/', 'Orçamento, dívidas e reserva', 'orcamento divida reserva de emergencia 50 30 20 dinheiro'],
    ['Calcular Preço', '/calcular-preco/', 'Quanto cobrar pelo seu serviço', 'quanto cobrar precificar autonomo freelancer prestador orcamento mei servico'],
    ['Meu Lucro', '/meu-lucro/', 'Lucro real do motorista de app', 'uber 99 motorista aplicativo combustivel gasolina ganhos corrida']
  ];

  // Palavras que não ajudam a escolher uma calculadora.
  var IGNORAR = {};
  'a o e de da do das dos em no na para por com meu minha calcular calculadora calculo quanto qual simulador simular'
    .split(' ').forEach(function (p) { IGNORAR[p] = true; });

  function normalizar(texto) {
    return String(texto).toLowerCase()
      .normalize('NFD').replace(/[̀-ͯ]/g, '')
      .replace(/[^a-z0-9]+/g, ' ').trim();
  }

  var INDICE = CALCULADORAS.map(function (c) {
    return {
      nome: c[0], url: c[1], resumo: c[2],
      noNome: normalizar(c[0]).split(' '),
      todas: normalizar(c[0] + ' ' + c[2] + ' ' + c[3]).split(' ')
    };
  });

  // 3 = palavra inteira, 2 = começo da palavra, 0 = não achou.
  // Termos de 1 ou 2 letras ("ir", "pj") só valem como começo se forem o que
  // a pessoa ainda está digitando e não existirem como palavra inteira.
  function nota(termo, palavras, aceitaComeco) {
    var melhor = 0;
    for (var i = 0; i < palavras.length; i++) {
      if (palavras[i] === termo) return 3;
      if (aceitaComeco && palavras[i].indexOf(termo) === 0) melhor = 2;
    }
    return melhor;
  }

  function buscar(consulta) {
    var termos = normalizar(consulta).split(' ').filter(Boolean);
    if (!termos.length) return [];
    var uteis = termos.filter(function (t, i) {
      // a última palavra pode estar pela metade ("de" de "decimo")
      return !IGNORAR[t] || (termos.length === 1 && i === 0);
    });
    if (!uteis.length) return INDICE.slice();

    var comecos = uteis.map(function (t) {
      return t.length > 2 || !INDICE.some(function (c) { return c.todas.indexOf(t) !== -1; });
    });

    return INDICE.map(function (c, ordem) {
      var pontos = 0;
      for (var i = 0; i < uteis.length; i++) {
        var geral = nota(uteis[i], c.todas, comecos[i]);
        if (!geral) return null;
        pontos += geral + nota(uteis[i], c.noNome, comecos[i]) * 3;
      }
      return { item: c, pontos: pontos, ordem: ordem };
    }).filter(Boolean)
      .sort(function (a, b) { return b.pontos - a.pontos || a.ordem - b.ordem; })
      .map(function (r) { return r.item; });
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { buscar: buscar, calculadoras: CALCULADORAS };
  }
  if (typeof document === 'undefined') return;

  var MAXIMO = 8;

  function criar(tag, classe, texto) {
    var el = document.createElement(tag);
    if (classe) el.className = classe;
    if (texto) el.textContent = texto;
    return el;
  }

  function iniciar(form, numero) {
    var input = form.querySelector('input[type="search"]');
    if (!input) return;

    var painel = criar('div', 'calc-search-panel');
    var lista = criar('ul', 'calc-search-list');
    var vazio = criar('p', 'calc-search-empty');
    var status = criar('span', 'calc-search-status');
    var idLista = 'calc-search-list-' + numero;
    var resultados = [];
    var ativo = -1;

    lista.id = idLista;
    lista.setAttribute('role', 'listbox');
    lista.setAttribute('aria-label', 'Calculadoras encontradas');
    status.setAttribute('role', 'status');

    vazio.appendChild(document.createTextNode('Nenhuma calculadora encontrada. '));
    var todas = criar('a', '', 'Ver todas as calculadoras');
    todas.href = '/calculadoras/';
    // na própria página do catálogo, basta fechar o painel
    todas.addEventListener('click', function (e) {
      if (location.pathname === '/calculadoras/') { e.preventDefault(); input.value = ''; fechar(); }
    });
    vazio.appendChild(todas);

    painel.hidden = true;
    painel.appendChild(lista);
    painel.appendChild(vazio);
    form.appendChild(painel);
    form.appendChild(status);

    input.setAttribute('role', 'combobox');
    input.setAttribute('aria-autocomplete', 'list');
    input.setAttribute('aria-expanded', 'false');
    input.setAttribute('aria-controls', idLista);

    function registrar(url) {
      if (typeof window.gtag === 'function') window.gtag('event', 'journey_click', { from: 'busca', to: url });
    }

    function marcar(i) {
      ativo = i;
      Array.prototype.forEach.call(lista.children, function (li, n) {
        li.setAttribute('aria-selected', n === i ? 'true' : 'false');
      });
      if (i >= 0 && lista.children[i]) {
        input.setAttribute('aria-activedescendant', lista.children[i].id);
        lista.children[i].scrollIntoView({ block: 'nearest' });
      } else {
        input.removeAttribute('aria-activedescendant');
      }
    }

    function fechar() {
      painel.hidden = true;
      input.setAttribute('aria-expanded', 'false');
      status.textContent = '';
      marcar(-1);
    }

    function mostrar() {
      if (!normalizar(input.value)) { resultados = []; fechar(); return; }
      resultados = buscar(input.value).slice(0, MAXIMO);
      lista.textContent = '';
      resultados.forEach(function (c, i) {
        var li = criar('li');
        li.id = idLista + '-' + i;
        li.setAttribute('role', 'option');
        var a = criar('a', 'calc-search-item');
        a.href = c.url;
        a.tabIndex = -1;
        a.appendChild(criar('strong', '', c.nome));
        a.appendChild(criar('span', '', c.resumo));
        a.addEventListener('click', function () { registrar(c.url); });
        li.appendChild(a);
        li.addEventListener('mousemove', function () { if (ativo !== i) marcar(i); });
        lista.appendChild(li);
      });
      lista.hidden = !resultados.length;
      vazio.hidden = !!resultados.length;
      painel.hidden = false;
      input.setAttribute('aria-expanded', resultados.length ? 'true' : 'false');
      status.textContent = resultados.length
        ? resultados.length + (resultados.length === 1 ? ' calculadora encontrada' : ' calculadoras encontradas')
        : 'Nenhuma calculadora encontrada';
      marcar(resultados.length ? 0 : -1);
    }

    input.addEventListener('input', mostrar);
    input.addEventListener('focus', mostrar);

    input.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        if (!painel.hidden) { e.preventDefault(); fechar(); }
        return;
      }
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      e.preventDefault();
      if (painel.hidden) { mostrar(); return; }
      if (!resultados.length) return;
      var passo = e.key === 'ArrowDown' ? 1 : -1;
      marcar((ativo + passo + resultados.length) % resultados.length);
    });

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (painel.hidden) mostrar();
      var escolhido = resultados[ativo >= 0 ? ativo : 0];
      if (!escolhido) return;
      registrar(escolhido.url);
      window.location.href = escolhido.url;
    });

    form.addEventListener('focusout', function (e) {
      if (!form.contains(e.relatedTarget)) fechar();
    });
    // mantém o foco no campo ao clicar num resultado (o Safari não foca links)
    painel.addEventListener('mousedown', function (e) { e.preventDefault(); });
    document.addEventListener('click', function (e) {
      if (!form.contains(e.target)) fechar();
    });

    // /?s=ferias e /calculadoras/?s=ferias já abrem com a busca feita
    var inicial = new URLSearchParams(window.location.search).get('s');
    if (inicial) {
      input.value = inicial.slice(0, 80);
      mostrar();
    }
  }

  Array.prototype.forEach.call(document.querySelectorAll('form[data-calc-search]'), iniciar);
})();
