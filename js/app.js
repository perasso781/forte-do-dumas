import CONFIG from '../config.js';
import { criarApi, totalLinha, PAGAMENTOS } from './dados.js';

// ================================================================ utilidades
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];

// HTML seguro: tudo que entra em ${} é escapado, exceto o que já é html`` ou cru().
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
class Seguro { constructor(s) { this.s = s; } toString() { return this.s; } }
const cru = s => new Seguro(s);
const esc = v => v == null || v === false ? '' : v instanceof Seguro ? v.s
  : Array.isArray(v) ? v.map(esc).join('') : String(v).replace(/[&<>"']/g, c => ESC[c]);
function html(partes, ...vals) { let s = partes[0]; vals.forEach((v, i) => { s += esc(v) + partes[i + 1]; }); return new Seguro(s); }
const pintar = (el, conteudo) => { if (el) el.innerHTML = esc(conteudo); };

const fmtR = c => (Number(c || 0) / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const fmtRCurto = c => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', notation: 'compact', maximumFractionDigits: 1 });
const fmtQ = q => Number(q).toLocaleString('pt-BR', { maximumFractionDigits: 3 });
const plural = (n, um, varios) => `${n.toLocaleString('pt-BR')} ${n === 1 ? um : varios}`;
const norm = s => String(s || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
function lerNumero(s, dinheiro = false) {
  s = String(s ?? '').replace(/R\$|\s/g, '');
  if (!s) return NaN;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if (dinheiro && /^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  return /^\d*\.?\d+$/.test(s) ? Number(s) : NaN;
}
const lerCentavos = s => { const n = lerNumero(s, true); return Number.isFinite(n) ? Math.round(n * 100) : NaN; };
const paraCampo = c => (c / 100).toFixed(2).replace('.', ',');
const r3 = q => Math.round(q * 1000) / 1000;

const inicioDia = d => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const maisDias = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const chaveDia = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const dataDeCampo = s => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ''); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null; };
const fmtHora = iso => new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
const fmtDataHora = iso => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' });
const fmtDia = d => d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
const extenso = d => { const s = d.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }); return s[0].toUpperCase() + s.slice(1); };

const lerLocal = (k, padrao) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : padrao; } catch { return padrao; } };
const salvarLocal = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* sem armazenamento */ } };
const ehPC = () => matchMedia('(min-width: 900px)').matches;

