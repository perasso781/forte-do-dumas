-- =====================================================================
--  Sistema da loja: banco de dados
--  Cole este arquivo inteiro no Supabase (SQL Editor > New query) e
--  clique em Run. Pode rodar de novo sem perder dados.
--
--  ANTES DE RODAR: troque o e-mail no final do arquivo pelo e-mail de
--  quem vai usar o sistema. Só quem estiver na tabela "equipe" entra.
-- =====================================================================

-- ---------- Tabelas ----------
-- Dinheiro é guardado em centavos (inteiro): R$ 42,90 = 4290.
-- Quantidades aceitam até 3 casas (2,5 m; 0,750 kg).

create table if not exists equipe (
  email text primary key
);

create table if not exists produtos (
  id bigint generated always as identity primary key,
  nome text not null check (length(trim(nome)) > 0),
  categoria text not null default '',
  unidade text not null default 'un',
  preco integer not null check (preco >= 0),
  custo integer not null default 0 check (custo >= 0),
  estoque numeric(12,3) not null default 0 check (estoque >= 0),
  estoque_minimo numeric(12,3) not null default 0 check (estoque_minimo >= 0),
  ativo boolean not null default true,
  criado_em timestamptz not null default now()
);
create unique index if not exists produtos_nome_unico on produtos (lower(nome)) where ativo;

create table if not exists clientes (
  id bigint generated always as identity primary key,
  nome text not null check (length(trim(nome)) > 0),
  telefone text not null default '',
  criado_em timestamptz not null default now()
);
create unique index if not exists clientes_nome_unico on clientes (lower(nome));

create table if not exists vendas (
  id bigint generated always as identity primary key,
  criado_em timestamptz not null default now(),
  pagamento text not null check (pagamento in ('dinheiro','pix','debito','credito','fiado')),
  subtotal integer not null,
  desconto integer not null default 0,
  total integer not null,
  recebido integer,
  cliente_id bigint references clientes(id),
  vendedor text not null default '',
  cancelada boolean not null default false,
  cancelada_em timestamptz,
  cancelada_por text
);
create index if not exists vendas_data on vendas (criado_em);
create index if not exists vendas_cliente on vendas (cliente_id);

create table if not exists venda_itens (
  id bigint generated always as identity primary key,
  venda_id bigint not null references vendas(id),
  produto_id bigint not null references produtos(id),
  nome text not null,
  unidade text not null,
  qtd numeric(12,3) not null check (qtd > 0),
  preco integer not null,
  custo integer not null,
  total integer not null
);
create index if not exists venda_itens_venda on venda_itens (venda_id);
create index if not exists venda_itens_produto on venda_itens (produto_id);

create table if not exists pagamentos (
  id bigint generated always as identity primary key,
  cliente_id bigint not null references clientes(id),
  valor integer not null check (valor > 0),
  criado_em timestamptz not null default now(),
  usuario text not null default ''
);
create index if not exists pagamentos_cliente on pagamentos (cliente_id);
create index if not exists pagamentos_data on pagamentos (criado_em);

-- Entradas de mercadoria e ajustes de contagem
create table if not exists movimentos (
  id bigint generated always as identity primary key,
  produto_id bigint not null references produtos(id),
  tipo text not null check (tipo in ('entrada','ajuste')),
  qtd numeric(12,3) not null,
  custo integer,
  criado_em timestamptz not null default now(),
  usuario text not null default ''
);
create index if not exists movimentos_data on movimentos (criado_em);

create or replace view clientes_saldo with (security_invoker = true) as
select c.*,
  coalesce((select sum(v.total) from vendas v
            where v.cliente_id = c.id and v.pagamento = 'fiado' and not v.cancelada), 0)
  - coalesce((select sum(p.valor) from pagamentos p where p.cliente_id = c.id), 0) as saldo
from clientes c;

-- ---------- Quem pode usar ----------
create or replace function eh_equipe() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from equipe where lower(email) = lower(coalesce(auth.jwt() ->> 'email', '')));
$$;

create or replace function usuario_atual() returns text
language sql stable as $$ select coalesce(auth.jwt() ->> 'email', '') $$;

create or replace function exigir_equipe() returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if not eh_equipe() then raise exception 'Acesso não autorizado'; end if;
end $$;

-- ---------- Venda (tudo ou nada) ----------
create or replace function registrar_venda(
  p_itens jsonb, p_pagamento text, p_cliente_id bigint default null,
  p_desconto integer default 0, p_recebido integer default null
) returns bigint
language plpgsql security definer set search_path = public as $$
declare
  v_id bigint;
  v_sub bigint := 0;
  v_linha bigint;
  v_prod produtos%rowtype;
  r record;
