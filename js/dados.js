// Camada de dados. Com o Supabase configurado, tudo fica na nuvem e é igual em
// todos os aparelhos. Sem configuração, roda em modo demonstração (só neste aparelho).

export const PAGAMENTOS = ['dinheiro', 'pix', 'debito', 'credito', 'fiado'];

// Total de uma linha em centavos. Quantidade com até 3 casas (2,5 m; 0,750 kg).
export const totalLinha = (qtd, preco) => Math.round(Math.round(Number(qtd) * 1000) * preco / 1000);
const r3 = q => Math.round(Number(q) * 1000) / 1000;
const fmtQ = q => Number(q).toLocaleString('pt-BR', { maximumFractionDigits: 3 });

export class ErroLoja extends Error {}

function traduzir(e) {
  if (e instanceof ErroLoja) return e;
  const m = e?.message || String(e);
  if (e?.code === '23505') return new ErroLoja('Já existe um cadastro com esse nome.');
  if (/Failed to fetch|NetworkError|Load failed|network/i.test(m))
    return new ErroLoja('Sem conexão com a internet. Nada foi salvo; tente de novo.');
  if (/Invalid login credentials/i.test(m)) return new ErroLoja('E-mail ou senha incorretos.');
  if (/Email not confirmed/i.test(m)) return new ErroLoja('Este e-mail ainda não foi confirmado no Supabase.');
  if (/JWT|permission denied|row-level security|não autorizado/i.test(m))
    return new ErroLoja('Sem permissão. Saia e entre de novo; se continuar, confira se o e-mail está na equipe.');
  return new ErroLoja(m);
}

export async function criarApi(cfg) {
  if (cfg.supabaseUrl && cfg.supabaseKey) return criarSupabase(cfg);
  return criarDemo((await import('./semente.js')).default);
}

// Importação: o que entra num produto novo e o que muda num produto que já existe.
// Campo vazio na planilha (null) não apaga nada; o estoque de quem já existe nunca muda por aqui.
const paraInserir = p => ({ nome: p.nome, categoria: p.categoria || '', unidade: p.unidade || 'un', preco: p.preco,
  custo: p.custo ?? 0, estoque: p.estoque ?? 0, estoque_minimo: p.estoque_minimo ?? 0 });
function paraAtualizar(p) {
  const d = { preco: p.preco };
  if (p.custo != null) d.custo = p.custo;
  if (p.categoria) d.categoria = p.categoria;
  if (p.estoque_minimo != null) d.estoque_minimo = p.estoque_minimo;
  return d;
}
// Separa a planilha em novos, a atualizar e pulados (nome repetido conta uma vez só).
function separarImportacao(lista, atuais, atualizar) {
  const porNome = new Map(atuais.map(p => [p.nome.toLowerCase(), p]));
  const vistos = new Set(), novos = [], mudar = [], pulados = [];
  for (const p of lista) {
    const k = p.nome.toLowerCase();
    if (vistos.has(k)) { pulados.push(p.nome); continue; }
    vistos.add(k);
    const atual = porNome.get(k);
    if (!atual) novos.push(paraInserir(p));
    else if (atualizar) mudar.push([atual.id, paraAtualizar(p)]);
    else pulados.push(p.nome);
  }
  return { novos, mudar, pulados };
}