function baixar(nome, conteudo, tipo) {
  const url = URL.createObjectURL(new Blob([conteudo], { type: tipo }));
  const a = Object.assign(document.createElement('a'), { href: url, download: nome });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
const celulaCsv = v => { const s = String(v ?? ''); return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
const csv = linhas => '﻿' + linhas.map(l => l.map(celulaCsv).join(';')).join('\r\n');
const decimal = n => String(Number(n)).replace('.', ',');

function linkWhats(telefone, texto) {
  let d = String(telefone || '').replace(/\D/g, '');
  if (d.length === 10 || d.length === 11) d = '55' + d;
  return `https://wa.me/${d.length >= 12 ? d : ''}?text=${encodeURIComponent(texto)}`;
}

// ================================================================ constantes
const NOME = CONFIG.nomeLoja || 'Minha loja';
const RAMO = CONFIG.ramo || '';
const NOME_COMPLETO = [NOME, RAMO].filter(Boolean).join(', ');
const NOMES_PAG = { dinheiro: 'Dinheiro', pix: 'Pix', debito: 'Débito', credito: 'Crédito', fiado: 'Fiado' };
const UNIDADES = [['un', 'unidade'], ['pç', 'peça'], ['saco', 'saco'], ['m', 'metro'], ['m²', 'm²'],
  ['m³', 'm³'], ['kg', 'quilo'], ['L', 'litro'], ['lata', 'lata'], ['galão', 'galão'], ['barra', 'barra'],
  ['rolo', 'rolo'], ['cx', 'caixa'], ['pct', 'pacote'], ['milheiro', 'milheiro'], ['par', 'par'], ['kit', 'kit']];
const PERIODOS = [['hoje', 'Hoje'], ['ontem', 'Ontem'], ['7d', 'Últimos 7 dias'], ['mes', 'Este mês'], ['mespassado', 'Mês passado'], ['datas', 'Escolher datas']];
const ABAS = ['inicio', 'vender', 'produtos', 'fiado', 'relatorios'];
const ICONE = nome => cru(`<svg viewBox="0 0 24 24" aria-hidden="true"><use href="#i-${nome}"/></svg>`);
const SETA = cru('<svg class="seta" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-seta"/></svg>');

// ================================================================ estado
let api;
const S = {
  usuario: null, aba: 'inicio', produtos: [], clientes: [],
  carrinho: lerLocal('carrinho', []), pag: 'dinheiro', clienteId: '', desconto: '', recebido: '', enviando: false,
  busca: '', filtroProd: '', soRepor: false, catVender: '', catProd: '', catConta: '', contados: 0, buscaCli: '', soDevendo: false,
  periodo: 'hoje', de: '', ate: '', relVendas: [], recibo: null,
};
const produto = id => S.produtos.find(p => p.id === Number(id));
const clienteDe = id => S.clientes.find(c => c.id === Number(id));
const precisaRepor = p => p.estoque <= p.estoque_minimo;
const categorias = () => [...new Set(S.produtos.map(p => p.categoria).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
// Filtro de categoria; se a categoria escolhida sumiu (foi renomeada), volta para "Todas".
function seletorCategoria(id, chave) {
  const cats = categorias();
  if (S[chave] && !cats.includes(S[chave])) S[chave] = '';
  return html`<select id="${id}" class="sel-cat" aria-label="Categoria">
    <option value="">Todas</option>${cats.map(c => html`<option value="${c}" ${S[chave] === c ? cru('selected') : ''}>${c}</option>`)}</select>`;
}
const naCategoria = (lista, cat) => cat ? lista.filter(p => p.categoria === cat) : lista;
const salvarCarrinho = () => salvarLocal('carrinho', S.carrinho);

async function recarregar() {
  const [ps, cs] = await Promise.all([api.produtos(), api.clientes()]);
  S.produtos = ps.map(p => ({ ...p, estoque: Number(p.estoque), estoque_minimo: Number(p.estoque_minimo) }));
  S.clientes = cs.map(c => ({ ...c, saldo: Number(c.saldo) }));
  S.carrinho = S.carrinho.filter(c => produto(c.id));
}

function etiquetaEstoque(p) {
  const txt = `${fmtQ(p.estoque)} ${p.unidade}`;
  if (p.estoque <= 0) return html`<span class="etiqueta zerado">Sem estoque</span>`;
  return html`<span class="etiqueta ${precisaRepor(p) ? 'baixo' : ''}">${txt}</span>`;
}

// ================================================================ avisos e janelas
function aviso(msg, tipo = 'ok') {
  const t = $('#aviso');
  t.textContent = msg; t.className = `aviso ${tipo} on`;
  clearTimeout(aviso.t); aviso.t = setTimeout(() => t.classList.remove('on'), tipo === 'erro' ? 6000 : 2600);
}
const janela = $('#janela');
// tipo "cheia": ocupa a tela inteira no celular; "pequena": sobe de baixo no celular
function abrir(conteudo, tipo = 'cheia', aoAbrir) {
  janela.className = `janela ${tipo}`;
  pintar(janela, conteudo);
  janela.returnValue = '';
  if (!janela.open) janela.showModal();
  aoAbrir?.(janela);
}
const fechar = () => { if (janela.open) janela.close(); };
janela.addEventListener('click', e => { if (e.target === janela) fechar(); });
const topoJanela = t => html`<header class="folha-topo"><h2>${t}</h2>
  <button type="button" class="icone-btn" data-act="fechar" aria-label="Fechar">${ICONE('x')}</button></header>`;

function confirmar(titulo, texto, rotulo, perigo = false) {
  return new Promise(ok => {
    abrir(html`<form method="dialog" class="folha">
      ${topoJanela(titulo)}
      <div class="folha-corpo"><p>${texto}</p></div>
      <footer class="folha-rodape"><button value="nao" class="btn sec">Voltar</button>
        <button value="sim" class="btn ${perigo ? 'perigo' : 'pri'}">${rotulo}</button></footer></form>`, 'pequena');
    janela.addEventListener('close', () => ok(janela.returnValue === 'sim'), { once: true });
  });
}
function erroCampo(form, nome, msg) { aviso(msg, 'erro'); form.elements[nome]?.focus(); }

// ================================================================ entrada e navegação
async function iniciar() {
  for (const e of $$('.nome-loja')) e.textContent = NOME;
  for (const e of $$('.ramo-loja')) e.textContent = RAMO;
  document.title = NOME;
  try { api = await criarApi(CONFIG); }
  catch (e) {
    console.error(e);
    $('#carregando p').textContent = 'Não foi possível abrir o sistema. Confira o arquivo config.js.';
    return;
  }
  $('#faixa-demo').hidden = api.modo !== 'demo';
  let s = null;
  try { s = await api.sessao(); } catch { /* sem sessão */ }
  $('#carregando').hidden = true;
  if (s) await entrar(s); else mostrarLogin();
}

function mostrarLogin(msg = '') {
  S.usuario = null;
  $('#app').hidden = true; $('#login').hidden = false;
  $('#erro-login').textContent = msg;
  $('#login [name=email]').focus();
}

async function entrar(s) {
  let acesso;
  try { acesso = await api.temAcesso(); } catch (e) { return mostrarLogin(e.message); }
  if (!acesso) {
    await api.sair();
    return mostrarLogin(`O e-mail ${s.email} ainda não tem acesso. Inclua-o na tabela "equipe" do Supabase.`);
  }
  S.usuario = s.email;
  $('#conta-email').textContent = api.modo === 'demo' ? 'Prévia' : s.email;
  $('#login').hidden = true; $('#app').hidden = false;
  try { await recarregar(); } catch (e) { aviso(e.message, 'erro'); }
  await irPara(abaDoHash());
}

const abaDoHash = () => { const a = location.hash.slice(1); return ABAS.includes(a) ? a : 'inicio'; };
window.addEventListener('hashchange', () => { if (S.usuario) irPara(abaDoHash(), true); });

async function irPara(aba, recarregarDados = false) {
  fecharVenda(true);
  S.aba = aba;
  for (const a of $$('.abas a')) {
    a.classList.toggle('ativa', a.dataset.aba === aba);
    if (a.dataset.aba === aba) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  }
  window.scrollTo(0, 0);
  if (recarregarDados) { try { await recarregar(); } catch (e) { aviso(e.message, 'erro'); } }
  await mostrar();
}

async function mostrar() {
  const t = $('#tela');
  t.classList.remove('com-barra');
  try { await TELAS[S.aba](t); }
  catch (e) {
    console.error(e);
    pintar(t, html`<div class="vazio"><p>${e.message}</p><button class="btn sec" data-act="tentar">Tentar de novo</button></div>`);
  }
}

async function atualizarSozinho() {
  if (!S.usuario || janela.open || S.enviando || $('.painel-venda.aberto')) return;
  if (document.activeElement?.matches('input, select')) return;
  try { await recarregar(); await mostrar(); } catch { /* tenta na próxima */ }
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') atualizarSozinho(); });
setInterval(() => { if (document.visibilityState === 'visible' && S.aba === 'inicio') atualizarSozinho(); }, 60000);

// ================================================================ contas
function resumir(vendas) {
  const r = { total: 0, n: 0, desconto: 0, lucro: 0, semCusto: 0, comCusto: 0, porPag: {}, porDia: {}, porVend: {}, prods: new Map() };
  for (const v of vendas) {
    if (v.cancelada) continue;
    r.total += v.total; r.n++; r.desconto += v.desconto;
    r.porPag[v.pagamento] = (r.porPag[v.pagamento] || 0) + v.total;
    const d = (r.porDia[chaveDia(new Date(v.criado_em))] ??= { total: 0, n: 0 }); d.total += v.total; d.n++;
    const vd = (r.porVend[v.vendedor || 'sem nome'] ??= { total: 0, n: 0 }); vd.total += v.total; vd.n++;
    r.lucro -= v.desconto;
    for (const i of v.venda_itens) {
      const q = Number(i.qtd);
      // o lucro só conta o que tem preço de custo cadastrado
      if (i.custo) { r.lucro += i.total - totalLinha(q, i.custo); r.comCusto++; } else r.semCusto++;
      const t = r.prods.get(i.produto_id) ?? { nome: i.nome, unidade: i.unidade, qtd: 0, total: 0 };
      t.qtd = r3(t.qtd + q); t.total += i.total;
      r.prods.set(i.produto_id, t);
    }
  }
  r.ticket = r.n ? Math.round(r.total / r.n) : 0;
  return r;
}

function barrasPagamento(r) {
  const itens = PAGAMENTOS.map(p => [p, r.porPag[p] || 0]).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
  if (!itens.length) return html`<p class="vazio">Nenhuma venda ainda.</p>`;
  const max = itens[0][1];
  return html`<div class="barras">${itens.map(([p, v]) => html`
    <div class="barra-linha"><span>${NOMES_PAG[p]}</span>
      <span class="trilho"><span class="preenche" style="width:${(v / max * 100).toFixed(1)}%"></span></span>
      <span class="val">${fmtR(v)}<small>${Math.round(v / r.total * 100)}%</small></span></div>`)}</div>`;
}

function linhaVenda(v, comData = false) {
  const cliente = v.clientes?.nome ? `, ${v.clientes.nome}` : '';
  return html`<button class="linha" data-act="ver-venda" data-id="${v.id}">
    <span class="meio"><b class="${v.cancelada ? 'riscado' : ''}">${fmtR(v.total)}</b>
      <small>${comData ? fmtDataHora(v.criado_em) : fmtHora(v.criado_em)}, ${NOMES_PAG[v.pagamento]}${cliente}</small></span>
    <span class="fim">${v.cancelada ? html`<span class="etiqueta cancelada">Cancelada</span>` : html`<small>${plural(v.venda_itens.length, 'item', 'itens')}</small>`}</span>
    ${SETA}</button>`;
}

const notaCusto = r => r.semCusto
  ? html`<p class="nota">O lucro só conta produtos com preço de custo cadastrado; ficaram de fora ${plural(r.semCusto, 'item vendido', 'itens vendidos')}.</p>` : '';
const lucroTexto = r => r.comCusto ? fmtR(r.lucro) : (r.semCusto ? '—' : fmtR(0));

// ================================================================ tela: início
async function telaInicio(t) {
  const hoje = inicioDia(new Date());
  const vendas = await api.vendasPeriodo(hoje, maisDias(hoje, 1));
  const r = resumir(vendas);
  const repor = S.produtos.filter(precisaRepor).sort((a, b) => a.estoque - b.estoque);
  const devendo = S.clientes.filter(c => c.saldo > 0);
  const aReceber = devendo.reduce((a, c) => a + c.saldo, 0);
  pintar(t, html`
    <header class="cabeca">
      <div><h1>Hoje</h1><p class="sub">${extenso(hoje)}</p></div>
      <a class="btn pri" href="#vender">Nova venda</a>
    </header>
    <div class="duas">
      <div class="pilha">
        <section class="cartao resumo-valor">
          <span class="rotulo">Vendido hoje</span>
          <strong class="valor">${fmtR(r.total)}</strong>
          <dl class="infos em-colunas">
            <div><dt>Vendas</dt><dd>${r.n}</dd></div>
            <div><dt>Ticket médio</dt><dd>${fmtR(r.ticket)}</dd></div>
            <div><dt>Lucro estimado</dt><dd>${lucroTexto(r)}</dd></div>
          </dl>
          ${notaCusto(r)}
        </section>
        <section class="cartao"><h2>Formas de pagamento</h2>${barrasPagamento(r)}</section>
        <section class="cartao lista-cartao">
          <h2>Vendas de hoje</h2>
          ${vendas.length ? html`<div class="lista">${[...vendas].reverse().slice(0, 30).map(v => linhaVenda(v))}</div>`
            : html`<p class="vazio">Nenhuma venda hoje ainda.</p>`}
        </section>
      </div>
      <div class="pilha">
        <section class="cartao lista-cartao">
          <h2>Para repor ${repor.length ? html`<a href="#produtos" data-act="ver-repor">Ver todos</a>` : ''}</h2>
          ${repor.length ? html`<div class="lista">${repor.slice(0, 5).map(p => html`
            <div class="linha"><span class="meio"><b>${p.nome}</b><small>Mínimo: ${fmtQ(p.estoque_minimo)} ${p.unidade}</small></span>
              <span class="fim">${etiquetaEstoque(p)}</span></div>`)}</div>`
            : html`<p class="vazio">Nada abaixo do mínimo.</p>`}
        </section>
        <a class="cartao atalho" href="#fiado">
          <span class="meio"><b>Fiado a receber</b><small>${devendo.length ? plural(devendo.length, 'cliente devendo', 'clientes devendo') : 'Ninguém devendo'}</small></span>
          <span class="fim"><b class="${aReceber ? 'deve' : ''}">${fmtR(aReceber)}</b></span>${SETA}
        </a>
      </div>
    </div>`);
}

// ================================================================ tela: vender
function conta() {
  const linhas = S.carrinho.map(c => {
    const p = produto(c.id);
    return p && { p, q: c.qtd, total: totalLinha(c.qtd, p.preco) };
  }).filter(Boolean);
  const subtotal = linhas.reduce((a, l) => a + l.total, 0);
  const d = lerCentavos(S.desconto);
  const desconto = Number.isFinite(d) ? Math.min(Math.max(d, 0), subtotal) : 0;
  return { linhas, subtotal, desconto, total: subtotal - desconto };
}

// Busca por partes ("fio 2,5"): primeiro o que começa com o termo,
// depois o que tem tudo no nome e por último o que só bate pela categoria.
function filtrarProdutos(texto) {
  const termos = norm(texto).split(/\s+/).filter(Boolean);
  const achados = S.produtos.filter(p => termos.every(t => norm(`${p.nome} ${p.categoria}`).includes(t)));
  if (!termos.length) return achados;
  const nota = p => { const n = norm(p.nome); return n.startsWith(termos[0]) ? 0 : termos.every(t => n.includes(t)) ? 1 : 2; };
  return achados.map(p => [nota(p), p]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
}

function telaVender(t) {
  pintar(t, html`
    <div class="vender">
      <section>
        <div class="busca-fixa"><div class="busca-linha"><div class="busca">${ICONE('busca')}<input id="busca" type="search" placeholder="Buscar produto"
          autocomplete="off" enterkeyhint="search" value="${S.busca}" aria-label="Buscar produto"></div>${seletorCategoria('cat-vender', 'catVender')}</div></div>
        <div class="cartao lista-cartao mt"><div class="lista" id="resultados"></div></div>
      </section>
      <aside class="painel-venda" id="painel-venda" aria-label="Venda">
        <header class="pv-topo">
          <button type="button" class="icone-btn pv-fechar" data-act="fechar-venda" aria-label="Voltar aos produtos">${ICONE('x')}</button>
          <h2>Venda</h2>
          <button type="button" class="btn link" data-act="limpar-venda" id="btn-limpar">Limpar</button>
        </header>
        <div class="pv-corpo">
          <div id="itens-venda"></div>
          <div id="pagamento"></div>
        </div>
        <footer class="pv-rodape" id="rodape-venda"></footer>
      </aside>
    </div>
    <div class="barra-venda" id="barra-venda" hidden></div>`);
  pintarResultados(); pintarCarrinho(); pintarPagamento();
}

function pintarResultados() {
  const el = $('#resultados'); if (!el) return;
  if (!S.produtos.length) {
    return pintar(el, html`<div class="vazio"><p>Nenhum produto cadastrado ainda.</p>
      <a class="btn pri" href="#produtos">Cadastrar produtos</a></div>`);
  }
  const achados = naCategoria(filtrarProdutos(S.busca), S.catVender);
  if (!achados.length) {
    return pintar(el, html`<div class="vazio"><p>Nenhum produto encontrado${S.busca ? html` para “${S.busca}”` : ''}${S.catVender ? html` em ${S.catVender}` : ''}.</p>
      ${S.busca ? html`<button class="btn sec" data-act="novo-produto" data-nome="${S.busca}">Cadastrar “${S.busca}”</button>` : ''}</div>`);
  }
  const noCarrinho = new Map(S.carrinho.map(c => [c.id, c.qtd]));
  pintar(el, html`${achados.slice(0, 80).map(p => {
    const q = noCarrinho.get(p.id), sem = p.estoque <= 0;
    const est = sem ? 'Sem estoque: toque para contar' : `Estoque: ${fmtQ(p.estoque)} ${p.unidade}`;
    return html`<button class="linha prod ${sem ? 'sem' : ''}" data-act="${sem ? 'contar-vender' : 'add'}" data-id="${p.id}">
      <span class="meio"><b>${p.nome}</b><small class="${precisaRepor(p) ? 'deve' : ''}">${est}</small></span>
      <span class="preco"><b>${fmtR(p.preco)}</b><small>por ${p.unidade}</small></span>
      <span class="add ${q ? 'tem' : ''}" aria-label="${q ? `${fmtQ(q)} na venda` : 'Adicionar'}">${q ? fmtQ(q) : ICONE('mais')}</span>
    </button>`;
  })}
  ${achados.length > 80 ? html`<p class="nota">Mostrando 80 de ${achados.length}. Digite para achar mais rápido.</p>` : ''}`);
}

function pintarCarrinho() {
  const c = conta();
  const bl = $('#btn-limpar'); if (bl) bl.hidden = !c.linhas.length;
  pintar($('#itens-venda'), c.linhas.length ? html`<div class="lista">${c.linhas.map(l => html`
    <div class="item-venda">
      <div class="cima"><b>${l.p.nome}</b><strong>${fmtR(l.total)}</strong></div>
      <small>${fmtR(l.p.preco)} por ${l.p.unidade}</small>
      <div class="baixo">
        <div class="qtd">
          <button type="button" data-act="menos" data-id="${l.p.id}" aria-label="Diminuir">−</button>
          <input inputmode="decimal" data-qtd="${l.p.id}" value="${fmtQ(l.q)}" aria-label="Quantidade de ${l.p.nome}">
          <button type="button" data-act="mais" data-id="${l.p.id}" aria-label="Aumentar">+</button>
        </div>
        <span class="unid">${l.p.unidade}</span>
        <button type="button" class="btn link vermelho remover" data-act="remover" data-id="${l.p.id}">Tirar</button>
      </div>
    </div>`)}</div>`
    : html`<div class="vazio"><p>Nenhum produto na venda.</p><p class="sub">Toque nos produtos para adicionar.</p>
      <button type="button" class="btn sec pv-so-celular" data-act="fechar-venda">Escolher produtos</button></div>`);
  pintarResumo();
}

function pintarPagamento() {
  pintar($('#pagamento'), html`
    <h3>Forma de pagamento</h3>
    <div class="pagamentos" role="group" aria-label="Forma de pagamento">
      ${PAGAMENTOS.map(p => html`<button type="button" data-act="pag" data-v="${p}" aria-pressed="${S.pag === p ? 'true' : 'false'}">${NOMES_PAG[p]}</button>`)}
    </div>
    ${S.pag === 'fiado' ? html`
      <label class="campo mt">Cliente
        <select id="cliente"><option value="">Escolha o cliente</option>
        ${S.clientes.map(c => html`<option value="${c.id}" ${String(c.id) === S.clienteId ? cru('selected') : ''}>${c.nome}</option>`)}
        </select></label>
      <button type="button" class="btn link" data-act="novo-cliente" data-origem="venda">Cadastrar cliente novo</button>` : ''}
    <div class="campos mt">
      <label class="campo">Desconto<span class="reais"><input id="desconto" inputmode="decimal" placeholder="0,00" value="${S.desconto}"></span></label>
      ${S.pag === 'dinheiro' ? html`<label class="campo">Valor recebido<span class="reais"><input id="recebido" inputmode="decimal" placeholder="0,00" value="${S.recebido}"></span></label>` : ''}
    </div>`);
  pintarResumo();
}

function pintarResumo() {
  const c = conta();
  let troco = '', falta = false;
  if (S.pag === 'dinheiro' && S.recebido.trim() && c.linhas.length) {
    const rec = lerCentavos(S.recebido);
    if (!Number.isFinite(rec)) { troco = 'Valor recebido inválido'; falta = true; }
    else if (rec < c.total) { troco = `Faltam ${fmtR(c.total - rec)}`; falta = true; }
    else troco = `Troco: ${fmtR(rec - c.total)}`;
  }
  pintar($('#rodape-venda'), html`
    ${c.desconto ? html`<div class="contas"><div><span>Subtotal</span><span>${fmtR(c.subtotal)}</span></div>
      <div><span>Desconto</span><span>− ${fmtR(c.desconto)}</span></div></div>` : ''}
    <div class="total-linha"><span>Total</span><strong>${fmtR(c.total)}</strong></div>
    <p class="troco ${falta ? 'falta' : ''}" aria-live="polite">${troco}</p>
    <button class="btn pri cheio" id="finalizar" data-act="finalizar" ${!c.linhas.length || S.enviando ? cru('disabled') : ''}>
      ${S.enviando ? 'Salvando venda…' : 'Finalizar venda'}</button>`);
  const barra = $('#barra-venda');
  if (barra) {
    barra.hidden = !c.linhas.length;
    $('#tela').classList.toggle('com-barra', c.linhas.length > 0);
    pintar(barra, html`<button class="btn pri" data-act="abrir-venda">
      <span>Ver venda (${plural(c.linhas.length, 'item', 'itens')})</span><span>${fmtR(c.total)}</span></button>`);
  }
}

// No celular a venda abre numa tela própria; o botão "voltar" do aparelho fecha.
function abrirVenda() {
  const p = $('#painel-venda'); if (!p || ehPC()) return;
  p.classList.add('aberto'); document.body.classList.add('travado');
  history.pushState({ venda: true }, '');
}
function fecharVenda(semHistorico = false) {
  const p = $('.painel-venda.aberto'); if (!p) return;
  p.classList.remove('aberto'); document.body.classList.remove('travado');
  if (!semHistorico && history.state?.venda) history.back();
}
window.addEventListener('popstate', () => {
  const p = $('.painel-venda.aberto');
  if (p) { p.classList.remove('aberto'); document.body.classList.remove('travado'); }
});

function adicionar(id) {
  const p = produto(id); if (!p || p.estoque <= 0) return;
  const item = S.carrinho.find(c => c.id === p.id);
  if (item) {
    if (item.qtd + 1 > p.estoque) return aviso(`Só tem ${fmtQ(p.estoque)} ${p.unidade} de ${p.nome}.`, 'erro');
    item.qtd = r3(item.qtd + 1);
  } else S.carrinho.push({ id: p.id, qtd: Math.min(1, p.estoque) });
  salvarCarrinho(); pintarCarrinho(); pintarResultados();
}

function mudarQtd(id, valor) {
  const p = produto(id), item = S.carrinho.find(c => c.id === Number(id));
  if (!p || !item) return;
  const q = r3(valor);
  if (!(q > 0)) aviso('Quantidade inválida. Para tirar o produto, toque em Tirar.', 'erro');
  else if (q > p.estoque) { aviso(`Só tem ${fmtQ(p.estoque)} ${p.unidade} no estoque.`, 'erro'); item.qtd = p.estoque; }
  else item.qtd = q;
  salvarCarrinho(); pintarCarrinho(); pintarResultados();
}

function limparVenda() {
  S.carrinho = []; S.desconto = ''; S.recebido = ''; S.clienteId = ''; S.pag = 'dinheiro'; S.busca = '';
  salvarCarrinho();
}

async function finalizar() {
  if (S.enviando) return;
  const c = conta();
  if (!c.linhas.length) return;
  if (S.desconto.trim()) {
    const d = lerCentavos(S.desconto);
    if (!Number.isFinite(d)) return aviso('Desconto inválido.', 'erro');
    if (d > c.subtotal) return aviso('O desconto é maior que a venda.', 'erro');
  }
  let recebido = null;
  if (S.pag === 'dinheiro' && S.recebido.trim()) {
    recebido = lerCentavos(S.recebido);
    if (!Number.isFinite(recebido)) return aviso('Valor recebido inválido.', 'erro');
    if (recebido < c.total) return aviso(`Faltam ${fmtR(c.total - recebido)} no valor recebido.`, 'erro');
  }
  if (S.pag === 'fiado' && !S.clienteId) return aviso('Escolha o cliente do fiado.', 'erro');

  S.enviando = true; pintarResumo();
  let id;
  try {
    id = await api.vender({
      itens: c.linhas.map(l => ({ produto_id: l.p.id, qtd: l.q })), pagamento: S.pag,
      cliente_id: S.pag === 'fiado' ? Number(S.clienteId) : null, desconto: c.desconto, recebido,
    });
  } catch (e) {
    aviso(e.message, 'erro');
    S.enviando = false;
    try { await recarregar(); } catch { /* mantém o que tem */ }
    pintarResultados(); pintarCarrinho();
    return;
  }
  S.enviando = false;
  limparVenda();
  fecharVenda();
  try {
    await recarregar();
    if (S.aba === 'vender') telaVender($('#tela'));
    mostrarRecibo(await api.venda(id), true);
  } catch {
    if (S.aba === 'vender') telaVender($('#tela'));
    aviso(`Venda nº ${id} salva.`);
  }
}

// ================================================================ recibo
const itensOrdenados = v => [...v.venda_itens].sort((a, b) => a.id - b.id);
function htmlRecibo(v) {
  const troco = v.recebido != null ? v.recebido - v.total : null;
  return html`<div class="recibo">
    <div class="cab"><b>${NOME}</b>${RAMO ? html`<small>${RAMO}</small>` : ''}<small>Venda nº ${v.id}, ${fmtDataHora(v.criado_em)}</small></div>
    ${itensOrdenados(v).map(i => html`<div class="ln"><span>${i.nome}<br><small>${fmtQ(i.qtd)} ${i.unidade} × ${fmtR(i.preco)}</small></span><span>${fmtR(i.total)}</span></div>`)}
    <div class="sep"></div>
    ${v.desconto ? html`<div class="ln"><span>Subtotal</span><span>${fmtR(v.subtotal)}</span></div>
      <div class="ln"><span>Desconto</span><span>− ${fmtR(v.desconto)}</span></div>` : ''}
    <div class="ln tot"><span>Total</span><span>${fmtR(v.total)}</span></div>
    <div class="ln"><span>Pagamento</span><span>${NOMES_PAG[v.pagamento]}</span></div>
    ${troco != null ? html`<div class="ln"><span>Recebido</span><span>${fmtR(v.recebido)}</span></div>
      <div class="ln"><span>Troco</span><span>${fmtR(troco)}</span></div>` : ''}
    ${v.clientes?.nome ? html`<div class="ln"><span>Cliente</span><span>${v.clientes.nome}</span></div>` : ''}
  </div>`;
}
function textoRecibo(v) {
  const l = [`*${NOME}*`, ...(RAMO ? [RAMO] : []), `Venda nº ${v.id}, ${fmtDataHora(v.criado_em)}`, ''];
  for (const i of itensOrdenados(v)) l.push(`${fmtQ(i.qtd)} ${i.unidade} ${i.nome}: ${fmtR(i.total)}`);
  l.push('');
  if (v.desconto) l.push(`Subtotal: ${fmtR(v.subtotal)}`, `Desconto: − ${fmtR(v.desconto)}`);
  l.push(`*Total: ${fmtR(v.total)}*`, `Pagamento: ${NOMES_PAG[v.pagamento]}`);
  if (v.recebido != null) l.push(`Troco: ${fmtR(v.recebido - v.total)}`);
  l.push('', 'Obrigado pela compra!');
  return l.join('\n');
}
function mostrarRecibo(v, nova = false) {
  S.recibo = v;
  abrir(html`<div class="folha">
    ${topoJanela(nova ? 'Venda registrada' : `Venda nº ${v.id}`)}
    <div class="folha-corpo">
      ${v.cancelada ? html`<p class="alerta">Cancelada em ${fmtDataHora(v.cancelada_em)}${v.cancelada_por ? ` por ${v.cancelada_por}` : ''}. Os produtos voltaram ao estoque.</p>` : ''}
      ${htmlRecibo(v)}
      ${v.vendedor ? html`<small>Registrada por ${v.vendedor}</small>` : ''}
      ${v.cancelada ? '' : html`<button type="button" class="btn link vermelho" data-act="cancelar-venda" data-id="${v.id}" style="justify-self:start">Cancelar esta venda</button>`}
    </div>
    <footer class="folha-rodape">
      <button type="button" class="btn sec" data-act="imprimir">Imprimir</button>
      <a class="btn sec" target="_blank" rel="noopener" href="${linkWhats(v.clientes?.telefone, textoRecibo(v))}">WhatsApp</a>
      <button type="button" class="btn pri largo" data-act="fechar">${nova ? 'Nova venda' : 'Fechar'}</button>
    </footer></div>`);
}

// ================================================================ tela: produtos
function telaProdutos(t) {
  const repor = S.produtos.filter(precisaRepor).length, zerados = S.produtos.filter(p => p.estoque <= 0).length;
  pintar(t, html`
    <header class="cabeca">
      <div><h1>Produtos</h1><p class="sub">${plural(S.produtos.length, 'produto cadastrado', 'produtos cadastrados')}</p></div>
      <button class="btn pri" data-act="novo-produto">${ICONE('mais')}Novo produto</button>
    </header>
    <div class="filtros">
      <div class="busca-linha"><div class="busca">${ICONE('busca')}<input id="filtro-prod" type="search" placeholder="Buscar produto" value="${S.filtroProd}" aria-label="Buscar produto"></div>${seletorCategoria('cat-prod', 'catProd')}</div>
      <label class="marcar"><input type="checkbox" id="so-repor" ${S.soRepor ? cru('checked') : ''}> Só os que precisam repor (${repor})</label>
    </div>
    ${zerados ? html`<div class="cartao aviso-conta">
      <p><b>${plural(zerados, 'produto está', 'produtos estão')} com estoque zero.</b> Conte prateleira por prateleira para o sistema ficar certo.</p>
      <button class="btn pri" data-act="contar-estoque">Contar estoque</button></div>` : ''}
    <section class="cartao lista-cartao"><div class="lista" id="lista-prod"></div></section>
    <div class="cartao mt">
      <h2>Estoque e planilha</h2>
      <p class="sub" style="margin:4px 0 12px">Conte uma prateleira inteira de uma vez, cadastre muitos produtos pela planilha ou leve a lista para o Excel.</p>
      <div class="campos">
        <button class="btn sec todo" data-act="contar-estoque">Contar estoque</button>
        <button class="btn sec" data-act="importar">Importar planilha</button>
        <button class="btn sec" data-act="exportar-produtos" ${S.produtos.length ? '' : cru('disabled')}>Baixar planilha</button>
      </div>
    </div>
    <input type="file" id="arquivo-csv" accept=".csv,text/csv" hidden>`);
  pintarListaProdutos();
}

function pintarListaProdutos() {
  const el = $('#lista-prod'); if (!el) return;
  if (!S.produtos.length) {
    return pintar(el, html`<div class="vazio"><p>Nenhum produto cadastrado ainda.</p>
      <div class="vazio-botoes"><button class="btn pri" data-act="carregar-lista">Usar a lista da loja</button>
      <button class="btn sec" data-act="novo-produto">Cadastrar um produto</button></div></div>`);
  }
  const lista = naCategoria(filtrarProdutos(S.filtroProd), S.catProd).filter(p => !S.soRepor || precisaRepor(p));
  if (!lista.length) return pintar(el, html`<p class="vazio">Nenhum produto encontrado.</p>`);
  pintar(el, html`${lista.slice(0, 300).map(p => html`
    <button class="linha" data-act="editar-produto" data-id="${p.id}">
      <span class="meio"><b>${p.nome}</b><small>${fmtR(p.preco)} por ${p.unidade}</small></span>
      <span class="fim">${etiquetaEstoque(p)}</span>${SETA}
    </button>`)}
    ${lista.length > 300 ? html`<p class="nota">Mostrando 300 de ${lista.length}. Use a busca para achar os outros.</p>` : ''}`);
}

function opcoesUnidade(atual) {
  const lista = UNIDADES.some(([u]) => u === atual) ? UNIDADES : [[atual, atual], ...UNIDADES];
  return lista.map(([u, nome]) => html`<option value="${u}" ${u === atual ? cru('selected') : ''}>${nome}</option>`);
}

function modalProduto(p = null, nomeInicial = '') {
  const novo = !p;
  abrir(html`<form class="folha" data-form="produto" data-id="${p?.id ?? ''}" novalidate>
    ${topoJanela(novo ? 'Novo produto' : 'Editar produto')}
    <div class="folha-corpo">
      <label class="campo">Nome do produto<input name="nome" maxlength="120" autocomplete="off" value="${p?.nome ?? nomeInicial}" placeholder="Ex.: Cimento CP-II 50 kg"></label>
      <div class="campos">
        <label class="campo">Preço de venda<span class="reais"><input name="preco" inputmode="decimal" placeholder="0,00" value="${p ? paraCampo(p.preco) : ''}"></span></label>
        <label class="campo">Vende por<select name="unidade">${opcoesUnidade(p?.unidade ?? 'un')}</select></label>
      </div>
      ${novo ? html`<div class="campos">
        <label class="campo">Quantidade na loja<input name="estoque" inputmode="decimal" placeholder="0"></label>
        <label class="campo">Avisar quando tiver<input name="estoque_minimo" inputmode="decimal" placeholder="0"></label>
      </div>` : html`<div class="caixa-estoque">
        <div><small>Em estoque</small><p class="grande">${fmtQ(p.estoque)} <small>${p.unidade}</small></p></div>
        <div class="botoes"><button type="button" class="btn sec" data-act="entrada" data-id="${p.id}">Chegou mais</button>
          <button type="button" class="btn sec" data-act="ajustar" data-id="${p.id}">Corrigir</button></div>
      </div>
      <label class="campo">Avisar para repor quando tiver<input name="estoque_minimo" inputmode="decimal" placeholder="0" value="${fmtQ(p.estoque_minimo)}"></label>`}
      <hr class="separador">
      <div class="campos">
        <label class="campo">Preço de custo <span class="dica-campo">opcional, para o lucro</span><span class="reais"><input name="custo" inputmode="decimal" placeholder="0,00" value="${p?.custo ? paraCampo(p.custo) : ''}"></span></label>
        <label class="campo">Categoria <span class="dica-campo">opcional</span><input name="categoria" list="lista-cats" autocomplete="off" value="${p?.categoria ?? ''}" placeholder="Ex.: Conexões de água"></label>
      </div>
      <p class="margem" id="margem"></p>
      <datalist id="lista-cats">${categorias().map(c => html`<option value="${c}"></option>`)}</datalist>
      ${novo ? '' : html`<button type="button" class="btn link vermelho" data-act="excluir-produto" data-id="${p.id}" style="justify-self:start">Excluir produto</button>`}
    </div>
    <footer class="folha-rodape">
      <button type="button" class="btn sec" data-act="fechar">Cancelar</button>
      <button class="btn pri">${novo ? 'Cadastrar' : 'Salvar'}</button>
    </footer></form>`, 'cheia', j => { atualizarMargem(j.querySelector('form')); if (novo && ehPC()) j.querySelector('[name=nome]').focus(); });
}

function atualizarMargem(f) {
  const el = $('#margem', f); if (!el) return;
  const preco = lerCentavos(f.elements.preco.value), custo = lerCentavos(f.elements.custo.value), u = f.elements.unidade.value;
  el.classList.remove('deve');
  if (!(preco > 0) || !(custo > 0)) { el.textContent = ''; return; }
  if (custo > preco) { el.textContent = 'O preço de venda está abaixo do custo.'; el.classList.add('deve'); return; }
  el.textContent = `Lucro de ${fmtR(preco - custo)} por ${u} (margem de ${Math.round((preco - custo) / preco * 100)}%).`;
}

function modalEntrada(p) {
  abrir(html`<form class="folha" data-form="entrada" data-id="${p.id}" novalidate>
    ${topoJanela('Chegou mercadoria')}
    <div class="folha-corpo">
      <p><b>${p.nome}</b><br><small>Hoje tem ${fmtQ(p.estoque)} ${p.unidade}</small></p>
      <div class="campos">
        <label class="campo">Quantos ${p.unidade} chegaram<input name="qtd" inputmode="decimal" placeholder="0"></label>
        <label class="campo">Custo por ${p.unidade} <span class="dica-campo">opcional</span><span class="reais"><input name="custo" inputmode="decimal" placeholder="${paraCampo(p.custo)}"></span></label>
      </div>
    </div>
    <footer class="folha-rodape"><button type="button" class="btn sec" data-act="editar-produto" data-id="${p.id}">Voltar</button><button class="btn pri">Somar ao estoque</button></footer>
  </form>`, 'pequena', j => j.querySelector('[name=qtd]').focus());
}

function modalAjuste(p) {
  abrir(html`<form class="folha" data-form="ajuste" data-id="${p.id}" novalidate>
    ${topoJanela('Corrigir estoque')}
    <div class="folha-corpo">
      <p><b>${p.nome}</b><br><small>O sistema diz ${fmtQ(p.estoque)} ${p.unidade}. Use quando a contagem na loja não bater.</small></p>
      <label class="campo">Quantidade contada (${p.unidade})<input name="qtd" inputmode="decimal" value="${fmtQ(p.estoque)}"></label>
    </div>
    <footer class="folha-rodape"><button type="button" class="btn sec" data-act="editar-produto" data-id="${p.id}">Voltar</button><button class="btn pri">Salvar contagem</button></footer>
  </form>`, 'pequena', j => j.querySelector('[name=qtd]').select());
}

// ---------- contagem de estoque
function modalContarVenda(p) {
  abrir(html`<form class="folha" data-form="contar-venda" data-id="${p.id}" novalidate>
    ${topoJanela('Sem estoque no sistema')}
    <div class="folha-corpo">
      <p><b>${p.nome}</b><br><small>Conte quanto tem na loja. O estoque fica certo e o produto entra na venda.</small></p>
      <label class="campo">Quantidade na loja (${p.unidade})<input name="qtd" inputmode="decimal" placeholder="0" autocomplete="off"></label>
    </div>
    <footer class="folha-rodape"><button type="button" class="btn sec" data-act="fechar">Voltar</button><button class="btn pri">Salvar e vender</button></footer>
  </form>`, 'pequena', j => j.querySelector('[name=qtd]').focus());
}

// Cada quantidade é salva assim que a pessoa sai do campo: fechar a tela nunca perde contagem.
function modalContagem() {
  const cats = categorias();
  if (S.catConta && !cats.includes(S.catConta)) S.catConta = '';
  if (!S.catConta) S.catConta = cats.includes(S.catProd) ? S.catProd : (cats[0] || '');
  S.contados = 0;
  abrir(html`<div class="folha">
    ${topoJanela('Contar estoque')}
    <div class="folha-corpo">
      <p class="sub">Escolha a prateleira e digite quanto tem de cada produto. Cada número é salvo na hora.</p>
      <label class="campo mt">Categoria<select id="cat-conta">${cats.map(c => html`<option value="${c}" ${S.catConta === c ? cru('selected') : ''}>${c}</option>`)}
        <option value="" ${S.catConta === '' ? cru('selected') : ''}>Todas as categorias</option></select></label>
      <div class="lista conta-lista mt" id="lista-conta"></div>
    </div>
    <footer class="folha-rodape"><button type="button" class="btn pri todo" data-act="fechar">Pronto</button></footer>
  </div>`, 'cheia');
  janela.addEventListener('close', () => {
    if (!S.contados) return;
    const n = S.contados; S.contados = 0;
    rodar(async () => { await recarregar(); await mostrar(); aviso(`Estoque atualizado: ${plural(n, 'produto', 'produtos')}.`); });
  }, { once: true });
  pintarContagem();
}

function pintarContagem() {
  const el = $('#lista-conta'); if (!el) return;
  const lista = naCategoria(S.produtos, S.catConta).slice().sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  if (!lista.length) return pintar(el, html`<p class="vazio">Nenhum produto nesta categoria.</p>`);
  pintar(el, html`${lista.map(p => html`<label class="linha conta">
    <span class="meio"><b>${p.nome}</b><small>No sistema: ${fmtQ(p.estoque)} ${p.unidade}</small></span>
    <input class="conta-qtd" inputmode="decimal" enterkeyhint="next" autocomplete="off" data-conta="${p.id}" value="${fmtQ(p.estoque)}" aria-label="Quantidade de ${p.nome}">
  </label>`)}`);
}

async function salvarContagem(el) {
  const p = produto(el.dataset.conta); if (!p) return;
  const linha = el.closest('.conta'), txt = el.value.trim(), q = lerNumero(txt);
  if (txt === '') { el.value = fmtQ(p.estoque); return; }
  if (!(q >= 0)) { el.value = fmtQ(p.estoque); return aviso(`Quantidade inválida em ${p.nome}.`, 'erro'); }
  if (r3(q) === p.estoque) return;
  linha.classList.add('salvando');
  try {
    await api.ajustar(p.id, r3(q));
    p.estoque = r3(q); S.contados++;
    linha.querySelector('small').textContent = `Contado: ${fmtQ(q)} ${p.unidade}`;
    linha.classList.add('ok');
  } catch (e) { el.value = fmtQ(p.estoque); throw e; }
  finally { linha.classList.remove('salvando'); }
}

// ---------- planilha (CSV)
function lerCsv(texto) {
  texto = texto.replace(/^﻿/, '');
  const primeira = texto.split(/\r?\n/, 1)[0];
  const sep = (primeira.match(/;/g) || []).length >= (primeira.match(/,/g) || []).length ? ';' : ',';
  const linhas = []; let campo = '', linha = [], aspas = false;
  for (let i = 0; i < texto.length; i++) {
    const ch = texto[i];
    if (aspas) {
      if (ch === '"') { if (texto[i + 1] === '"') { campo += '"'; i++; } else aspas = false; } else campo += ch;
    } else if (ch === '"') aspas = true;
    else if (ch === sep) { linha.push(campo); campo = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && texto[i + 1] === '\n') i++;
      linha.push(campo); linhas.push(linha); linha = []; campo = '';
    } else campo += ch;
  }
  if (campo || linha.length) { linha.push(campo); linhas.push(linha); }
  return linhas.filter(l => l.some(c => c.trim()));
}

async function importarCsv(arquivo) {
  const linhas = lerCsv(await arquivo.text());
  const cab = (linhas.shift() || []).map(h => norm(h).trim());
  const col = (...nomes) => cab.findIndex(h => nomes.includes(h));
  const ix = { nome: col('nome', 'produto'), categoria: col('categoria'), unidade: col('unidade', 'unid'),
    preco: col('preco', 'preco de venda', 'valor'), custo: col('custo', 'preco de custo'),
    estoque: col('estoque', 'quantidade', 'qtd'), minimo: col('minimo', 'estoque minimo') };
  if (ix.nome < 0 || ix.preco < 0) {
    return aviso('A planilha precisa ter as colunas "nome" e "preco". Use a planilha modelo.', 'erro');
  }
  const validos = [], erros = [];
  linhas.forEach((l, i) => {
    const v = k => (ix[k] >= 0 ? (l[ix[k]] ?? '') : '').trim();
    const n = i + 2, nome = v('nome');
    const preco = lerCentavos(v('preco'));
    const custo = v('custo') ? lerCentavos(v('custo')) : null;
    const estoque = v('estoque') ? lerNumero(v('estoque')) : 0;
    const minimo = v('minimo') ? lerNumero(v('minimo')) : null;
    if (!nome) return erros.push(`Linha ${n}: falta o nome`);
    if (!Number.isFinite(preco)) return erros.push(`Linha ${n} (${nome}): preço inválido`);
    if (custo !== null && !Number.isFinite(custo)) return erros.push(`Linha ${n} (${nome}): custo inválido`);
    if (!Number.isFinite(estoque) || (minimo !== null && !Number.isFinite(minimo))) return erros.push(`Linha ${n} (${nome}): estoque inválido`);
    validos.push({ nome: nome.slice(0, 120), categoria: v('categoria'), unidade: v('unidade') || 'un', preco, custo,
      estoque: r3(estoque), estoque_minimo: minimo === null ? null : r3(minimo) });
  });
  if (!validos.length) {
    return abrir(html`<div class="folha">${topoJanela('Nada para importar')}
      <div class="folha-corpo"><p>Nenhuma linha válida.</p>${erros.slice(0, 12).map(e => html`<small>${e}</small>`)}</div>
      <footer class="folha-rodape"><button type="button" class="btn pri" data-act="fechar">Entendi</button></footer></div>`, 'pequena');
  }
  const cadastrados = new Set(S.produtos.map(p => p.nome.toLowerCase()));
  const nomes = new Set(validos.map(p => p.nome.toLowerCase()));
  const jaExistem = [...nomes].filter(k => cadastrados.has(k)).length, novos = nomes.size - jaExistem;
  const escolha = await new Promise(ok => {
    abrir(html`<form method="dialog" class="folha">
      ${topoJanela('Importar planilha')}
      <div class="folha-corpo">
        <p><b>${plural(novos, 'produto novo', 'produtos novos')}</b> para cadastrar.</p>
        ${jaExistem ? html`<label class="marcar caixa-imp"><input type="checkbox" id="imp-atualizar">
            Atualizar preço, custo e categoria ${jaExistem === 1 ? 'do produto que já está cadastrado' : html`dos ${jaExistem} produtos que já estão cadastrados`}</label>
          <p class="nota">O estoque deles não muda. Deixe desmarcado para não mexer em nada deles.</p>` : ''}
        ${erros.length ? html`<p><b>${plural(erros.length, 'linha', 'linhas')} com problema (não entram):</b><br>${erros.slice(0, 10).map(e => html`${e}<br>`)}${erros.length > 10 ? '…' : ''}</p>` : ''}
      </div>
      <footer class="folha-rodape"><button value="nao" class="btn sec">Voltar</button><button value="sim" class="btn pri">Importar</button></footer></form>`, 'pequena');
    janela.addEventListener('close', () => ok(janela.returnValue === 'sim'
      ? { atualizar: !!janela.querySelector('#imp-atualizar')?.checked } : null), { once: true });
  });
  if (!escolha) return;
  aviso('Importando…');
  const r = await api.importarProdutos(validos, escolha.atualizar);
  await recarregar(); await mostrar();
  const partes = [plural(r.adicionados, 'produto importado', 'produtos importados')];
  if (r.atualizados) partes.push(plural(r.atualizados, 'atualizado', 'atualizados'));
  if (r.repetidos.length) partes.push(`${r.repetidos.length} já ${r.repetidos.length === 1 ? 'existia e ficou como estava' : 'existiam e ficaram como estavam'}`);
  aviso(partes.join('; ') + '.');
}

function exportarProdutos() {
  const linhas = [['nome', 'categoria', 'unidade', 'preco', 'custo', 'estoque', 'minimo'],
    ...S.produtos.map(p => [p.nome, p.categoria, p.unidade, paraCampo(p.preco), paraCampo(p.custo), decimal(p.estoque), decimal(p.estoque_minimo)])];
  baixar(`produtos-${chaveDia(new Date())}.csv`, csv(linhas), 'text/csv;charset=utf-8');
}

// ================================================================ tela: fiado
function telaFiado(t) {
  const devendo = S.clientes.filter(c => c.saldo > 0);
  const total = devendo.reduce((a, c) => a + c.saldo, 0);
  pintar(t, html`
    <header class="cabeca">
      <div><h1>Fiado</h1><p class="sub">Quem levou para pagar depois</p></div>
      <button class="btn pri" data-act="novo-cliente">${ICONE('mais')}Novo cliente</button>
    </header>
    <section class="cartao resumo-valor">
      <span class="rotulo">Total a receber</span>
      <strong class="valor ${total ? 'deve' : ''}">${fmtR(total)}</strong>
      <p class="sub">${devendo.length ? plural(devendo.length, 'cliente devendo', 'clientes devendo') : 'Ninguém devendo'}</p>
    </section>
    <div class="filtros mt">
      <div class="busca">${ICONE('busca')}<input id="busca-cli" type="search" placeholder="Buscar cliente" value="${S.buscaCli}" aria-label="Buscar cliente"></div>
      <label class="marcar"><input type="checkbox" id="so-devendo" ${S.soDevendo ? cru('checked') : ''}> Só quem está devendo</label>
    </div>
    <section class="cartao lista-cartao"><div class="lista" id="lista-cli"></div></section>`);
  pintarClientes();
}

function pintarClientes() {
  const el = $('#lista-cli'); if (!el) return;
  if (!S.clientes.length) {
    return pintar(el, html`<div class="vazio"><p>Nenhum cliente cadastrado.</p><button class="btn pri" data-act="novo-cliente">Cadastrar cliente</button></div>`);
  }
  const termo = norm(S.buscaCli);
  const lista = S.clientes.filter(c => (!S.soDevendo || c.saldo > 0) && norm(`${c.nome} ${c.telefone}`).includes(termo));
  if (!lista.length) return pintar(el, html`<p class="vazio">Nenhum cliente encontrado.</p>`);
  pintar(el, html`${lista.map(c => html`
    <button class="linha" data-act="ver-cliente" data-id="${c.id}">
      <span class="meio"><b>${c.nome}</b><small>${c.telefone || 'Sem telefone'}</small></span>
      <span class="fim">${c.saldo > 0 ? html`<b class="deve">${fmtR(c.saldo)}</b><small>deve</small>`
        : c.saldo < 0 ? html`<b class="positivo">${fmtR(-c.saldo)}</b><small>de crédito</small>` : html`<small>Em dia</small>`}</span>
      ${SETA}</button>`)}`);
}

function modalClienteForm(c = null, origem = '') {
  abrir(html`<form class="folha" data-form="cliente" data-id="${c?.id ?? ''}" data-origem="${origem}" novalidate>
    ${topoJanela(c ? 'Editar cliente' : 'Novo cliente')}
    <div class="folha-corpo">
      <label class="campo">Nome<input name="nome" maxlength="120" autocomplete="off" value="${c?.nome ?? ''}" placeholder="Ex.: Seu João (obra da Rua 3)"></label>
      <label class="campo">Telefone / WhatsApp<input name="telefone" type="tel" inputmode="tel" value="${c?.telefone ?? ''}" placeholder="(21) 99999-0000"></label>
    </div>
    <footer class="folha-rodape"><button type="button" class="btn sec" data-act="fechar">Cancelar</button><button class="btn pri">Salvar</button></footer>
  </form>`, 'pequena', j => j.querySelector('[name=nome]').focus());
}

async function modalCliente(id) {
  const c = clienteDe(id); if (!c) return;
  abrir(html`<div class="folha">${topoJanela(c.nome)}<div class="folha-corpo"><p class="sub">Carregando…</p></div></div>`);
  const h = await api.historicoCliente(c.id);
  if (!janela.open) return;
  const eventos = [...h.vendas.map(v => ({ data: v.criado_em, v })), ...h.pagamentos.map(p => ({ data: p.criado_em, p }))]
    .sort((a, b) => b.data.localeCompare(a.data));
  const cobranca = `Olá, ${c.nome}! Aqui é da ${NOME}. Seu saldo em aberto conosco é de ${fmtR(c.saldo)}. Qualquer dúvida, estamos à disposição.`;
  abrir(html`<div class="folha">
    ${topoJanela(c.nome)}
    <div class="folha-corpo">
      <div class="caixa-estoque">
        <div><small>${c.saldo > 0 ? 'Deve' : c.saldo < 0 ? 'Crédito' : 'Situação'}</small>
          <p class="grande ${c.saldo > 0 ? 'deve' : c.saldo < 0 ? 'positivo' : ''}">${c.saldo ? fmtR(Math.abs(c.saldo)) : 'Em dia'}</p></div>
      </div>
      <p><small>${c.telefone || 'Sem telefone'}</small> <button type="button" class="btn link" data-act="editar-cliente" data-id="${c.id}">Editar dados</button></p>
      <h2>Histórico</h2>
      ${eventos.length ? html`<div class="lista">${eventos.map(e => e.v ? html`
        <button type="button" class="linha" data-act="ver-venda" data-id="${e.v.id}">
          <span class="meio"><b class="${e.v.cancelada ? 'riscado' : ''}">Compra nº ${e.v.id}</b>
            <small>${fmtDataHora(e.data)}${e.v.cancelada ? ', cancelada' : ''}</small></span>
          <span class="fim"><b class="${e.v.cancelada ? 'riscado' : ''}">${fmtR(e.v.total)}</b></span>${SETA}</button>` : html`
        <div class="linha"><span class="meio"><b class="positivo">Pagamento recebido</b><small>${fmtDataHora(e.data)}</small></span>
          <span class="fim"><b class="positivo">− ${fmtR(e.p.valor)}</b></span></div>`)}</div>`
        : html`<p class="vazio">Nenhuma compra fiado ainda.</p>`}
    </div>
    ${c.saldo > 0 ? html`<footer class="folha-rodape">
      ${c.telefone ? html`<a class="btn sec" target="_blank" rel="noopener" href="${linkWhats(c.telefone, cobranca)}">Cobrar no WhatsApp</a>` : ''}
      <button type="button" class="btn pri" data-act="receber" data-id="${c.id}">Receber pagamento</button>
    </footer>` : ''}
  </div>`);
}

function modalReceber(c) {
  abrir(html`<form class="folha" data-form="receber" data-id="${c.id}" novalidate>
    ${topoJanela('Receber pagamento')}
    <div class="folha-corpo">
      <p><b>${c.nome}</b> deve ${fmtR(c.saldo)}.</p>
      <label class="campo">Valor recebido<span class="reais"><input name="valor" inputmode="decimal" value="${paraCampo(c.saldo)}"></span></label>
    </div>
    <footer class="folha-rodape"><button type="button" class="btn sec" data-act="ver-cliente" data-id="${c.id}">Voltar</button><button class="btn pri">Registrar pagamento</button></footer>
  </form>`, 'pequena', j => j.querySelector('[name=valor]').select());
}

// ================================================================ tela: relatórios
function periodoAtual() {
  const hoje = inicioDia(new Date()), y = hoje.getFullYear(), m = hoje.getMonth();
  switch (S.periodo) {
    case 'ontem': return [maisDias(hoje, -1), hoje];
    case '7d': return [maisDias(hoje, -6), maisDias(hoje, 1)];
    case 'mes': return [new Date(y, m, 1), maisDias(hoje, 1)];
    case 'mespassado': return [new Date(y, m - 1, 1), new Date(y, m, 1)];
    case 'datas': {
      let de = dataDeCampo(S.de) || hoje, ate = dataDeCampo(S.ate) || de;
      if (ate < de) [de, ate] = [ate, de];
      return [de, maisDias(ate, 1)];
    }
    default: return [hoje, maisDias(hoje, 1)];
  }
}

function descricao(ini, fim) {
  const ultimo = maisDias(fim, -1);
  return chaveDia(ini) === chaveDia(ultimo) ? extenso(ini)
    : `${fmtDia(ini)} a ${fmtDia(ultimo)}${ultimo.getFullYear() !== new Date().getFullYear() ? ` de ${ultimo.getFullYear()}` : ''}`;
}

function escala(max) {
  const mag = 10 ** Math.floor(Math.log10(max));
  return [1, 2, 2.5, 5, 10].map(f => f * mag).find(v => v >= max);
}

function graficoDias(r, ini, fim) {
  const amanha = maisDias(inicioDia(new Date()), 1), dias = [];
  for (let d = ini; d < fim && d < amanha; d = maisDias(d, 1)) dias.push(d);
  const val = d => r.porDia[chaveDia(d)] || { total: 0, n: 0 };
  const topo = escala(Math.max(...dias.map(d => val(d).total), 100));
  const passo = Math.ceil(dias.length / (ehPC() ? 8 : 5));
  return html`<div class="grafico" role="img" aria-label="Vendas por dia">
    <div class="eixo" aria-hidden="true"><span>${fmtRCurto(topo)}</span><span>${fmtRCurto(topo / 2)}</span><span>0</span></div>
    <div class="area">${dias.map(d => {
      const x = val(d);
      return html`<div class="col" tabindex="0" data-dica="${fmtDia(d)}: ${fmtR(x.total)} em ${plural(x.n, 'venda', 'vendas')}">
        <i style="height:${(x.total / topo * 100).toFixed(2)}%"></i></div>`;
    })}</div>
    <div class="dias" aria-hidden="true">${dias.map((d, i) => html`<span>${i % passo === 0 ? fmtDia(d) : ''}</span>`)}</div>
  </div>`;
}

async function telaRelatorios(t) {
  const [ini, fim] = periodoAtual();
  pintar(t, html`
    <header class="cabeca"><div><h1>Relatórios</h1><p class="sub">${descricao(ini, fim)}</p></div>
      <button class="btn sec" data-act="exportar-vendas">Baixar vendas</button></header>
    <div class="campos">
      <label class="campo todo">Período
        <select id="periodo">${PERIODOS.map(([k, n]) => html`<option value="${k}" ${S.periodo === k ? cru('selected') : ''}>${n}</option>`)}</select></label>
      ${S.periodo === 'datas' ? html`
        <label class="campo">De<input type="date" id="data-de" value="${S.de}"></label>
        <label class="campo">Até<input type="date" id="data-ate" value="${S.ate}"></label>` : ''}
    </div>
    <div id="rel-corpo" class="mt"><p class="vazio">Carregando…</p></div>`);

  const [vendas, pagamentos, movimentos] = await Promise.all([
    api.vendasPeriodo(ini, fim), api.pagamentosPeriodo(ini, fim), api.movimentosPeriodo(ini, fim)]);
  S.relVendas = vendas;
  const r = resumir(vendas);
  const recebidoFiado = pagamentos.reduce((a, p) => a + p.valor, 0);
  const entradas = movimentos.filter(m => m.tipo === 'entrada');
  const custoEntradas = entradas.reduce((a, m) => a + (m.custo != null ? totalLinha(m.qtd, m.custo) : 0), 0);
  const top = [...r.prods.values()].sort((a, b) => b.total - a.total).slice(0, 10);
  const vendedores = Object.entries(r.porVend).sort((a, b) => b[1].total - a[1].total);
  const variosDias = (fim - ini) / 864e5 > 1.5;

  pintar($('#rel-corpo'), html`
    <div class="duas">
      <div class="pilha">
        <section class="cartao resumo-valor">
          <span class="rotulo">Vendido no período</span>
          <strong class="valor">${fmtR(r.total)}</strong>
          <dl class="infos em-colunas">
            <div><dt>Vendas</dt><dd>${r.n}</dd></div>
            <div><dt>Ticket médio</dt><dd>${fmtR(r.ticket)}</dd></div>
            <div><dt>Lucro estimado</dt><dd>${lucroTexto(r)}</dd></div>
          </dl>
          ${notaCusto(r)}
        </section>
        ${variosDias ? html`<section class="cartao"><h2>Vendas por dia</h2>${graficoDias(r, ini, fim)}</section>` : ''}
        <section class="cartao lista-cartao"><h2>Mais vendidos</h2>
          ${top.length ? html`<div class="lista">${top.map(p => html`<div class="linha">
            <span class="meio"><b>${p.nome}</b><small>${fmtQ(p.qtd)} ${p.unidade}</small></span>
            <span class="fim"><b>${fmtR(p.total)}</b></span></div>`)}</div>` : html`<p class="vazio">Nenhuma venda no período.</p>`}
        </section>
        <section class="cartao lista-cartao">
          <h2>Vendas</h2>
          ${vendas.length ? html`<div class="lista">${[...vendas].reverse().slice(0, 150).map(v => linhaVenda(v, true))}</div>
            ${vendas.length > 150 ? html`<p class="nota">Mostrando as 150 mais recentes. Baixe a planilha para ver todas.</p>` : ''}`
            : html`<p class="vazio">Nenhuma venda no período.</p>`}
        </section>
      </div>
      <div class="pilha">
        <section class="cartao"><h2>Formas de pagamento</h2>${barrasPagamento(r)}</section>
        <section class="cartao">
          <h2>Outros números</h2>
          <dl class="infos" style="margin-top:4px;border-top:0">
            <div><dt>Descontos dados</dt><dd>${fmtR(r.desconto)}</dd></div>
            <div><dt>Vendido no fiado</dt><dd>${fmtR(r.porPag.fiado || 0)}</dd></div>
            <div><dt>Fiado recebido</dt><dd>${fmtR(recebidoFiado)}</dd></div>
            <div><dt>Mercadoria que chegou</dt><dd>${fmtR(custoEntradas)}<small>${plural(entradas.length, 'entrada', 'entradas')}</small></dd></div>
          </dl>
        </section>
        ${vendedores.length > 1 ? html`<section class="cartao lista-cartao"><h2>Por vendedor</h2><div class="lista">${vendedores.map(([nome, x]) => html`
          <div class="linha"><span class="meio"><b>${nome}</b><small>${plural(x.n, 'venda', 'vendas')}</small></span>
          <span class="fim"><b>${fmtR(x.total)}</b></span></div>`)}</div></section>` : ''}
        ${movimentos.length ? html`<section class="cartao lista-cartao"><h2>Estoque: entradas e correções</h2><div class="lista">${[...movimentos].reverse().slice(0, 30).map(m => html`
          <div class="linha"><span class="meio"><b>${m.produtos?.nome ?? 'Produto'}</b>
            <small>${fmtDataHora(m.criado_em)}, ${m.tipo === 'entrada' ? 'chegou' : 'correção'}</small></span>
          <span class="fim"><b class="${m.qtd < 0 ? 'deve' : 'positivo'}">${m.qtd > 0 ? '+' : ''}${fmtQ(m.qtd)} ${m.produtos?.unidade ?? ''}</b></span></div>`)}</div></section>` : ''}
      </div>
    </div>`);
}

function exportarVendas() {
  if (!S.relVendas.length) return aviso('Nenhuma venda no período.', 'erro');
  const linhas = [['venda', 'data', 'hora', 'pagamento', 'cliente', 'vendedor', 'produto', 'quantidade', 'unidade', 'preco', 'total_item', 'desconto_venda', 'total_venda', 'situacao']];
  for (const v of S.relVendas) {
    const d = new Date(v.criado_em);
    for (const i of itensOrdenados(v)) {
      linhas.push([v.id, d.toLocaleDateString('pt-BR'), fmtHora(v.criado_em), NOMES_PAG[v.pagamento], v.clientes?.nome ?? '', v.vendedor,
        i.nome, decimal(i.qtd), i.unidade, paraCampo(i.preco), paraCampo(i.total), paraCampo(v.desconto), paraCampo(v.total),
        v.cancelada ? 'cancelada' : 'ok']);
    }
  }
  const [ini, fim] = periodoAtual();
  baixar(`vendas-${chaveDia(ini)}-a-${chaveDia(maisDias(fim, -1))}.csv`, csv(linhas), 'text/csv;charset=utf-8');
}

// ================================================================ conta e cópia
function modalConta() {
  abrir(html`<div class="folha">
    ${topoJanela('Conta')}
    <div class="folha-corpo">
      <p>${api.modo === 'demo' ? 'Prévia: os dados ficam só neste aparelho.' : html`Conectado como <b>${S.usuario}</b>.`}</p>
      <div class="caixa-estoque">
        <div style="flex:1 1 200px"><b>Cópia de segurança</b><br><small>Baixa todos os dados da loja. Faça toda semana e guarde no Google Drive.</small></div>
        <button type="button" class="btn sec" data-act="backup">Baixar cópia</button>
      </div>
    </div>
    <footer class="folha-rodape">
      ${api.modo === 'demo' ? html`<button type="button" class="btn sec" data-act="apagar-demo">Recomeçar prévia</button>`
        : html`<button type="button" class="btn sec" data-act="sair">Sair</button>`}
      <button type="button" class="btn pri" data-act="fechar">Fechar</button>
    </footer></div>`, 'pequena');
}

// ================================================================ ações (cliques)
const num = d => Number(d.id);
const ACOES = {
  fechar: () => { fechar(); if (S.aba === 'vender' && ehPC()) $('#busca')?.focus(); },
  tentar: () => irPara(S.aba, true),
  conta: modalConta,

  add: d => adicionar(num(d)),
  mais: d => { const i = S.carrinho.find(c => c.id === num(d)); if (i) mudarQtd(i.id, i.qtd + 1); },
  menos: d => { const i = S.carrinho.find(c => c.id === num(d)); if (i && i.qtd - 1 > 0) mudarQtd(i.id, i.qtd - 1); },
  remover: d => { S.carrinho = S.carrinho.filter(c => c.id !== num(d)); salvarCarrinho(); pintarCarrinho(); pintarResultados(); },
  'limpar-venda': async () => {
    const aberto = !!$('.painel-venda.aberto');
    if (!await confirmar('Limpar a venda?', 'Os produtos saem da venda. Nada foi salvo ainda.', 'Limpar')) return;
    limparVenda(); if (aberto) fecharVenda(); telaVender($('#tela'));
  },
  pag: d => { S.pag = d.v; pintarPagamento(); },
  'abrir-venda': abrirVenda,
  'fechar-venda': () => fecharVenda(),
  finalizar,

  'ver-venda': async d => mostrarRecibo(await api.venda(num(d))),
  imprimir: () => { pintar($('#impressao'), htmlRecibo(S.recibo)); window.print(); },
  'cancelar-venda': async d => {
    const v = S.recibo;
    if (!await confirmar(`Cancelar a venda nº ${d.id}?`, `${fmtR(v.total)}. Os produtos voltam para o estoque${v.pagamento === 'fiado' ? ' e o valor sai da conta do cliente' : ''}.`, 'Cancelar venda', true)) return;
    await api.cancelar(num(d));
    await recarregar(); await mostrar(); aviso('Venda cancelada.');
  },

  'novo-produto': d => modalProduto(null, d.nome || ''),
  'editar-produto': d => modalProduto(produto(d.id)),
  entrada: d => modalEntrada(produto(d.id)),
  ajustar: d => modalAjuste(produto(d.id)),
  'contar-vender': d => modalContarVenda(produto(d.id)),
  'contar-estoque': modalContagem,
  'excluir-produto': async d => {
    const p = produto(d.id);
    if (!await confirmar(`Excluir ${p.nome}?`, 'Ele sai da lista e não aparece mais na venda. As vendas antigas continuam nos relatórios.', 'Excluir', true)) return;
    await api.excluirProduto(p.id);
    S.carrinho = S.carrinho.filter(c => c.id !== p.id); salvarCarrinho();
    await recarregar(); await mostrar(); aviso('Produto excluído.');
  },
  importar: () => $('#arquivo-csv')?.click(),
  // Catálogo pronto (js/semente.js) para começar: preço e custo de cada produto, estoque zero para contar
  'carregar-lista': async () => {
    const lista = (await import('./semente.js')).default;
    if (!await confirmar('Usar a lista da loja?',
      `Cadastra ${lista.length} produtos com preço de venda e custo. O estoque começa em zero: depois é só usar Contar estoque.`,
      `Cadastrar ${lista.length}`)) return;
    aviso('Cadastrando os produtos…');
    const r = await api.importarProdutos(lista.map(([nome, categoria, unidade, preco, custo]) =>
      ({ nome, categoria, unidade, preco, custo, estoque: 0, estoque_minimo: null })));
    await recarregar(); await mostrar();
    aviso(`${plural(r.adicionados, 'produto cadastrado', 'produtos cadastrados')}. Agora conte o estoque.`);
  },
  'exportar-produtos': exportarProdutos,
  'ver-repor': () => { S.soRepor = true; S.filtroProd = ''; S.catProd = ''; },

  'novo-cliente': d => modalClienteForm(null, d.origem || ''),
  'editar-cliente': d => modalClienteForm(clienteDe(d.id)),
  'ver-cliente': d => modalCliente(num(d)),
  receber: d => modalReceber(clienteDe(d.id)),
  'exportar-vendas': exportarVendas,

  backup: async () => {
    aviso('Preparando a cópia…');
    const dados = await api.backup();
    baixar(`copia-loja-${chaveDia(new Date())}.json`, JSON.stringify({ loja: NOME_COMPLETO, gerado_em: new Date().toISOString(), ...dados }, null, 1), 'application/json');
    aviso('Cópia baixada.');
  },
  sair: async () => { fechar(); await api.sair(); mostrarLogin(); },
  'apagar-demo': async () => {
    if (!await confirmar('Recomeçar a prévia?', 'Apaga as vendas e cadastros de teste deste aparelho.', 'Recomeçar', true)) return;
    await api.apagarDemo(); limparVenda(); await recarregar(); await mostrar(); aviso('Prévia recomeçada.');
  },
};

async function rodar(f) {
  try { await f(); } catch (e) { console.error(e); aviso(e.message || 'Algo deu errado. Tente de novo.', 'erro'); }
}

document.addEventListener('click', e => {
  const aba = e.target.closest('.abas a');
  if (aba && location.hash === `#${aba.dataset.aba}`) { e.preventDefault(); irPara(aba.dataset.aba, true); return; }
  const b = e.target.closest('[data-act]');
  if (!b || b.disabled) return;
  const f = ACOES[b.dataset.act]; if (!f) return;
  if (!(b.tagName === 'A' && b.getAttribute('href')?.startsWith('#'))) e.preventDefault();
  rodar(() => f(b.dataset, b));
});

// ================================================================ formulários
const FORMS = {
  async login(f) {
    const d = Object.fromEntries(new FormData(f));
    $('#erro-login').textContent = '';
    const s = await api.entrar(d.email.trim(), d.senha);
    await entrar(s);
  },
  async produto(f) {
    const d = Object.fromEntries(new FormData(f)), id = Number(f.dataset.id) || null;
    const nome = d.nome.trim();
    if (!nome) return erroCampo(f, 'nome', 'Escreva o nome do produto.');
    const preco = lerCentavos(d.preco);
    if (!Number.isFinite(preco)) return erroCampo(f, 'preco', 'Escreva o preço de venda (ex.: 42,90).');
    const custo = d.custo.trim() ? lerCentavos(d.custo) : 0;
    if (!Number.isFinite(custo)) return erroCampo(f, 'custo', 'Preço de custo inválido.');
    const minimo = d.estoque_minimo.trim() ? lerNumero(d.estoque_minimo) : 0;
    if (!Number.isFinite(minimo)) return erroCampo(f, 'estoque_minimo', 'Quantidade para avisar inválida.');
    const dados = { id, nome, categoria: d.categoria.trim(), unidade: d.unidade, preco, custo, estoque_minimo: r3(minimo) };
    if (!id) {
      const est = d.estoque?.trim() ? lerNumero(d.estoque) : 0;
      if (!Number.isFinite(est)) return erroCampo(f, 'estoque', 'Quantidade na loja inválida.');
      dados.estoque = r3(est);
    }
    await api.salvarProduto(dados);
    fechar(); await recarregar();
    if (S.aba === 'vender') { S.busca = nome; telaVender($('#tela')); } else await mostrar();
    aviso(id ? 'Produto salvo.' : 'Produto cadastrado.');
  },
  async entrada(f) {
    const p = produto(f.dataset.id), d = Object.fromEntries(new FormData(f));
    const q = lerNumero(d.qtd);
    if (!(q > 0)) return erroCampo(f, 'qtd', 'Escreva quanto chegou.');
    const custo = d.custo.trim() ? lerCentavos(d.custo) : null;
    if (custo !== null && !Number.isFinite(custo)) return erroCampo(f, 'custo', 'Custo inválido.');
    await api.entrada(p.id, r3(q), custo);
    await recarregar(); await mostrar(); modalProduto(produto(p.id));
    aviso(`Estoque somado: +${fmtQ(q)} ${p.unidade}.`);
  },
  async ajuste(f) {
    const p = produto(f.dataset.id), q = lerNumero(new FormData(f).get('qtd'));
    if (!(q >= 0)) return erroCampo(f, 'qtd', 'Escreva a quantidade contada.');
    await api.ajustar(p.id, r3(q));
    await recarregar(); await mostrar(); modalProduto(produto(p.id));
    aviso(`Estoque corrigido para ${fmtQ(q)} ${p.unidade}.`);
  },
  async 'contar-venda'(f) {
    const p = produto(f.dataset.id), q = lerNumero(new FormData(f).get('qtd'));
    if (!(q > 0)) return erroCampo(f, 'qtd', 'Escreva quanto tem na loja (maior que zero).');
    await api.ajustar(p.id, r3(q));
    fechar(); await recarregar(); adicionar(p.id);
    aviso(`Estoque de ${p.nome}: ${fmtQ(q)} ${p.unidade}. Entrou na venda.`);
  },
  async cliente(f) {
    const d = Object.fromEntries(new FormData(f)), id = Number(f.dataset.id) || null, nome = d.nome.trim();
    if (!nome) return erroCampo(f, 'nome', 'Escreva o nome do cliente.');
    await api.salvarCliente({ id, nome, telefone: d.telefone.trim() });
    await recarregar();
    if (f.dataset.origem === 'venda') {
      const c = S.clientes.find(x => x.nome.toLowerCase() === nome.toLowerCase());
      if (c) S.clienteId = String(c.id);
      fechar(); pintarPagamento();
    } else if (id) { await mostrar(); await modalCliente(id); }
    else { fechar(); await mostrar(); }
    aviso(id ? 'Cliente salvo.' : 'Cliente cadastrado.');
  },
  async receber(f) {
    const c = clienteDe(f.dataset.id), valor = lerCentavos(new FormData(f).get('valor'));
    if (!(valor > 0)) return erroCampo(f, 'valor', 'Escreva o valor recebido.');
    if (valor > c.saldo) return erroCampo(f, 'valor', `O cliente deve ${fmtR(c.saldo)}.`);
    await api.receber(c.id, valor);
    await recarregar(); await mostrar(); await modalCliente(c.id);
    aviso(`Pagamento de ${fmtR(valor)} registrado.`);
  },
};

// Na contagem, "próximo" do teclado pula para o produto de baixo e o campo já vem selecionado
document.addEventListener('keydown', e => {
  if (e.key !== 'Enter' || !e.target.dataset?.conta) return;
  e.preventDefault();
  const todos = $$('[data-conta]'), prox = todos[todos.indexOf(e.target) + 1];
  if (prox) prox.focus(); else e.target.blur();
});
document.addEventListener('focusin', e => { if (e.target.dataset?.conta) e.target.select(); });

document.addEventListener('submit', e => {
  const f = e.target.closest('form[data-form]'); if (!f) return;
  e.preventDefault();
  const b = f.querySelector('button:not([type=button])');
  if (b?.disabled) return;
  if (b) b.disabled = true;
  rodar(async () => {
    try { await FORMS[f.dataset.form](f); }
    catch (err) { if (f.dataset.form === 'login') $('#erro-login').textContent = err.message; else throw err; }
    finally { if (b) b.disabled = false; }
  });
});

// ================================================================ campos
document.addEventListener('input', e => {
  const el = e.target;
  switch (el.id) {
    case 'busca': S.busca = el.value; return pintarResultados();
    case 'filtro-prod': S.filtroProd = el.value; return pintarListaProdutos();
    case 'busca-cli': S.buscaCli = el.value; return pintarClientes();
    case 'desconto': S.desconto = el.value; return pintarResumo();
    case 'recebido': S.recebido = el.value; return pintarResumo();
  }
  const f = el.closest('form[data-form=produto]');
  if (f && ['preco', 'custo'].includes(el.name)) atualizarMargem(f);
});

document.addEventListener('change', e => {
  const el = e.target;
  if (el.dataset.conta) return rodar(() => salvarContagem(el));
  if (el.dataset.qtd) {
    const v = lerNumero(el.value);
    return Number.isFinite(v) ? mudarQtd(el.dataset.qtd, v) : (aviso('Quantidade inválida.', 'erro'), pintarCarrinho());
  }
  switch (el.id) {
    case 'cliente': S.clienteId = el.value; return;
    case 'so-repor': S.soRepor = el.checked; return pintarListaProdutos();
    case 'cat-prod': S.catProd = el.value; return pintarListaProdutos();
    case 'cat-vender': S.catVender = el.value; return pintarResultados();
    case 'cat-conta': S.catConta = el.value; return pintarContagem();
    case 'so-devendo': S.soDevendo = el.checked; return pintarClientes();
    case 'periodo':
      S.periodo = el.value;
      if (el.value === 'datas' && !S.de) S.de = S.ate = chaveDia(new Date());
      return rodar(mostrar);
    case 'data-de': S.de = el.value; return rodar(mostrar);
    case 'data-ate': S.ate = el.value; return rodar(mostrar);
    case 'arquivo-csv': { const a = el.files[0]; el.value = ''; if (a) rodar(() => importarCsv(a)); return; }
  }
  const f = el.closest('form[data-form=produto]');
  if (f && el.name === 'unidade') atualizarMargem(f);
});

document.addEventListener('keydown', e => {
  const el = e.target;
  if (e.key === 'Enter' && el.id === 'busca') {
    e.preventDefault();
    const p = S.busca.trim() && filtrarProdutos(S.busca).find(x => x.estoque > 0);
    if (p) { adicionar(p.id); S.busca = ''; el.value = ''; pintarResultados(); }
  } else if (e.key === 'Enter' && el.dataset?.qtd) {
    e.preventDefault(); el.blur();
  }
});

// ================================================================ dica do gráfico
const dica = $('#dica');
function mostrarDica(el) {
  dica.textContent = el.dataset.dica; dica.hidden = false;
  const alvo = (el.querySelector('i') || el).getBoundingClientRect();
  const meia = dica.offsetWidth / 2 + 6;
  dica.style.left = `${Math.min(Math.max(alvo.left + alvo.width / 2, meia), innerWidth - meia)}px`;
  dica.style.top = `${Math.max(alvo.top, 50)}px`;
  $$('.col.foco').forEach(c => c.classList.remove('foco')); el.classList.add('foco');
}
function esconderDica() { dica.hidden = true; $$('.col.foco').forEach(c => c.classList.remove('foco')); }
document.addEventListener('pointerover', e => { const el = e.target.closest?.('[data-dica]'); if (el) mostrarDica(el); });
document.addEventListener('pointerout', e => { const el = e.target.closest?.('[data-dica]'); if (el && !el.contains(e.relatedTarget)) esconderDica(); });
document.addEventListener('focusin', e => { if (e.target.dataset?.dica) mostrarDica(e.target); });
document.addEventListener('focusout', e => { if (e.target.dataset?.dica) esconderDica(); });
addEventListener('scroll', esconderDica, { passive: true });

const TELAS = { inicio: telaInicio, vender: telaVender, produtos: telaProdutos, fiado: telaFiado, relatorios: telaRelatorios };
iniciar();