begin
  perform exigir_equipe();
  if p_pagamento is null or p_pagamento not in ('dinheiro','pix','debito','credito','fiado') then
    raise exception 'Forma de pagamento inválida';
  end if;
  if p_pagamento = 'fiado' and (p_cliente_id is null or not exists (select 1 from clientes where id = p_cliente_id)) then
    raise exception 'Escolha o cliente para vender fiado';
  end if;
  if p_itens is null or jsonb_typeof(p_itens) <> 'array' or jsonb_array_length(p_itens) = 0 then
    raise exception 'A venda não tem itens';
  end if;

  insert into vendas (pagamento, subtotal, desconto, total, vendedor,
                      cliente_id)
  values (p_pagamento, 0, 0, 0, usuario_atual(),
          case when p_pagamento = 'fiado' then p_cliente_id end)
  returning id into v_id;

  -- itens repetidos são somados; a ordem por id evita travamento entre dois caixas
  for r in
    select (x ->> 'produto_id')::bigint as produto_id,
           sum(round((x ->> 'qtd')::numeric, 3)) as qtd
    from jsonb_array_elements(p_itens) x
    group by 1 order by 1
  loop
    if r.qtd is null or r.qtd <= 0 then raise exception 'Quantidade inválida'; end if;

    -- só baixa se houver estoque suficiente (seguro com vendas ao mesmo tempo)
    update produtos set estoque = estoque - r.qtd
     where id = r.produto_id and ativo and estoque >= r.qtd
    returning * into v_prod;

    if not found then
      select * into v_prod from produtos where id = r.produto_id;
      if not found or not v_prod.ativo then raise exception 'Produto não encontrado'; end if;
      raise exception 'Estoque insuficiente: % (tem % %)', v_prod.nome,
        replace(trim_scale(v_prod.estoque)::text, '.', ','), v_prod.unidade;
    end if;

    v_linha := round(r.qtd * v_prod.preco);
    insert into venda_itens (venda_id, produto_id, nome, unidade, qtd, preco, custo, total)
    values (v_id, v_prod.id, v_prod.nome, v_prod.unidade, r.qtd, v_prod.preco, v_prod.custo, v_linha);
    v_sub := v_sub + v_linha;
  end loop;

  if coalesce(p_desconto, 0) < 0 or coalesce(p_desconto, 0) > v_sub then
    raise exception 'Desconto inválido';
  end if;
  if p_pagamento = 'dinheiro' and p_recebido is not null and p_recebido < v_sub - coalesce(p_desconto, 0) then
    raise exception 'O valor recebido é menor que o total';
  end if;

  update vendas set subtotal = v_sub,
                    desconto = coalesce(p_desconto, 0),
                    total = v_sub - coalesce(p_desconto, 0),
                    recebido = case when p_pagamento = 'dinheiro' then p_recebido end
   where id = v_id;
  return v_id;
end $$;