// ---------------------------------------------------------------- Supabase
async function criarSupabase(cfg) {
  const { createClient } = await import('./vendor/supabase.js');
  const sb = createClient(cfg.supabaseUrl.replace(/\/+$/, ''), cfg.supabaseKey, {
    auth: { persistSession: true, autoRefreshToken: true },
  });
  const ok = ({ data, error }) => { if (error) throw traduzir(error); return data; };
  const chamar = async (fn, args) => {
    try { return ok(await sb.rpc(fn, args)); } catch (e) { throw traduzir(e); }
  };
  async function todos(consulta) {
    const saida = [];
    for (let de = 0; ; de += 1000) {
      let lote;
      try { lote = ok(await consulta().range(de, de + 999)); } catch (e) { throw traduzir(e); }
      saida.push(...lote);
      if (lote.length < 1000) return saida;
    }
  }
  const api = {
    modo: 'supabase',
    async sessao() {
      const { data } = await sb.auth.getSession();
      return data.session ? { email: data.session.user.email } : null;
    },
    async entrar(email, senha) {
      try { ok(await sb.auth.signInWithPassword({ email, password: senha })); } catch (e) { throw traduzir(e); }
      return api.sessao();
    },
    async sair() { await sb.auth.signOut().catch(() => {}); },
    temAcesso: () => chamar('eh_equipe'),

    produtos: () => todos(() => sb.from('produtos').select('*').eq('ativo', true).order('nome').order('id')),
    async salvarProduto(p) {
      const { id, ...d } = p;
      try {
        if (id) { delete d.estoque; ok(await sb.from('produtos').update(d).eq('id', id)); }
        else ok(await sb.from('produtos').insert(d));
      } catch (e) { throw traduzir(e); }
    },
    async excluirProduto(id) {
      try { ok(await sb.from('produtos').update({ ativo: false }).eq('id', id)); } catch (e) { throw traduzir(e); }
    },
    async importarProdutos(lista, atualizar = false) {
      const { novos, mudar, pulados } = separarImportacao(lista, await api.produtos(), atualizar);
      try {
        for (let i = 0; i < novos.length; i += 200) ok(await sb.from('produtos').insert(novos.slice(i, i + 200)));
        for (let i = 0; i < mudar.length; i += 10)
          await Promise.all(mudar.slice(i, i + 10).map(async ([id, d]) => ok(await sb.from('produtos').update(d).eq('id', id))));
      } catch (e) { throw traduzir(e); }
      return { adicionados: novos.length, atualizados: mudar.length, repetidos: pulados };
    },
    entrada: (id, qtd, custo) => chamar('entrada_estoque', { p_produto_id: id, p_qtd: qtd, p_custo: custo }),
    ajustar: (id, novo) => chamar('ajustar_estoque', { p_produto_id: id, p_novo: novo }),

    clientes: () => todos(() => sb.from('clientes_saldo').select('*').order('nome').order('id')),
    async salvarCliente(c) {
      const { id, ...d } = c;
      try {
        if (id) ok(await sb.from('clientes').update(d).eq('id', id));
        else ok(await sb.from('clientes').insert(d));
      } catch (e) { throw traduzir(e); }
    },
    async historicoCliente(id) {
      try {
        const [vendas, pagamentos] = await Promise.all([
          sb.from('vendas').select('*, venda_itens(*)').eq('cliente_id', id).order('id', { ascending: false }).limit(300),
          sb.from('pagamentos').select('*').eq('cliente_id', id).order('id', { ascending: false }).limit(300),
        ]);
        return { vendas: ok(vendas), pagamentos: ok(pagamentos) };
      } catch (e) { throw traduzir(e); }
    },
    receber: (id, valor) => chamar('receber_fiado', { p_cliente_id: id, p_valor: valor }),

    vender: v => chamar('registrar_venda', {
      p_itens: v.itens, p_pagamento: v.pagamento, p_cliente_id: v.cliente_id,
      p_desconto: v.desconto, p_recebido: v.recebido,
    }),
    async venda(id) {
      try { return ok(await sb.from('vendas').select('*, venda_itens(*), clientes(nome, telefone)').eq('id', id).single()); }
      catch (e) { throw traduzir(e); }
    },
    cancelar: id => chamar('cancelar_venda', { p_venda_id: id }),
    vendasPeriodo: (ini, fim) => todos(() => sb.from('vendas').select('*, venda_itens(*), clientes(nome)')
      .gte('criado_em', ini.toISOString()).lt('criado_em', fim.toISOString()).order('id')),
    pagamentosPeriodo: (ini, fim) => todos(() => sb.from('pagamentos').select('*, clientes(nome)')
      .gte('criado_em', ini.toISOString()).lt('criado_em', fim.toISOString()).order('id')),
    movimentosPeriodo: (ini, fim) => todos(() => sb.from('movimentos').select('*, produtos(nome, unidade)')
      .gte('criado_em', ini.toISOString()).lt('criado_em', fim.toISOString()).order('id')),
    async backup() {
      const tabelas = ['produtos', 'clientes', 'vendas', 'venda_itens', 'pagamentos', 'movimentos'];
      const dados = {};
      for (const t of tabelas) dados[t] = await todos(() => sb.from(t).select('*').order('id'));
      return dados;
    },
  };
  return api;
}