create or replace function cancelar_venda(p_venda_id bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform exigir_equipe();
  update vendas set cancelada = true, cancelada_em = now(), cancelada_por = usuario_atual()
   where id = p_venda_id and not cancelada;
  if not found then raise exception 'Venda não encontrada ou já cancelada'; end if;

  update produtos p set estoque = p.estoque + i.qtd
    from (select produto_id, sum(qtd) as qtd from venda_itens
           where venda_id = p_venda_id group by produto_id) i
   where p.id = i.produto_id;
end $$;

-- ---------- Fiado ----------
create or replace function receber_fiado(p_cliente_id bigint, p_valor integer) returns void
language plpgsql security definer set search_path = public as $$
declare v_saldo bigint;
begin
  perform exigir_equipe();
  perform 1 from clientes where id = p_cliente_id for update;
  if not found then raise exception 'Cliente não encontrado'; end if;
  if p_valor is null or p_valor <= 0 then raise exception 'Valor inválido'; end if;
  select saldo into v_saldo from clientes_saldo where id = p_cliente_id;
  if p_valor > v_saldo then raise exception 'O valor é maior do que o cliente deve'; end if;
  insert into pagamentos (cliente_id, valor, usuario) values (p_cliente_id, p_valor, usuario_atual());
end $$;

-- ---------- Estoque ----------
create or replace function entrada_estoque(p_produto_id bigint, p_qtd numeric, p_custo integer default null)
returns void
language plpgsql security definer set search_path = public as $$
begin
  perform exigir_equipe();
  if p_qtd is null or round(p_qtd, 3) <= 0 then raise exception 'Quantidade inválida'; end if;
  if p_custo is not null and p_custo < 0 then raise exception 'Preço de custo inválido'; end if;
  update produtos set estoque = estoque + round(p_qtd, 3), custo = coalesce(p_custo, custo)
   where id = p_produto_id and ativo;
  if not found then raise exception 'Produto não encontrado'; end if;
  insert into movimentos (produto_id, tipo, qtd, custo, usuario)
  values (p_produto_id, 'entrada', round(p_qtd, 3), p_custo, usuario_atual());
end $$;

create or replace function ajustar_estoque(p_produto_id bigint, p_novo numeric) returns void
language plpgsql security definer set search_path = public as $$
declare v_atual numeric;
begin
  perform exigir_equipe();
  if p_novo is null or p_novo < 0 then raise exception 'Quantidade inválida'; end if;
  select estoque into v_atual from produtos where id = p_produto_id and ativo for update;
  if not found then raise exception 'Produto não encontrado'; end if;
  update produtos set estoque = round(p_novo, 3) where id = p_produto_id;
  insert into movimentos (produto_id, tipo, qtd, usuario)
  values (p_produto_id, 'ajuste', round(p_novo, 3) - v_atual, usuario_atual());
end $$;

-- ---------- Segurança ----------
-- Sem login: nada. Com login fora da equipe: nada.
-- Vendas, itens, pagamentos e movimentos só mudam pelas funções acima.
alter table equipe      enable row level security;
alter table produtos    enable row level security;
alter table clientes    enable row level security;
alter table vendas      enable row level security;
alter table venda_itens enable row level security;
alter table pagamentos  enable row level security;
alter table movimentos  enable row level security;

drop policy if exists equipe_le on produtos;
drop policy if exists equipe_cria on produtos;
drop policy if exists equipe_edita on produtos;
create policy equipe_le    on produtos for select to authenticated using ((select eh_equipe()));
create policy equipe_cria  on produtos for insert to authenticated with check ((select eh_equipe()));
create policy equipe_edita on produtos for update to authenticated using ((select eh_equipe())) with check ((select eh_equipe()));

drop policy if exists equipe_le on clientes;
drop policy if exists equipe_cria on clientes;
drop policy if exists equipe_edita on clientes;
create policy equipe_le    on clientes for select to authenticated using ((select eh_equipe()));
create policy equipe_cria  on clientes for insert to authenticated with check ((select eh_equipe()));
create policy equipe_edita on clientes for update to authenticated using ((select eh_equipe())) with check ((select eh_equipe()));

drop policy if exists equipe_le on vendas;
drop policy if exists equipe_le on venda_itens;
drop policy if exists equipe_le on pagamentos;
drop policy if exists equipe_le on movimentos;
create policy equipe_le on vendas      for select to authenticated using ((select eh_equipe()));
create policy equipe_le on venda_itens for select to authenticated using ((select eh_equipe()));
create policy equipe_le on pagamentos  for select to authenticated using ((select eh_equipe()));
create policy equipe_le on movimentos  for select to authenticated using ((select eh_equipe()));

revoke all on equipe, produtos, clientes, vendas, venda_itens, pagamentos, movimentos, clientes_saldo
  from anon, authenticated;
grant select on produtos, clientes, vendas, venda_itens, pagamentos, movimentos, clientes_saldo to authenticated;
grant insert on produtos, clientes to authenticated;
grant update (nome, categoria, unidade, preco, custo, estoque_minimo, ativo) on produtos to authenticated;
grant update (nome, telefone) on clientes to authenticated;

revoke execute on function eh_equipe(), usuario_atual(), exigir_equipe(),
  registrar_venda(jsonb, text, bigint, integer, integer), cancelar_venda(bigint),
  receber_fiado(bigint, integer), entrada_estoque(bigint, numeric, integer),
  ajustar_estoque(bigint, numeric)
  from public, anon;
grant execute on function eh_equipe(), registrar_venda(jsonb, text, bigint, integer, integer),
  cancelar_venda(bigint), receber_fiado(bigint, integer),
  entrada_estoque(bigint, numeric, integer), ajustar_estoque(bigint, numeric)
  to authenticated;

-- ---------- Equipe ----------
-- Troque pelo(s) e-mail(s) de quem vai usar. Para mais pessoas, repita a linha:
--   ('outra.pessoa@email.com'),
insert into equipe (email) values
  ('seu-email@exemplo.com')
on conflict do nothing;