// ---------------------------------------------------------------- Demonstração
function criarDemo(SEMENTE) {
  const CHAVE = 'loja-demo-forte-v3';
  const falha = m => { throw new ErroLoja(m); };
  const agora = () => new Date().toISOString();
  const copia = x => JSON.parse(JSON.stringify(x));
  const porNome = (a, b) => a.nome.localeCompare(b.nome, 'pt-BR') || a.id - b.id;
  let db = carregar();

  function semente() {
    const base = { seq: {}, produtos: [], clientes: [], vendas: [], itens: [], pagamentos: [], movimentos: [] };
    // Catálogo da loja (js/semente.js): preço e custo estimado em centavos, estoque e mínimo de exemplo
    for (const [nome, categoria, unidade, preco, custo, estoque, estoque_minimo] of SEMENTE)
      base.produtos.push({ id: (base.seq.produtos = (base.seq.produtos || 0) + 1), nome, categoria, unidade, preco, custo,
        estoque, estoque_minimo, ativo: true, criado_em: agora() });
    base.clientes.push({ id: (base.seq.clientes = 1), nome: 'Seu João (obra da Rua 3)', telefone: '', criado_em: agora() });
    return base;
  }
  function carregar() {
    try { const s = localStorage.getItem(CHAVE); if (s) return JSON.parse(s); } catch { /* sem armazenamento */ }
    return semente();
  }
  const salvar = () => { try { localStorage.setItem(CHAVE, JSON.stringify(db)); } catch { /* sem armazenamento */ } };
  const novoId = t => (db.seq[t] = (db.seq[t] || 0) + 1);
  const saldo = id => db.vendas.filter(v => v.cliente_id === id && v.pagamento === 'fiado' && !v.cancelada).reduce((a, v) => a + v.total, 0)
    - db.pagamentos.filter(p => p.cliente_id === id).reduce((a, p) => a + p.valor, 0);
  const cliente = id => db.clientes.find(c => c.id === id);
  const comItens = v => ({ ...v, venda_itens: db.itens.filter(i => i.venda_id === v.id),
    clientes: v.cliente_id ? { nome: cliente(v.cliente_id)?.nome, telefone: cliente(v.cliente_id)?.telefone } : null });
  const noPeriodo = (lista, ini, fim) => lista.filter(x => x.criado_em >= ini.toISOString() && x.criado_em < fim.toISOString());
  const nomeUsado = (lista, nome, id) => lista.some(x => x.nome.toLowerCase() === nome.toLowerCase() && x.id !== id && x.ativo !== false);
  const produtoAtivo = id => db.produtos.find(p => p.id === id && p.ativo) || falha('Produto não encontrado');

  const api = {
    modo: 'demo',
    async sessao() { return { email: 'demonstração' }; },
    async entrar() { return api.sessao(); },
    async sair() {},
    async temAcesso() { return true; },
    async produtos() { return copia(db.produtos.filter(p => p.ativo).sort(porNome)); },
    async salvarProduto(p) {
      if (!p.nome?.trim()) falha('Informe o nome do produto.');
      if (nomeUsado(db.produtos, p.nome, p.id)) falha('Já existe um cadastro com esse nome.');
      if (p.id) { const x = produtoAtivo(p.id); const { estoque, ...resto } = p; Object.assign(x, resto); }
      else db.produtos.push({ categoria: '', unidade: 'un', custo: 0, estoque: 0, estoque_minimo: 0, ...p,
        estoque: r3(p.estoque || 0), id: novoId('produtos'), ativo: true, criado_em: agora() });
      salvar();
    },
    async excluirProduto(id) { produtoAtivo(id).ativo = false; salvar(); },
    async importarProdutos(lista, atualizar = false) {
      const ativos = db.produtos.filter(p => p.ativo);
      const { novos, mudar, pulados } = separarImportacao(lista, ativos, atualizar);
      for (const p of novos) db.produtos.push({ ...p, estoque: r3(p.estoque), estoque_minimo: r3(p.estoque_minimo),
        id: novoId('produtos'), ativo: true, criado_em: agora() });
      for (const [id, d] of mudar) Object.assign(produtoAtivo(id), d);
      salvar(); return { adicionados: novos.length, atualizados: mudar.length, repetidos: pulados };
    },
    async entrada(id, qtd, custo) {
      if (!(r3(qtd) > 0)) falha('Quantidade inválida');
      const p = produtoAtivo(id); p.estoque = r3(p.estoque + r3(qtd)); if (custo != null) p.custo = custo;
      db.movimentos.push({ id: novoId('movimentos'), produto_id: id, tipo: 'entrada', qtd: r3(qtd), custo, criado_em: agora(), usuario: 'demonstração' });
      salvar();
    },
    async ajustar(id, novo) {
      if (!(novo >= 0)) falha('Quantidade inválida');
      const p = produtoAtivo(id);
      db.movimentos.push({ id: novoId('movimentos'), produto_id: id, tipo: 'ajuste', qtd: r3(r3(novo) - p.estoque), custo: null, criado_em: agora(), usuario: 'demonstração' });
      p.estoque = r3(novo); salvar();
    },
    async clientes() { return copia(db.clientes.map(c => ({ ...c, saldo: saldo(c.id) })).sort(porNome)); },
    async salvarCliente(c) {
      if (!c.nome?.trim()) falha('Informe o nome do cliente.');
      if (nomeUsado(db.clientes, c.nome, c.id)) falha('Já existe um cadastro com esse nome.');
      if (c.id) Object.assign(cliente(c.id), c);
      else db.clientes.push({ telefone: '', ...c, id: novoId('clientes'), criado_em: agora() });
      salvar();
    },
    async historicoCliente(id) {
      return copia({ vendas: db.vendas.filter(v => v.cliente_id === id).map(comItens).reverse(),
        pagamentos: db.pagamentos.filter(p => p.cliente_id === id).reverse() });
    },
    async receber(id, valor) {
      if (!cliente(id)) falha('Cliente não encontrado');
      if (!(valor > 0)) falha('Valor inválido');
      if (valor > saldo(id)) falha('O valor é maior do que o cliente deve');
      db.pagamentos.push({ id: novoId('pagamentos'), cliente_id: id, valor, criado_em: agora(), usuario: 'demonstração' });
      salvar();
    },
    async vender({ itens, pagamento, cliente_id, desconto = 0, recebido = null }) {
      if (!PAGAMENTOS.includes(pagamento)) falha('Forma de pagamento inválida');
      if (pagamento === 'fiado' && !cliente(cliente_id)) falha('Escolha o cliente para vender fiado');
      if (!itens?.length) falha('A venda não tem itens');
      const soma = new Map();
      for (const i of itens) soma.set(i.produto_id, r3((soma.get(i.produto_id) || 0) + r3(i.qtd)));
      const linhas = [...soma].sort((a, b) => a[0] - b[0]).map(([id, q]) => {
        if (!(q > 0)) falha('Quantidade inválida');
        const p = produtoAtivo(id);
        if (p.estoque < q) falha(`Estoque insuficiente: ${p.nome} (tem ${fmtQ(p.estoque)} ${p.unidade})`);
        return { p, q };
      });
      const subtotal = linhas.reduce((a, l) => a + totalLinha(l.q, l.p.preco), 0);
      desconto = desconto || 0;
      if (desconto < 0 || desconto > subtotal) falha('Desconto inválido');
      const total = subtotal - desconto;
      if (pagamento === 'dinheiro' && recebido != null && recebido < total) falha('O valor recebido é menor que o total');
      const id = novoId('vendas');
      for (const { p, q } of linhas) {
        p.estoque = r3(p.estoque - q);
        db.itens.push({ id: novoId('itens'), venda_id: id, produto_id: p.id, nome: p.nome, unidade: p.unidade,
          qtd: q, preco: p.preco, custo: p.custo, total: totalLinha(q, p.preco) });
      }
      db.vendas.push({ id, criado_em: agora(), pagamento, subtotal, desconto, total,
        recebido: pagamento === 'dinheiro' ? recebido : null, cliente_id: pagamento === 'fiado' ? cliente_id : null,
        vendedor: 'demonstração', cancelada: false, cancelada_em: null, cancelada_por: null });
      salvar(); return id;
    },
    async venda(id) { const v = db.vendas.find(x => x.id === id) || falha('Venda não encontrada'); return copia(comItens(v)); },
    async cancelar(id) {
      const v = db.vendas.find(x => x.id === id && !x.cancelada) || falha('Venda não encontrada ou já cancelada');
      v.cancelada = true; v.cancelada_em = agora(); v.cancelada_por = 'demonstração';
      for (const i of db.itens.filter(i => i.venda_id === id)) {
        const p = db.produtos.find(x => x.id === i.produto_id); if (p) p.estoque = r3(p.estoque + i.qtd);
      }
      salvar();
    },
    async vendasPeriodo(ini, fim) { return copia(noPeriodo(db.vendas, ini, fim).map(comItens)); },
    async pagamentosPeriodo(ini, fim) {
      return copia(noPeriodo(db.pagamentos, ini, fim).map(p => ({ ...p, clientes: { nome: cliente(p.cliente_id)?.nome } })));
    },
    async movimentosPeriodo(ini, fim) {
      return copia(noPeriodo(db.movimentos, ini, fim).map(m => {
        const p = db.produtos.find(x => x.id === m.produto_id); return { ...m, produtos: { nome: p?.nome, unidade: p?.unidade } };
      }));
    },
    async backup() {
      return copia({ produtos: db.produtos, clientes: db.clientes, vendas: db.vendas, venda_itens: db.itens,
        pagamentos: db.pagamentos, movimentos: db.movimentos });
    },
    async apagarDemo() { db = semente(); salvar(); },
  };
  return api;
}
