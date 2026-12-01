-- =====================================================================
--  ERP FLIPERAMADA TI — Banco de dados (Supabase / PostgreSQL)
--  Estrutura (DDL) + Regras de negócio + Funções RPC + Carga inicial (DML)
-- ---------------------------------------------------------------------
--  COMO USAR
--  1. Crie um projeto NOVO no Supabase (evita conflito de nomes como
--     "produtos" e "fornecedores" com outros projetos).
--  2. SQL Editor > New query > cole este arquivo inteiro > Run.
--
--  ARQUITETURA DE SEGURANÇA (RN-08, RNF-02, RNF-03)
--  - As tabelas ficam com RLS ativo e SEM acesso direto pelas chaves
--    anon/authenticated. Todo acesso passa por funções (supabase.rpc),
--    que validam sessão e perfil NO SERVIDOR.
--  - Cada função é uma transação atômica: se qualquer passo falhar
--    (ex.: estoque insuficiente), nada é gravado.
--  - Senhas com bcrypt (pgcrypto). Login devolve um token de sessão
--    (12 h) que deve ser enviado em todas as chamadas.
--
--  EXEMPLO NO FRONT-END (supabase-js)
--    const { data } = await supabase.rpc('fn_login', { p_login: 'caixa', p_senha: 'caixa123' })
--    const token = data.token
--    await supabase.rpc('fn_abrir_caixa', { p_token: token, p_valor_inicial: 100 })
--    await supabase.rpc('fn_registrar_venda', {
--      p_token: token,
--      p_itens: [{ produto_id: 1, quantidade: 10 }, { produto_id: 4, quantidade: 1 }],
--      p_pagamentos: [{ forma: 'PIX', valor: 10 }, { forma: 'Dinheiro', valor: 20 }]
--    })
--
--  USUÁRIOS DE TESTE (criados na carga inicial)
--    admin / admin123      -> Administrador
--    gerente / gerente123  -> Gerente
--    caixa / caixa123      -> Operador de Caixa
--    tecnico / tecnico123  -> Técnico
-- =====================================================================

create extension if not exists pgcrypto with schema extensions;

-- =====================================================================
-- 1. DOMÍNIOS
-- =====================================================================
create domain dm_forma_pagamento as varchar(20)
  check (value in ('Dinheiro', 'PIX', 'Cartão de Débito', 'Cartão de Crédito'));

-- =====================================================================
-- 2. GESTÃO DE PESSOAL
-- =====================================================================
create table perfis_acesso (
  id          smallint generated always as identity primary key,
  nome        varchar(30) not null unique,
  descricao   text
);

create table colaboradores (
  id             bigint generated always as identity primary key,
  nome           varchar(120) not null,
  cpf            char(11)     not null unique check (cpf ~ '^[0-9]{11}$'),
  cargo          varchar(60)  not null,
  telefone       varchar(20),
  email          varchar(120) unique,
  data_admissao  date         not null default current_date,
  salario_base   numeric(12,2) not null default 0 check (salario_base >= 0),
  perfil_id      smallint     not null references perfis_acesso(id),
  login          varchar(40)  not null unique check (login = lower(login)),
  senha_hash     text         not null,                 -- bcrypt (RN-08)
  ativo          boolean      not null default true,    -- exclusão lógica (RN-06)
  ultimo_acesso  timestamptz,
  criado_em      timestamptz  not null default now()
);

create table sessoes (
  token           uuid primary key default gen_random_uuid(),
  colaborador_id  bigint not null references colaboradores(id),
  criado_em       timestamptz not null default now(),
  expira_em       timestamptz not null default now() + interval '12 hours'
);

create table escalas_turnos (
  id              bigint generated always as identity primary key,
  colaborador_id  bigint not null references colaboradores(id),
  data            date   not null,
  turno           varchar(20) not null check (turno in ('Manhã', 'Tarde', 'Noite', 'Fim de Semana')),
  observacao      text,
  unique (colaborador_id, data, turno)
);

create table registros_ponto (
  id              bigint generated always as identity primary key,
  colaborador_id  bigint not null references colaboradores(id),
  entrada         timestamptz not null default now(),
  saida           timestamptz,
  check (saida is null or saida > entrada)
);
-- só um expediente em aberto por colaborador
create unique index ux_ponto_aberto on registros_ponto(colaborador_id) where saida is null;

-- =====================================================================
-- 3. ENTRADAS E ESTOQUE
-- =====================================================================
create table fornecedores (
  id            bigint generated always as identity primary key,
  razao_social  varchar(150) not null,
  documento     varchar(14)  not null unique check (documento ~ '^([0-9]{11}|[0-9]{14})$'), -- CPF ou CNPJ
  contato       varchar(100),
  telefone      varchar(20),
  email         varchar(120),
  categoria     varchar(40)  not null check (categoria in
                ('Bebidas', 'Snacks', 'Fichas/Créditos', 'Peças de Manutenção', 'Equipamentos', 'Serviços', 'Outros')),
  ativo         boolean      not null default true,
  criado_em     timestamptz  not null default now()
);

create table categorias_produto (
  id    smallint generated always as identity primary key,
  nome  varchar(40) not null unique
);

create table produtos (
  id              bigint generated always as identity primary key,
  codigo_interno  varchar(30)  not null unique,
  nome            varchar(120) not null,
  categoria_id    smallint     not null references categorias_produto(id),
  unidade_medida  varchar(10)  not null default 'UN' check (unidade_medida in ('UN', 'PCT', 'CX', 'M', 'KG', 'L')),
  preco_custo     numeric(12,2) not null default 0 check (preco_custo >= 0),
  preco_venda     numeric(12,2) not null default 0 check (preco_venda >= 0),
  estoque_atual   numeric(12,3) not null default 0 check (estoque_atual >= 0),   -- RN-02 garantido no banco
  estoque_minimo  numeric(12,3) not null default 0 check (estoque_minimo >= 0),
  vendavel        boolean      not null default true,   -- peças de manutenção = false (não aparecem no PDV)
  ativo           boolean      not null default true,
  criado_em       timestamptz  not null default now()
);

create table maquinas_arcade (
  id              bigint generated always as identity primary key,
  nome_jogo       varchar(120) not null,
  patrimonio      varchar(30)  not null unique,
  data_aquisicao  date,
  status          varchar(20)  not null default 'Ativa' check (status in ('Ativa', 'Em Manutenção', 'Inativa')),
  observacao      text,
  criado_em       timestamptz  not null default now()
);

create table entradas (
  id                bigint generated always as identity primary key,
  fornecedor_id     bigint not null references fornecedores(id),
  numero_documento  varchar(40),
  data_entrada      date   not null default current_date,
  valor_total       numeric(12,2) not null default 0 check (valor_total >= 0),
  observacao        text,
  colaborador_id    bigint not null references colaboradores(id),
  criado_em         timestamptz not null default now()
);

create table itens_entrada (
  id              bigint generated always as identity primary key,
  entrada_id      bigint not null references entradas(id),
  produto_id      bigint not null references produtos(id),
  quantidade      numeric(12,3) not null check (quantidade > 0),
  custo_unitario  numeric(12,2) not null check (custo_unitario >= 0)
);

-- =====================================================================
-- 4. CAIXA E VENDAS
-- =====================================================================
create table caixas (
  id                     bigint generated always as identity primary key,
  colaborador_id         bigint not null references colaboradores(id),
  aberto_em              timestamptz not null default now(),
  fechado_em             timestamptz,
  valor_inicial          numeric(12,2) not null check (valor_inicial >= 0),   -- fundo de troco
  valor_esperado         numeric(12,2),
  valor_contado          numeric(12,2),
  diferenca              numeric(12,2),
  status                 varchar(10) not null default 'Aberto' check (status in ('Aberto', 'Fechado')),
  observacao_fechamento  text,
  check ((status = 'Aberto' and fechado_em is null) or (status = 'Fechado' and fechado_em is not null)),
  check (coalesce(diferenca, 0) = 0 or nullif(trim(observacao_fechamento), '') is not null)   -- RN-05
);
-- RN-03: um único caixa aberto por operador
create unique index ux_caixa_aberto_por_operador on caixas(colaborador_id) where status = 'Aberto';

create table caixa_conferencias (
  caixa_id         bigint not null references caixas(id),
  forma_pagamento  dm_forma_pagamento not null,
  valor_esperado   numeric(12,2) not null,
  valor_contado    numeric(12,2) not null check (valor_contado >= 0),
  diferenca        numeric(12,2) generated always as (valor_contado - valor_esperado) stored,
  primary key (caixa_id, forma_pagamento)
);

create table vendas (
  id                       bigint generated always as identity primary key,
  caixa_id                 bigint not null references caixas(id),
  colaborador_id           bigint not null references colaboradores(id),
  data_venda               timestamptz not null default now(),
  subtotal                 numeric(12,2) not null default 0 check (subtotal >= 0),
  desconto                 numeric(12,2) not null default 0 check (desconto >= 0),
  total                    numeric(12,2) not null default 0 check (total >= 0),
  valor_pago               numeric(12,2) not null default 0 check (valor_pago >= 0),
  troco                    numeric(12,2) not null default 0 check (troco >= 0),
  desconto_autorizado_por  bigint references colaboradores(id),
  status                   varchar(12) not null default 'Concluída' check (status in ('Concluída', 'Cancelada')),
  cancelada_em             timestamptz,
  cancelada_por            bigint references colaboradores(id),
  motivo_cancelamento      text,
  check (desconto <= subtotal),
  check (total = subtotal - desconto),
  check (status <> 'Cancelada' or (cancelada_por is not null and nullif(trim(motivo_cancelamento), '') is not null))
);

create table itens_venda (
  id              bigint generated always as identity primary key,
  venda_id        bigint not null references vendas(id),
  produto_id      bigint not null references produtos(id),
  quantidade      numeric(12,3) not null check (quantidade > 0),
  preco_unitario  numeric(12,2) not null check (preco_unitario >= 0),   -- preço praticado na data
  subtotal        numeric(12,2) generated always as (round(quantidade * preco_unitario, 2)) stored
);

-- pagamento combinado (RF-17): uma venda pode ter várias formas
create table pagamentos_venda (
  id               bigint generated always as identity primary key,
  venda_id         bigint not null references vendas(id),
  forma_pagamento  dm_forma_pagamento not null,
  valor            numeric(12,2) not null check (valor > 0),
  unique (venda_id, forma_pagamento)
);

-- histórico unificado de estoque (RF-10)
create table movimentacoes_estoque (
  id              bigint generated always as identity primary key,
  produto_id      bigint not null references produtos(id),
  tipo            varchar(7)  not null check (tipo in ('Entrada', 'Saída')),
  motivo          varchar(20) not null check (motivo in
                  ('Compra', 'Venda', 'Manutenção', 'Perda', 'Vencimento', 'Avaria', 'Estorno', 'Ajuste')),
  quantidade      numeric(12,3) not null check (quantidade > 0),
  saldo_apos      numeric(12,3) not null check (saldo_apos >= 0),
  colaborador_id  bigint not null references colaboradores(id),
  autorizado_por  bigint references colaboradores(id),
  fornecedor_id   bigint references fornecedores(id),
  maquina_id      bigint references maquinas_arcade(id),
  entrada_id      bigint references entradas(id),
  venda_id        bigint references vendas(id),
  observacao      text,
  criado_em       timestamptz not null default now(),
  check (motivo <> 'Manutenção' or maquina_id is not null),                                   -- RN-07
  check (motivo not in ('Perda', 'Vencimento', 'Avaria', 'Ajuste', 'Estorno')
         or nullif(trim(observacao), '') is not null),                                        -- motivo obrigatório
  check ((motivo = 'Compra' and tipo = 'Entrada')
      or (motivo in ('Venda', 'Manutenção', 'Perda', 'Vencimento', 'Avaria') and tipo = 'Saída')
      or motivo in ('Estorno', 'Ajuste'))
);

create table movimentacoes_caixa (
  id               bigint generated always as identity primary key,
  caixa_id         bigint not null references caixas(id),
  tipo             varchar(12) not null check (tipo in ('Venda', 'Estorno', 'Sangria', 'Suprimento')),
  forma_pagamento  dm_forma_pagamento not null,
  valor            numeric(12,2) not null check (valor > 0),
  venda_id         bigint references vendas(id),
  colaborador_id   bigint not null references colaboradores(id),
  autorizado_por   bigint references colaboradores(id),
  justificativa    text,
  criado_em        timestamptz not null default now(),
  check (tipo not in ('Sangria', 'Suprimento')
         or (forma_pagamento = 'Dinheiro' and nullif(trim(justificativa), '') is not null)),   -- RF-18
  check (tipo not in ('Venda', 'Estorno') or venda_id is not null)
);

-- =====================================================================
-- 5. FINANCEIRO
-- =====================================================================
create table contas_financeiras (
  id               bigint generated always as identity primary key,
  tipo             varchar(7)   not null check (tipo in ('Pagar', 'Receber')),
  descricao        varchar(150) not null,
  categoria        varchar(30)  not null check (categoria in
                   ('Aluguel', 'Energia', 'Internet', 'Fornecedores', 'Folha de Pagamento',
                    'Manutenção', 'Impostos', 'Eventos', 'Outros')),
  fornecedor_id    bigint references fornecedores(id),
  entrada_id       bigint references entradas(id),
  valor            numeric(12,2) not null check (valor > 0),
  data_vencimento  date not null,
  data_pagamento   date,
  forma_pagamento  dm_forma_pagamento,
  status           varchar(10) not null default 'Pendente' check (status in ('Pendente', 'Pago', 'Cancelado')),
  colaborador_id   bigint not null references colaboradores(id),
  criado_em        timestamptz not null default now(),
  check ((status = 'Pago') = (data_pagamento is not null))
);

-- =====================================================================
-- 6. ÍNDICES (consultas de histórico e relatórios)
-- =====================================================================
create index ix_mov_estoque_produto_data on movimentacoes_estoque(produto_id, criado_em);
create index ix_mov_estoque_data         on movimentacoes_estoque(criado_em);
create index ix_mov_estoque_colaborador  on movimentacoes_estoque(colaborador_id);
create index ix_mov_caixa_caixa          on movimentacoes_caixa(caixa_id);
create index ix_vendas_data              on vendas(data_venda);
create index ix_vendas_caixa             on vendas(caixa_id);
create index ix_itens_venda_venda        on itens_venda(venda_id);
create index ix_contas_vencimento        on contas_financeiras(data_vencimento);
create index ix_contas_pagamento         on contas_financeiras(data_pagamento);
create index ix_sessoes_colaborador      on sessoes(colaborador_id);

-- =====================================================================
-- 7. GATILHOS DE INTEGRIDADE HISTÓRICA (RN-06)
-- =====================================================================
create or replace function fn_tg_bloquear_exclusao() returns trigger
language plpgsql as $$
begin
  raise exception 'RN-06: exclusão física proibida em "%". Use inativação ou cancelamento.', tg_table_name;
end $$;

create or replace function fn_tg_bloquear_alteracao() returns trigger
language plpgsql as $$
begin
  raise exception 'Registros de "%" são imutáveis (auditoria). Lance um estorno ou ajuste.', tg_table_name;
end $$;

do $$
declare t text;
begin
  foreach t in array array[
    'colaboradores', 'fornecedores', 'produtos', 'maquinas_arcade', 'entradas', 'itens_entrada',
    'caixas', 'caixa_conferencias', 'vendas', 'itens_venda', 'pagamentos_venda',
    'movimentacoes_estoque', 'movimentacoes_caixa', 'contas_financeiras', 'registros_ponto']
  loop
    execute format('create trigger tg_%s_sem_delete before delete on %I
                    for each row execute function fn_tg_bloquear_exclusao()', t, t);
  end loop;

  foreach t in array array[
    'movimentacoes_estoque', 'movimentacoes_caixa', 'itens_venda', 'pagamentos_venda',
    'itens_entrada', 'caixa_conferencias']
  loop
    execute format('create trigger tg_%s_imutavel before update on %I
                    for each row execute function fn_tg_bloquear_alteracao()', t, t);
  end loop;
end $$;

-- =====================================================================
-- 8. VIEWS
-- =====================================================================
create view vw_estoque with (security_invoker = true) as
select p.id, p.codigo_interno, p.nome, c.nome as categoria, p.unidade_medida,
       p.preco_custo, p.preco_venda, p.estoque_atual, p.estoque_minimo,
       (p.estoque_atual <= p.estoque_minimo) as abaixo_minimo,      -- RF-05
       p.vendavel, p.ativo
from produtos p
join categorias_produto c on c.id = p.categoria_id;

create view vw_contas_financeiras with (security_invoker = true) as
select cf.*,
       case when cf.status = 'Pendente'
             and cf.data_vencimento < (now() at time zone 'America/Sao_Paulo')::date
            then 'Atrasado' else cf.status end as status_atual,       -- "Atrasado" é calculado
       f.razao_social as fornecedor
from contas_financeiras cf
left join fornecedores f on f.id = cf.fornecedor_id;

create view vw_movimentacoes_estoque with (security_invoker = true) as
select m.id, m.criado_em, (m.criado_em at time zone 'America/Sao_Paulo')::date as data,
       m.produto_id, p.nome as produto, cp.nome as categoria,
       m.tipo, m.motivo, m.quantidade, m.saldo_apos,
       m.colaborador_id, c.nome as colaborador, a.nome as autorizado_por,
       f.razao_social as fornecedor, mq.nome_jogo as maquina, mq.patrimonio,
       m.venda_id, m.entrada_id, m.observacao
from movimentacoes_estoque m
join produtos p            on p.id = m.produto_id
join categorias_produto cp on cp.id = p.categoria_id
join colaboradores c       on c.id = m.colaborador_id
left join colaboradores a  on a.id = m.autorizado_por
left join fornecedores f   on f.id = m.fornecedor_id
left join maquinas_arcade mq on mq.id = m.maquina_id;

-- =====================================================================
-- 9. FUNÇÕES INTERNAS (sessão, perfil, autorização)
-- =====================================================================

-- Valida o token e (opcionalmente) o perfil. Administrador tem acesso total.
create or replace function fn_exigir_perfil(p_token uuid, p_perfis text[] default null)
returns bigint
language plpgsql security definer set search_path = public, extensions as $$
declare v_id bigint; v_perfil text;
begin
  select c.id, pa.nome into v_id, v_perfil
  from sessoes s
  join colaboradores c  on c.id = s.colaborador_id
  join perfis_acesso pa on pa.id = c.perfil_id
  where s.token = p_token and s.expira_em > now() and c.ativo;

  if v_id is null then
    raise exception 'Sessão inválida ou expirada. Faça login novamente.' using errcode = '28000';
  end if;
  if p_perfis is not null and v_perfil <> 'Administrador' and not (v_perfil = any(p_perfis)) then
    raise exception 'Acesso negado: o perfil "%" não tem permissão para esta operação.', v_perfil
      using errcode = '42501';
  end if;
  return v_id;
end $$;

create or replace function fn_perfil_de(p_colaborador_id bigint) returns text
language sql stable security definer set search_path = public, extensions as $$
  select pa.nome from colaboradores c join perfis_acesso pa on pa.id = c.perfil_id where c.id = p_colaborador_id;
$$;

-- RN-04: se o usuário não for Gerente/Admin, exige login e senha de quem autoriza.
create or replace function fn_autorizar(p_usuario bigint, p_login text, p_senha text)
returns bigint
language plpgsql security definer set search_path = public, extensions as $$
declare v_aut bigint;
begin
  if fn_perfil_de(p_usuario) in ('Administrador', 'Gerente') then
    return p_usuario;
  end if;
  if p_login is null or p_senha is null or p_senha = '' then
    raise exception 'RN-04: esta operação exige autorização de Gerente ou Administrador.' using errcode = '42501';
  end if;
  select c.id into v_aut
  from colaboradores c join perfis_acesso pa on pa.id = c.perfil_id
  where c.login = lower(trim(p_login)) and c.ativo
    and pa.nome in ('Administrador', 'Gerente')
    and c.senha_hash = crypt(p_senha, c.senha_hash);
  if v_aut is null then
    raise exception 'RN-04: autorização negada (credenciais inválidas ou sem alçada).' using errcode = '42501';
  end if;
  return v_aut;
end $$;

-- Saldo esperado do caixa por forma de pagamento
create or replace function fn_saldo_caixa(p_caixa_id bigint)
returns table (forma text, valor_esperado numeric)
language sql stable security definer set search_path = public, extensions as $$
  with formas(forma, ordem) as (
    values ('Dinheiro', 1), ('PIX', 2), ('Cartão de Débito', 3), ('Cartão de Crédito', 4)
  ),
  mov as (
    select m.forma_pagamento::text as forma,
           sum(case when m.tipo in ('Venda', 'Suprimento') then m.valor else -m.valor end) as total
    from movimentacoes_caixa m
    where m.caixa_id = p_caixa_id
    group by 1
  )
  select f.forma,
         (coalesce(mov.total, 0)
          + case when f.forma = 'Dinheiro'
                 then (select c.valor_inicial from caixas c where c.id = p_caixa_id) else 0 end)::numeric(12,2)
  from formas f
  left join mov on mov.forma = f.forma
  order by f.ordem;
$$;

-- =====================================================================
-- 10. RPC — AUTENTICAÇÃO (RF-13)
-- =====================================================================
create or replace function fn_login(p_login text, p_senha text)
returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare v record; v_token uuid;
begin
  -- senha nula ou vazia nunca é aceita (crypt(NULL) devolve NULL e burlaria a comparação)
  if p_login is null or p_senha is null or trim(p_login) = '' or p_senha = '' then
    raise exception 'Usuário ou senha inválidos.' using errcode = '28P01';
  end if;

  select c.id, c.nome, c.senha_hash, c.ativo, pa.nome as perfil into v
  from colaboradores c join perfis_acesso pa on pa.id = c.perfil_id
  where c.login = lower(trim(p_login));

  if not found or v.senha_hash is distinct from crypt(p_senha, v.senha_hash) then
    raise exception 'Usuário ou senha inválidos.' using errcode = '28P01';
  end if;
  if not v.ativo then
    raise exception 'Colaborador inativo: acesso bloqueado.' using errcode = '28000';
  end if;

  delete from sessoes where expira_em < now();
  insert into sessoes (colaborador_id) values (v.id) returning token into v_token;
  update colaboradores set ultimo_acesso = now() where id = v.id;

  return jsonb_build_object('token', v_token, 'colaborador_id', v.id, 'nome', v.nome, 'perfil', v.perfil);
end $$;

create or replace function fn_logout(p_token uuid) returns void
language sql security definer set search_path = public, extensions as $$
  delete from sessoes where token = p_token;
$$;

-- =====================================================================
-- 11. RPC — CADASTROS (inserção quando "id" é nulo; senão atualização parcial)
--     Para inativar: envie {"id": X, "ativo": false}
-- =====================================================================

-- RF-11 / RF-12 — somente Administrador
create or replace function fn_salvar_colaborador(p_token uuid, p_dados jsonb)
returns bigint
language plpgsql security definer set search_path = public, extensions as $$
declare
  v_user   bigint := fn_exigir_perfil(p_token, array['Administrador']);
  v_id     bigint := (p_dados->>'id')::bigint;
  v_perfil smallint;
begin
  if p_dados ? 'perfil' then
    select id into v_perfil from perfis_acesso where nome = p_dados->>'perfil';
    if v_perfil is null then raise exception 'Perfil inválido: %', p_dados->>'perfil'; end if;
  end if;
  if p_dados ? 'senha' and coalesce(length(p_dados->>'senha'), 0) < 6 then
    raise exception 'A senha deve ter ao menos 6 caracteres.';
  end if;

  if v_id is null then
    if v_perfil is null then raise exception 'Informe o perfil do colaborador.'; end if;
    if p_dados->>'senha' is null then raise exception 'Informe a senha inicial.'; end if;
    insert into colaboradores (nome, cpf, cargo, telefone, email, data_admissao, salario_base,
                               perfil_id, login, senha_hash)
    values (p_dados->>'nome',
            regexp_replace(p_dados->>'cpf', '\D', '', 'g'),
            p_dados->>'cargo',
            p_dados->>'telefone',
            nullif(lower(p_dados->>'email'), ''),
            coalesce((p_dados->>'data_admissao')::date, current_date),
            coalesce((p_dados->>'salario_base')::numeric, 0),
            v_perfil,
            lower(trim(p_dados->>'login')),
            crypt(p_dados->>'senha', gen_salt('bf', 10)))
    returning id into v_id;
  else
    if v_id = v_user and (p_dados->>'ativo')::boolean is false then
      raise exception 'Você não pode inativar o próprio usuário.';
    end if;
    update colaboradores set
      nome          = coalesce(p_dados->>'nome', nome),
      cpf           = coalesce(regexp_replace(p_dados->>'cpf', '\D', '', 'g'), cpf),
      cargo         = coalesce(p_dados->>'cargo', cargo),
      telefone      = coalesce(p_dados->>'telefone', telefone),
      email         = coalesce(nullif(lower(p_dados->>'email'), ''), email),
      data_admissao = coalesce((p_dados->>'data_admissao')::date, data_admissao),
      salario_base  = coalesce((p_dados->>'salario_base')::numeric, salario_base),
      perfil_id     = coalesce(v_perfil, perfil_id),
      login         = coalesce(lower(trim(p_dados->>'login')), login),
      senha_hash    = case when p_dados->>'senha' is not null
                           then crypt(p_dados->>'senha', gen_salt('bf', 10)) else senha_hash end,
      ativo         = coalesce((p_dados->>'ativo')::boolean, ativo)
    where id = v_id;
    if not found then raise exception 'Colaborador % não encontrado.', v_id; end if;
    if (p_dados->>'ativo')::boolean is false then
      delete from sessoes where colaborador_id = v_id;   -- derruba sessões do inativado
    end if;
  end if;
  return v_id;
end $$;

-- RF-01
create or replace function fn_salvar_fornecedor(p_token uuid, p_dados jsonb)
returns bigint
language plpgsql security definer set search_path = public, extensions as $$
declare v_id bigint := (p_dados->>'id')::bigint;
begin
  perform fn_exigir_perfil(p_token, array['Gerente']);
  if v_id is null then
    insert into fornecedores (razao_social, documento, contato, telefone, email, categoria)
    values (p_dados->>'razao_social', regexp_replace(p_dados->>'documento', '\D', '', 'g'),
            p_dados->>'contato', p_dados->>'telefone', p_dados->>'email', p_dados->>'categoria')
    returning id into v_id;
  else
    update fornecedores set
      razao_social = coalesce(p_dados->>'razao_social', razao_social),
      documento    = coalesce(regexp_replace(p_dados->>'documento', '\D', '', 'g'), documento),
      contato      = coalesce(p_dados->>'contato', contato),
      telefone     = coalesce(p_dados->>'telefone', telefone),
      email        = coalesce(p_dados->>'email', email),
      categoria    = coalesce(p_dados->>'categoria', categoria),
      ativo        = coalesce((p_dados->>'ativo')::boolean, ativo)
    where id = v_id;
    if not found then raise exception 'Fornecedor % não encontrado.', v_id; end if;
  end if;
  return v_id;
end $$;

-- RF-02 (o estoque NÃO é editável aqui: só muda por movimentação)
create or replace function fn_salvar_produto(p_token uuid, p_dados jsonb)
returns bigint
language plpgsql security definer set search_path = public, extensions as $$
declare v_id bigint := (p_dados->>'id')::bigint; v_cat smallint;
begin
  perform fn_exigir_perfil(p_token, array['Gerente']);
  if p_dados ? 'categoria' then
    select id into v_cat from categorias_produto where nome = p_dados->>'categoria';
    if v_cat is null then raise exception 'Categoria inválida: %', p_dados->>'categoria'; end if;
  end if;
  if v_id is null then
    if v_cat is null then raise exception 'Informe a categoria do produto.'; end if;
    insert into produtos (codigo_interno, nome, categoria_id, unidade_medida, preco_custo, preco_venda,
                          estoque_minimo, vendavel)
    values (upper(p_dados->>'codigo_interno'), p_dados->>'nome', v_cat,
            coalesce(p_dados->>'unidade_medida', 'UN'),
            coalesce((p_dados->>'preco_custo')::numeric, 0),
            coalesce((p_dados->>'preco_venda')::numeric, 0),
            coalesce((p_dados->>'estoque_minimo')::numeric, 0),
            coalesce((p_dados->>'vendavel')::boolean, p_dados->>'categoria' <> 'Peças de Manutenção'))
    returning id into v_id;
  else
    update produtos set
      codigo_interno = coalesce(upper(p_dados->>'codigo_interno'), codigo_interno),
      nome           = coalesce(p_dados->>'nome', nome),
      categoria_id   = coalesce(v_cat, categoria_id),
      unidade_medida = coalesce(p_dados->>'unidade_medida', unidade_medida),
      preco_custo    = coalesce((p_dados->>'preco_custo')::numeric, preco_custo),
      preco_venda    = coalesce((p_dados->>'preco_venda')::numeric, preco_venda),
      estoque_minimo = coalesce((p_dados->>'estoque_minimo')::numeric, estoque_minimo),
      vendavel       = coalesce((p_dados->>'vendavel')::boolean, vendavel),
      ativo          = coalesce((p_dados->>'ativo')::boolean, ativo)
    where id = v_id;
    if not found then raise exception 'Produto % não encontrado.', v_id; end if;
  end if;
  return v_id;
end $$;

-- RF-04 (inativar = status 'Inativa')
create or replace function fn_salvar_maquina(p_token uuid, p_dados jsonb)
returns bigint
language plpgsql security definer set search_path = public, extensions as $$
declare v_id bigint := (p_dados->>'id')::bigint;
begin
  perform fn_exigir_perfil(p_token, array['Gerente', 'Técnico']);
  if v_id is null then
    insert into maquinas_arcade (nome_jogo, patrimonio, data_aquisicao, status, observacao)
    values (p_dados->>'nome_jogo', upper(p_dados->>'patrimonio'), (p_dados->>'data_aquisicao')::date,
            coalesce(p_dados->>'status', 'Ativa'), p_dados->>'observacao')
    returning id into v_id;
  else
    update maquinas_arcade set
      nome_jogo      = coalesce(p_dados->>'nome_jogo', nome_jogo),
      patrimonio     = coalesce(upper(p_dados->>'patrimonio'), patrimonio),
      data_aquisicao = coalesce((p_dados->>'data_aquisicao')::date, data_aquisicao),
      status         = coalesce(p_dados->>'status', status),
      observacao     = coalesce(p_dados->>'observacao', observacao)
    where id = v_id;
    if not found then raise exception 'Máquina % não encontrada.', v_id; end if;
  end if;
  return v_id;
end $$;

-- =====================================================================
-- 12. RPC — ESCALAS E PONTO (RF-14, RF-15)
-- =====================================================================
create or replace function fn_salvar_escala(p_token uuid, p_colaborador_id bigint, p_data date,
                                            p_turno text, p_observacao text default null)
returns bigint
language plpgsql security definer set search_path = public, extensions as $$
declare v_id bigint;
begin
  perform fn_exigir_perfil(p_token, array['Gerente']);
  if not exists (select 1 from colaboradores where id = p_colaborador_id and ativo) then
    raise exception 'Colaborador inexistente ou inativo.';
  end if;
  insert into escalas_turnos (colaborador_id, data, turno, observacao)
  values (p_colaborador_id, p_data, p_turno, p_observacao)
  on conflict (colaborador_id, data, turno) do update set observacao = excluded.observacao
  returning id into v_id;
  return v_id;
end $$;

-- escalas são planejamento (não histórico), por isso podem ser removidas
create or replace function fn_excluir_escala(p_token uuid, p_escala_id bigint) returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
  perform fn_exigir_perfil(p_token, array['Gerente']);
  delete from escalas_turnos where id = p_escala_id;
end $$;

-- alterna entre início e fim de expediente
create or replace function fn_registrar_ponto(p_token uuid)
returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare v_user bigint := fn_exigir_perfil(p_token); v_id bigint;
begin
  update registros_ponto set saida = now()
  where colaborador_id = v_user and saida is null
  returning id into v_id;
  if v_id is not null then
    return jsonb_build_object('acao', 'Fim de expediente', 'registro_id', v_id, 'horario', now());
  end if;
  insert into registros_ponto (colaborador_id) values (v_user) returning id into v_id;
  return jsonb_build_object('acao', 'Início de expediente', 'registro_id', v_id, 'horario', now());
end $$;

-- =====================================================================
-- 13. RPC — ENTRADAS E SAÍDAS DE ESTOQUE (RF-03, RF-08)
-- =====================================================================

-- p_itens: [{"produto_id":1,"quantidade":100,"custo_unitario":0.35}, ...]
-- Se p_vencimento for informado, gera automaticamente a conta a pagar.
create or replace function fn_registrar_entrada(
  p_token uuid, p_fornecedor_id bigint, p_itens jsonb,
  p_numero_documento text default null, p_data_entrada date default null,
  p_vencimento date default null, p_observacao text default null)
returns bigint
language plpgsql security definer set search_path = public, extensions as $$
declare
  v_user    bigint := fn_exigir_perfil(p_token, array['Gerente']);
  v_forn    record;
  v_entrada bigint;
  v_item    record;
  v_saldo   numeric;
  v_total   numeric(12,2) := 0;
begin
  select id, razao_social, ativo into v_forn from fornecedores where id = p_fornecedor_id;
  if not found or not v_forn.ativo then raise exception 'Fornecedor inexistente ou inativo.'; end if;
  if p_itens is null or jsonb_typeof(p_itens) <> 'array' or jsonb_array_length(p_itens) = 0 then
    raise exception 'Informe ao menos um item na entrada.';
  end if;

  insert into entradas (fornecedor_id, numero_documento, data_entrada, observacao, colaborador_id)
  values (p_fornecedor_id, p_numero_documento,
          coalesce(p_data_entrada, (now() at time zone 'America/Sao_Paulo')::date), p_observacao, v_user)
  returning id into v_entrada;

  for v_item in
    select (e->>'produto_id')::bigint as produto_id, (e->>'quantidade')::numeric as quantidade,
           (e->>'custo_unitario')::numeric as custo_unitario
    from jsonb_array_elements(p_itens) e
  loop
    if v_item.quantidade is null or v_item.quantidade <= 0 then raise exception 'Quantidade inválida na entrada.'; end if;
    if v_item.custo_unitario is null or v_item.custo_unitario < 0 then raise exception 'Custo unitário inválido.'; end if;

    update produtos
       set estoque_atual = estoque_atual + v_item.quantidade, preco_custo = v_item.custo_unitario
     where id = v_item.produto_id and ativo
    returning estoque_atual into v_saldo;
    if v_saldo is null then raise exception 'Produto % inexistente ou inativo.', v_item.produto_id; end if;

    insert into itens_entrada (entrada_id, produto_id, quantidade, custo_unitario)
    values (v_entrada, v_item.produto_id, v_item.quantidade, v_item.custo_unitario);

    insert into movimentacoes_estoque (produto_id, tipo, motivo, quantidade, saldo_apos, colaborador_id,
                                       fornecedor_id, entrada_id)
    values (v_item.produto_id, 'Entrada', 'Compra', v_item.quantidade, v_saldo, v_user, p_fornecedor_id, v_entrada);

    v_total := v_total + round(v_item.quantidade * v_item.custo_unitario, 2);
    v_saldo := null;
  end loop;

  update entradas set valor_total = v_total where id = v_entrada;

  if p_vencimento is not null and v_total > 0 then
    insert into contas_financeiras (tipo, descricao, categoria, fornecedor_id, entrada_id, valor,
                                    data_vencimento, colaborador_id)
    values ('Pagar', 'Compra ' || coalesce(p_numero_documento, '#' || v_entrada) || ' - ' || v_forn.razao_social,
            'Fornecedores', p_fornecedor_id, v_entrada, v_total, p_vencimento, v_user);
  end if;
  return v_entrada;
end $$;

-- Saídas internas: Manutenção (Técnico, exige máquina) ou Perda/Vencimento/Avaria (exige alçada)
create or replace function fn_saida_estoque(
  p_token uuid, p_produto_id bigint, p_quantidade numeric, p_motivo text,
  p_maquina_id bigint default null, p_observacao text default null,
  p_login_autorizador text default null, p_senha_autorizador text default null)
returns bigint
language plpgsql security definer set search_path = public, extensions as $$
declare v_user bigint; v_aut bigint; v_prod record; v_maq record; v_mov bigint;
begin
  if p_motivo = 'Manutenção' then
    v_user := fn_exigir_perfil(p_token, array['Gerente', 'Técnico']);
    if p_maquina_id is null then raise exception 'RN-07: informe a máquina atendida.'; end if;
    select id, status into v_maq from maquinas_arcade where id = p_maquina_id;
    if not found then raise exception 'Máquina % não encontrada.', p_maquina_id; end if;
    if v_maq.status = 'Inativa' then raise exception 'Máquina inativa não pode receber manutenção.'; end if;
  elsif p_motivo in ('Perda', 'Vencimento', 'Avaria') then
    v_user := fn_exigir_perfil(p_token, array['Gerente', 'Técnico', 'Operador de Caixa']);
    if nullif(trim(p_observacao), '') is null then raise exception 'Descreva o motivo da baixa.'; end if;
    v_aut := fn_autorizar(v_user, p_login_autorizador, p_senha_autorizador);   -- baixa = ajuste (RN-04)
  else
    raise exception 'Motivo inválido. Use Manutenção, Perda, Vencimento ou Avaria.';
  end if;

  if p_quantidade is null or p_quantidade <= 0 then raise exception 'Quantidade inválida.'; end if;

  select p.id, p.nome, p.estoque_atual, p.ativo, c.nome as categoria into v_prod
  from produtos p join categorias_produto c on c.id = p.categoria_id
  where p.id = p_produto_id
  for update of p;
  if not found or not v_prod.ativo then raise exception 'Produto inexistente ou inativo.'; end if;
  if p_motivo = 'Manutenção' and v_prod.categoria <> 'Peças de Manutenção' then
    raise exception 'Só peças de manutenção podem ser baixadas para máquinas.';
  end if;
  if v_prod.estoque_atual < p_quantidade then
    raise exception 'RN-02: estoque insuficiente de "%" (disponível: %, solicitado: %).',
      v_prod.nome, v_prod.estoque_atual, p_quantidade;
  end if;

  update produtos set estoque_atual = estoque_atual - p_quantidade where id = p_produto_id;

  insert into movimentacoes_estoque (produto_id, tipo, motivo, quantidade, saldo_apos, colaborador_id,
                                     autorizado_por, maquina_id, observacao)
  values (p_produto_id, 'Saída', p_motivo, p_quantidade, v_prod.estoque_atual - p_quantidade, v_user,
          v_aut, p_maquina_id, p_observacao)
  returning id into v_mov;
  return v_mov;
end $$;

-- Ajuste manual de inventário (contagem física) — RN-04: Gerente/Admin
create or replace function fn_ajustar_estoque(p_token uuid, p_produto_id bigint, p_nova_quantidade numeric,
                                              p_observacao text)
returns bigint
language plpgsql security definer set search_path = public, extensions as $$
declare v_user bigint := fn_exigir_perfil(p_token, array['Gerente']); v_atual numeric; v_dif numeric; v_mov bigint;
begin
  if nullif(trim(p_observacao), '') is null then raise exception 'Informe o motivo do ajuste.'; end if;
  if p_nova_quantidade is null or p_nova_quantidade < 0 then raise exception 'Quantidade inválida.'; end if;

  select estoque_atual into v_atual from produtos where id = p_produto_id and ativo for update;
  if not found then raise exception 'Produto inexistente ou inativo.'; end if;
  v_dif := p_nova_quantidade - v_atual;
  if v_dif = 0 then raise exception 'O saldo informado é igual ao atual.'; end if;

  update produtos set estoque_atual = p_nova_quantidade where id = p_produto_id;
  insert into movimentacoes_estoque (produto_id, tipo, motivo, quantidade, saldo_apos, colaborador_id,
                                     autorizado_por, observacao)
  values (p_produto_id, case when v_dif > 0 then 'Entrada' else 'Saída' end, 'Ajuste', abs(v_dif),
          p_nova_quantidade, v_user, v_user, p_observacao)
  returning id into v_mov;
  return v_mov;
end $$;

-- =====================================================================
-- 14. RPC — CAIXA (RF-16, RF-18, RF-19)
-- =====================================================================
create or replace function fn_abrir_caixa(p_token uuid, p_valor_inicial numeric)
returns bigint
language plpgsql security definer set search_path = public, extensions as $$
declare v_user bigint := fn_exigir_perfil(p_token, array['Gerente', 'Operador de Caixa']); v_id bigint;
begin
  select id into v_id from caixas where colaborador_id = v_user and status = 'Aberto';
  if v_id is not null then raise exception 'RN-03: você já possui o caixa #% aberto.', v_id; end if;
  if p_valor_inicial is null or p_valor_inicial < 0 then raise exception 'Valor inicial inválido.'; end if;

  insert into caixas (colaborador_id, valor_inicial) values (v_user, p_valor_inicial) returning id into v_id;
  return v_id;
end $$;

-- Resumo do caixa aberto do usuário logado (para a tela do PDV)
create or replace function fn_resumo_caixa(p_token uuid)
returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare v_user bigint := fn_exigir_perfil(p_token); v_cx record;
begin
  select * into v_cx from caixas where colaborador_id = v_user and status = 'Aberto';
  if not found then return jsonb_build_object('aberto', false); end if;
  return jsonb_build_object(
    'aberto', true, 'caixa_id', v_cx.id, 'aberto_em', v_cx.aberto_em, 'valor_inicial', v_cx.valor_inicial,
    'qtd_vendas', (select count(*) from vendas where caixa_id = v_cx.id and status = 'Concluída'),
    'saldos', (select jsonb_agg(jsonb_build_object('forma', s.forma, 'valor_esperado', s.valor_esperado))
               from fn_saldo_caixa(v_cx.id) s));
end $$;

-- Sangria (exige alçada) e Suprimento
create or replace function fn_movimentar_caixa(
  p_token uuid, p_tipo text, p_valor numeric, p_justificativa text,
  p_login_autorizador text default null, p_senha_autorizador text default null)
returns bigint
language plpgsql security definer set search_path = public, extensions as $$
declare
  v_user  bigint := fn_exigir_perfil(p_token, array['Gerente', 'Operador de Caixa']);
  v_caixa bigint; v_aut bigint; v_dinheiro numeric; v_id bigint;
begin
  select id into v_caixa from caixas where colaborador_id = v_user and status = 'Aberto' for update;
  if v_caixa is null then raise exception 'RN-01: não há caixa aberto para este operador.'; end if;
  if p_tipo not in ('Sangria', 'Suprimento') then raise exception 'Tipo inválido: use Sangria ou Suprimento.'; end if;
  if p_valor is null or p_valor <= 0 then raise exception 'Valor inválido.'; end if;
  if nullif(trim(p_justificativa), '') is null then raise exception 'A justificativa é obrigatória.'; end if;

  if p_tipo = 'Sangria' then
    v_aut := fn_autorizar(v_user, p_login_autorizador, p_senha_autorizador);   -- RN-04
    select s.valor_esperado into v_dinheiro from fn_saldo_caixa(v_caixa) s where s.forma = 'Dinheiro';
    if p_valor > v_dinheiro then
      raise exception 'Sangria (R$ %) maior que o dinheiro disponível no caixa (R$ %).', p_valor, v_dinheiro;
    end if;
  end if;

  insert into movimentacoes_caixa (caixa_id, tipo, forma_pagamento, valor, colaborador_id, autorizado_por, justificativa)
  values (v_caixa, p_tipo, 'Dinheiro', p_valor, v_user, v_aut, p_justificativa)
  returning id into v_id;
  return v_id;
end $$;

-- p_contagem: {"Dinheiro": 250.00, "PIX": 80.00, "Cartão de Débito": 0, "Cartão de Crédito": 35.00}
create or replace function fn_fechar_caixa(p_token uuid, p_contagem jsonb, p_observacao text default null)
returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare
  v_user  bigint := fn_exigir_perfil(p_token, array['Gerente', 'Operador de Caixa']);
  v_caixa bigint; r record; v_contado numeric;
  v_esp numeric := 0; v_cont numeric := 0; v_diverg boolean := false;
begin
  select id into v_caixa from caixas where colaborador_id = v_user and status = 'Aberto' for update;
  if v_caixa is null then raise exception 'Não há caixa aberto para fechar.'; end if;

  for r in select * from fn_saldo_caixa(v_caixa) loop
    v_contado := coalesce((p_contagem->>r.forma)::numeric, 0);
    if v_contado < 0 then raise exception 'Valor contado inválido para %.', r.forma; end if;
    insert into caixa_conferencias (caixa_id, forma_pagamento, valor_esperado, valor_contado)
    values (v_caixa, r.forma, r.valor_esperado, v_contado);
    v_esp  := v_esp + r.valor_esperado;
    v_cont := v_cont + v_contado;
    if v_contado <> r.valor_esperado then v_diverg := true; end if;
  end loop;

  if v_diverg and nullif(trim(p_observacao), '') is null then
    raise exception 'RN-05: há diferença entre o valor esperado e o contado. Informe uma observação explicativa.';
  end if;

  update caixas set status = 'Fechado', fechado_em = now(), valor_esperado = v_esp, valor_contado = v_cont,
                    diferenca = v_cont - v_esp, observacao_fechamento = p_observacao
  where id = v_caixa;

  return jsonb_build_object(
    'caixa_id', v_caixa, 'valor_esperado', v_esp, 'valor_contado', v_cont, 'diferenca', v_cont - v_esp,
    'situacao', case when v_cont > v_esp then 'Sobra' when v_cont < v_esp then 'Quebra' else 'Conferido' end,
    'conferencia', (select jsonb_agg(to_jsonb(cc) - 'caixa_id') from caixa_conferencias cc where cc.caixa_id = v_caixa));
end $$;

-- =====================================================================
-- 15. RPC — VENDAS (RF-06, RF-07, RF-09, RF-17)
-- =====================================================================
-- p_itens:      [{"produto_id": 1, "quantidade": 10}, ...]
-- p_pagamentos: [{"forma": "PIX", "valor": 10}, {"forma": "Dinheiro", "valor": 20}]
-- Desconto acima de 10% do subtotal exige autorização de Gerente/Admin.
create or replace function fn_registrar_venda(
  p_token uuid, p_itens jsonb, p_pagamentos jsonb,
  p_desconto numeric default 0,
  p_login_autorizador text default null, p_senha_autorizador text default null)
returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare
  v_user     bigint := fn_exigir_perfil(p_token, array['Gerente', 'Operador de Caixa']);
  v_caixa    bigint; v_venda bigint; v_aut bigint;
  v_item     record; v_prod record; v_pag record;
  v_subtotal numeric(12,2) := 0; v_total numeric(12,2); v_pago numeric(12,2) := 0;
  v_dinheiro numeric(12,2) := 0; v_troco numeric(12,2); v_liquido numeric(12,2);
begin
  -- RN-01
  select id into v_caixa from caixas where colaborador_id = v_user and status = 'Aberto';
  if v_caixa is null then raise exception 'RN-01: abra o caixa antes de registrar vendas.'; end if;

  if p_itens is null or jsonb_typeof(p_itens) <> 'array' or jsonb_array_length(p_itens) = 0 then
    raise exception 'Informe ao menos um item na venda.';
  end if;
  p_desconto := coalesce(p_desconto, 0);
  if p_desconto < 0 then raise exception 'Desconto inválido.'; end if;

  insert into vendas (caixa_id, colaborador_id) values (v_caixa, v_user) returning id into v_venda;

  -- itens + baixa automática de estoque (RF-07)
  for v_item in
    select (e->>'produto_id')::bigint as produto_id, (e->>'quantidade')::numeric as quantidade
    from jsonb_array_elements(p_itens) e
  loop
    if v_item.quantidade is null or v_item.quantidade <= 0 then raise exception 'Quantidade inválida.'; end if;

    select id, nome, preco_venda, estoque_atual, vendavel, ativo into v_prod
    from produtos where id = v_item.produto_id
    for update;                                     -- trava a linha: evita venda simultânea do mesmo saldo
    if not found or not v_prod.ativo then
      raise exception 'Produto % não encontrado ou inativo.', v_item.produto_id;
    end if;
    if not v_prod.vendavel then raise exception 'O item "%" não é vendido no balcão.', v_prod.nome; end if;
    if v_prod.estoque_atual < v_item.quantidade then          -- RN-02
      raise exception 'RN-02: estoque insuficiente de "%" (disponível: %, solicitado: %).',
        v_prod.nome, v_prod.estoque_atual, v_item.quantidade;
    end if;

    update produtos set estoque_atual = estoque_atual - v_item.quantidade where id = v_prod.id;

    insert into itens_venda (venda_id, produto_id, quantidade, preco_unitario)
    values (v_venda, v_prod.id, v_item.quantidade, v_prod.preco_venda);

    insert into movimentacoes_estoque (produto_id, tipo, motivo, quantidade, saldo_apos, colaborador_id, venda_id)
    values (v_prod.id, 'Saída', 'Venda', v_item.quantidade, v_prod.estoque_atual - v_item.quantidade, v_user, v_venda);

    v_subtotal := v_subtotal + round(v_item.quantidade * v_prod.preco_venda, 2);
  end loop;

  -- desconto
  if p_desconto > v_subtotal then raise exception 'O desconto não pode ser maior que o subtotal.'; end if;
  if p_desconto > round(v_subtotal * 0.10, 2) then
    v_aut := fn_autorizar(v_user, p_login_autorizador, p_senha_autorizador);
  elsif p_desconto > 0 then
    v_aut := v_user;
  end if;
  v_total := v_subtotal - p_desconto;

  -- pagamentos (RF-17)
  if p_pagamentos is null or jsonb_typeof(p_pagamentos) <> 'array' then p_pagamentos := '[]'::jsonb; end if;
  for v_pag in
    select e->>'forma' as forma, sum((e->>'valor')::numeric) as valor
    from jsonb_array_elements(p_pagamentos) e group by 1
  loop
    if v_pag.forma is null or v_pag.forma not in ('Dinheiro', 'PIX', 'Cartão de Débito', 'Cartão de Crédito') then
      raise exception 'Forma de pagamento inválida: %', v_pag.forma;
    end if;
    if v_pag.valor is null or v_pag.valor <= 0 then raise exception 'Valor de pagamento inválido.'; end if;
    insert into pagamentos_venda (venda_id, forma_pagamento, valor) values (v_venda, v_pag.forma, v_pag.valor);
    v_pago := v_pago + v_pag.valor;
    if v_pag.forma = 'Dinheiro' then v_dinheiro := v_pag.valor; end if;
  end loop;

  if v_pago < v_total then
    raise exception 'Pagamento insuficiente: total R$ %, pago R$ %.', v_total, v_pago;
  end if;
  v_troco := v_pago - v_total;
  if v_troco > v_dinheiro then
    raise exception 'Troco só pode ser dado sobre pagamento em dinheiro.';
  end if;

  -- lançamento no caixa (valor líquido por forma; troco sai do dinheiro)
  for v_pag in select forma_pagamento::text as forma, valor from pagamentos_venda where venda_id = v_venda loop
    v_liquido := v_pag.valor - case when v_pag.forma = 'Dinheiro' then v_troco else 0 end;
    if v_liquido > 0 then
      insert into movimentacoes_caixa (caixa_id, tipo, forma_pagamento, valor, venda_id, colaborador_id)
      values (v_caixa, 'Venda', v_pag.forma, v_liquido, v_venda, v_user);
    end if;
  end loop;

  update vendas set subtotal = v_subtotal, desconto = p_desconto, total = v_total,
                    valor_pago = v_pago, troco = v_troco, desconto_autorizado_por = v_aut
  where id = v_venda;

  return jsonb_build_object('venda_id', v_venda, 'subtotal', v_subtotal, 'desconto', p_desconto,
                            'total', v_total, 'valor_pago', v_pago, 'troco', v_troco);
end $$;

-- RF-09: cancela a venda, devolve o estoque e estorna o caixa (RN-04)
create or replace function fn_cancelar_venda(
  p_token uuid, p_venda_id bigint, p_motivo text,
  p_login_autorizador text default null, p_senha_autorizador text default null)
returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare
  v_user bigint := fn_exigir_perfil(p_token, array['Gerente', 'Operador de Caixa']);
  v_aut bigint; v_venda record; v_item record; v_mov record; v_saldo numeric;
begin
  v_aut := fn_autorizar(v_user, p_login_autorizador, p_senha_autorizador);
  if nullif(trim(p_motivo), '') is null then raise exception 'Informe a justificativa do cancelamento.'; end if;

  select v.id, v.caixa_id, v.status, c.status as status_caixa into v_venda
  from vendas v join caixas c on c.id = v.caixa_id
  where v.id = p_venda_id
  for update of v;
  if not found then raise exception 'Venda % não encontrada.', p_venda_id; end if;
  if v_venda.status = 'Cancelada' then raise exception 'Esta venda já foi cancelada.'; end if;
  if v_venda.status_caixa <> 'Aberto' then
    raise exception 'O caixa desta venda já foi fechado. Registre o reembolso em Contas a Pagar.';
  end if;

  for v_item in select produto_id, quantidade from itens_venda where venda_id = p_venda_id loop
    update produtos set estoque_atual = estoque_atual + v_item.quantidade
    where id = v_item.produto_id returning estoque_atual into v_saldo;
    insert into movimentacoes_estoque (produto_id, tipo, motivo, quantidade, saldo_apos, colaborador_id,
                                       autorizado_por, venda_id, observacao)
    values (v_item.produto_id, 'Entrada', 'Estorno', v_item.quantidade, v_saldo, v_user, v_aut, p_venda_id,
            'Cancelamento da venda #' || p_venda_id || ': ' || p_motivo);
  end loop;

  for v_mov in select forma_pagamento, valor from movimentacoes_caixa where venda_id = p_venda_id and tipo = 'Venda' loop
    insert into movimentacoes_caixa (caixa_id, tipo, forma_pagamento, valor, venda_id, colaborador_id,
                                     autorizado_por, justificativa)
    values (v_venda.caixa_id, 'Estorno', v_mov.forma_pagamento, v_mov.valor, p_venda_id, v_user, v_aut, p_motivo);
  end loop;

  update vendas set status = 'Cancelada', cancelada_em = now(), cancelada_por = v_aut, motivo_cancelamento = p_motivo
  where id = p_venda_id;

  return jsonb_build_object('venda_id', p_venda_id, 'status', 'Cancelada', 'autorizado_por', v_aut);
end $$;

-- =====================================================================
-- 16. RPC — CONTAS A PAGAR / RECEBER (RF-20)
-- =====================================================================
create or replace function fn_salvar_conta(p_token uuid, p_dados jsonb)
returns bigint
language plpgsql security definer set search_path = public, extensions as $$
declare v_user bigint := fn_exigir_perfil(p_token, array['Gerente']); v_id bigint := (p_dados->>'id')::bigint;
        v_status text;
begin
  if v_id is null then
    insert into contas_financeiras (tipo, descricao, categoria, fornecedor_id, valor, data_vencimento, colaborador_id)
    values (p_dados->>'tipo', p_dados->>'descricao', p_dados->>'categoria', (p_dados->>'fornecedor_id')::bigint,
            (p_dados->>'valor')::numeric, (p_dados->>'data_vencimento')::date, v_user)
    returning id into v_id;
  else
    select status into v_status from contas_financeiras where id = v_id for update;
    if v_status is null then raise exception 'Conta % não encontrada.', v_id; end if;
    if v_status <> 'Pendente' then raise exception 'Só contas pendentes podem ser alteradas.'; end if;
    if p_dados->>'status' is not null and p_dados->>'status' <> 'Cancelado' then
      raise exception 'Use fn_baixar_conta para registrar pagamento.';
    end if;
    update contas_financeiras set
      descricao       = coalesce(p_dados->>'descricao', descricao),
      categoria       = coalesce(p_dados->>'categoria', categoria),
      fornecedor_id   = coalesce((p_dados->>'fornecedor_id')::bigint, fornecedor_id),
      valor           = coalesce((p_dados->>'valor')::numeric, valor),
      data_vencimento = coalesce((p_dados->>'data_vencimento')::date, data_vencimento),
      status          = coalesce(p_dados->>'status', status)
    where id = v_id;
  end if;
  return v_id;
end $$;

create or replace function fn_baixar_conta(p_token uuid, p_conta_id bigint,
                                           p_data_pagamento date default null, p_forma text default null)
returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
  perform fn_exigir_perfil(p_token, array['Gerente']);
  update contas_financeiras
     set status = 'Pago',
         data_pagamento = coalesce(p_data_pagamento, (now() at time zone 'America/Sao_Paulo')::date),
         forma_pagamento = p_forma
   where id = p_conta_id and status = 'Pendente';
  if not found then raise exception 'Conta inexistente ou não está pendente.'; end if;
end $$;

-- =====================================================================
-- 17. RPC — CONSULTAS E RELATÓRIOS (RF-05, RF-10, RF-21)
-- =====================================================================

-- Listagens: 'produtos' | 'maquinas' | 'escalas' | 'fornecedores' | 'colaboradores' | 'contas' | 'caixas'
create or replace function fn_listar(p_token uuid, p_recurso text)
returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare r jsonb;
begin
  case p_recurso
    when 'produtos' then
      perform fn_exigir_perfil(p_token);
      select jsonb_agg(to_jsonb(v) order by v.categoria, v.nome) into r from vw_estoque v;
    when 'maquinas' then
      perform fn_exigir_perfil(p_token);
      select jsonb_agg(to_jsonb(m) order by m.nome_jogo) into r from maquinas_arcade m;
    when 'escalas' then
      perform fn_exigir_perfil(p_token);
      select jsonb_agg(to_jsonb(e) || jsonb_build_object('colaborador', c.nome) order by e.data, e.turno) into r
      from escalas_turnos e join colaboradores c on c.id = e.colaborador_id;
    when 'fornecedores' then
      perform fn_exigir_perfil(p_token, array['Gerente']);
      select jsonb_agg(to_jsonb(f) order by f.razao_social) into r from fornecedores f;
    when 'colaboradores' then
      perform fn_exigir_perfil(p_token, array['Gerente']);
      select jsonb_agg((to_jsonb(c) - 'senha_hash') || jsonb_build_object('perfil', pa.nome) order by c.nome) into r
      from colaboradores c join perfis_acesso pa on pa.id = c.perfil_id;
    when 'contas' then
      perform fn_exigir_perfil(p_token, array['Gerente']);
      select jsonb_agg(to_jsonb(v) order by v.data_vencimento) into r from vw_contas_financeiras v;
    when 'caixas' then
      perform fn_exigir_perfil(p_token, array['Gerente']);
      select jsonb_agg(to_jsonb(cx) || jsonb_build_object('operador', c.nome) order by cx.aberto_em desc) into r
      from caixas cx join colaboradores c on c.id = cx.colaborador_id;
    else
      raise exception 'Recurso desconhecido: %', p_recurso;
  end case;
  return coalesce(r, '[]'::jsonb);
end $$;

-- RF-10: histórico filtrado (todos os filtros são opcionais)
create or replace function fn_historico_movimentacoes(
  p_token uuid, p_inicio date default null, p_fim date default null,
  p_produto_id bigint default null, p_tipo text default null, p_colaborador_id bigint default null)
returns setof vw_movimentacoes_estoque
language plpgsql security definer set search_path = public, extensions as $$
begin
  perform fn_exigir_perfil(p_token, array['Gerente']);
  return query
  select * from vw_movimentacoes_estoque v
  where (p_inicio is null or v.data >= p_inicio)
    and (p_fim is null or v.data <= p_fim)
    and (p_produto_id is null or v.produto_id = p_produto_id)
    and (p_tipo is null or v.tipo = p_tipo)
    and (p_colaborador_id is null or v.colaborador_id = p_colaborador_id)
  order by v.criado_em desc;
end $$;

-- RF-21: fluxo de caixa por 'dia' | 'semana' | 'mes'
create or replace function fn_fluxo_caixa(p_token uuid, p_inicio date, p_fim date, p_agrupamento text default 'dia')
returns table (periodo date, total_vendido numeric, outras_receitas numeric, total_despesas numeric, saldo_liquido numeric)
language plpgsql security definer set search_path = public, extensions as $$
declare v_unid text;
begin
  perform fn_exigir_perfil(p_token, array['Gerente']);
  v_unid := case lower(p_agrupamento) when 'dia' then 'day' when 'semana' then 'week'
                                      when 'mes' then 'month' when 'mês' then 'month' end;
  if v_unid is null then raise exception 'Agrupamento inválido: use dia, semana ou mes.'; end if;

  return query
  with lanc as (
    select (v.data_venda at time zone 'America/Sao_Paulo')::date as dia,
           v.total as vendido, 0::numeric as receita, 0::numeric as despesa
    from vendas v
    where v.status = 'Concluída'
      and (v.data_venda at time zone 'America/Sao_Paulo')::date between p_inicio and p_fim
    union all
    select cf.data_pagamento, 0,
           case when cf.tipo = 'Receber' then cf.valor else 0 end,
           case when cf.tipo = 'Pagar'   then cf.valor else 0 end
    from contas_financeiras cf
    where cf.status = 'Pago' and cf.data_pagamento between p_inicio and p_fim
  )
  select date_trunc(v_unid, l.dia::timestamp)::date,
         sum(l.vendido), sum(l.receita), sum(l.despesa),
         sum(l.vendido + l.receita - l.despesa)
  from lanc l
  group by 1
  order by 1;
end $$;

-- =====================================================================
-- 18. PERMISSÕES (Supabase): nada de acesso direto às tabelas
-- =====================================================================
do $$
declare t text;
begin
  foreach t in array array[
    'perfis_acesso', 'colaboradores', 'sessoes', 'escalas_turnos', 'registros_ponto', 'fornecedores',
    'categorias_produto', 'produtos', 'maquinas_arcade', 'entradas', 'itens_entrada', 'caixas',
    'caixa_conferencias', 'vendas', 'itens_venda', 'pagamentos_venda', 'movimentacoes_estoque',
    'movimentacoes_caixa', 'contas_financeiras']
  loop
    execute format('alter table %I enable row level security', t);
    execute format('revoke all on %I from anon, authenticated', t);
  end loop;
end $$;

revoke all on vw_estoque, vw_contas_financeiras, vw_movimentacoes_estoque from anon, authenticated;

-- funções internas não podem ser chamadas pela API
revoke execute on function fn_exigir_perfil(uuid, text[]), fn_perfil_de(bigint),
  fn_autorizar(bigint, text, text), fn_saldo_caixa(bigint),
  fn_tg_bloquear_exclusao(), fn_tg_bloquear_alteracao()
from public, anon, authenticated;

-- =====================================================================
-- 19. CARGA INICIAL (DML / Seed)
-- =====================================================================
insert into perfis_acesso (nome, descricao) values
  ('Administrador',     'Acesso total ao sistema'),
  ('Gerente',           'Operações, estornos, sangrias, ajustes e relatórios'),
  ('Operador de Caixa', 'PDV e caixa'),
  ('Técnico',           'Máquinas e saídas de peças para manutenção');

insert into categorias_produto (nome) values
  ('Fichas/Créditos'), ('Bebidas'), ('Snacks'), ('Peças de Manutenção');

insert into colaboradores (nome, cpf, cargo, telefone, email, data_admissao, salario_base, perfil_id, login, senha_hash)
select x.nome, x.cpf, x.cargo, x.telefone, x.email, x.admissao::date, x.salario,
       (select id from perfis_acesso where nome = x.perfil), x.login,
       extensions.crypt(x.senha, extensions.gen_salt('bf', 10))
from (values
  ('Administrador do Sistema', '52998224725', 'Sócio-proprietário', '(55) 99900-0001', 'admin@fliperamada.com',   '2024-01-10', 0.00,    'Administrador',     'admin',   'admin123'),
  ('Marina Costa',             '39053344705', 'Gerente',            '(55) 99900-0002', 'marina@fliperamada.com',  '2024-02-01', 3200.00, 'Gerente',           'gerente', 'gerente123'),
  ('Lucas Pereira',            '15350946056', 'Operador de Caixa',  '(55) 99900-0003', 'lucas@fliperamada.com',   '2024-06-15', 1850.00, 'Operador de Caixa', 'caixa',   'caixa123'),
  ('Rafael Souza',             '86288366757', 'Técnico de Arcade',  '(55) 99900-0004', 'rafael@fliperamada.com',  '2024-03-20', 2400.00, 'Técnico',           'tecnico', 'tecnico123')
) as x(nome, cpf, cargo, telefone, email, admissao, salario, perfil, login, senha);

insert into fornecedores (razao_social, documento, contato, telefone, email, categoria) values
  ('Distribuidora Gelada Ltda',         '11222333000181', 'Carlos', '(55) 3312-1000', 'vendas@gelada.com.br',   'Bebidas'),
  ('Snack Mix Alimentos Ltda',          '45997418000153', 'Paula',  '(55) 3312-2000', 'pedidos@snackmix.com.br','Snacks'),
  ('Arcade Parts Brasil Ltda',          '12345678000195', 'Diego',  '(11) 4002-3000', 'contato@arcadeparts.com','Peças de Manutenção'),
  ('Fichas & Tokens Comércio Ltda',     '11444777000161', 'Renata', '(51) 3030-4000', 'renata@fichastokens.com','Fichas/Créditos');

insert into produtos (codigo_interno, nome, categoria_id, unidade_medida, preco_custo, preco_venda, estoque_minimo, vendavel)
select x.codigo, x.nome, (select id from categorias_produto where nome = x.categoria), x.unidade,
       x.custo, x.venda, x.minimo, x.categoria <> 'Peças de Manutenção'
from (values
  ('FIC-001', 'Ficha avulsa',                     'Fichas/Créditos',     'UN',  0.35,  1.00, 200),
  ('FIC-012', 'Pacote 12 fichas',                 'Fichas/Créditos',     'PCT', 4.00, 10.00, 20),
  ('CRD-020', 'Cartão de créditos R$ 20',         'Fichas/Créditos',     'UN',  1.50, 20.00, 15),
  ('BEB-001', 'Refrigerante lata 350 ml',         'Bebidas',             'UN',  2.80,  6.00, 24),
  ('BEB-002', 'Água mineral 500 ml',              'Bebidas',             'UN',  1.20,  4.00, 24),
  ('BEB-003', 'Energético 269 ml',                'Bebidas',             'UN',  4.50, 10.00, 12),
  ('SNK-001', 'Salgadinho 45 g',                  'Snacks',              'UN',  2.50,  6.00, 20),
  ('SNK-002', 'Chocolate 40 g',                   'Snacks',              'UN',  2.20,  5.00, 20),
  ('PEC-001', 'Botão arcade 30 mm',               'Peças de Manutenção', 'UN',  6.00,  0.00, 10),
  ('PEC-002', 'Manche (joystick) 8 direções',     'Peças de Manutenção', 'UN', 45.00,  0.00, 3),
  ('PEC-003', 'Fonte chaveada 12 V / 5 V',        'Peças de Manutenção', 'UN', 85.00,  0.00, 2),
  ('PEC-004', 'Cabo chicote JAMMA',               'Peças de Manutenção', 'UN', 38.00,  0.00, 2)
) as x(codigo, nome, categoria, unidade, custo, venda, minimo);

insert into maquinas_arcade (nome_jogo, patrimonio, data_aquisicao, status) values
  ('Street Fighter II',            'ARC-001', '2023-05-10', 'Ativa'),
  ('Pac-Man',                      'ARC-002', '2023-05-10', 'Ativa'),
  ('Metal Slug',                   'ARC-003', '2023-08-22', 'Ativa'),
  ('The King of Fighters 98',      'ARC-004', '2024-01-15', 'Ativa'),
  ('Tekken 3',                     'ARC-005', '2024-04-03', 'Em Manutenção'),
  ('Mortal Kombat II',             'ARC-006', '2022-11-30', 'Inativa');

-- Estoque inicial lançado pelas próprias funções (gera histórico e contas a pagar)
do $$
declare
  v_tok uuid := (fn_login('admin', 'admin123')->>'token')::uuid;
  v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  perform fn_registrar_entrada(v_tok, (select id from fornecedores where documento = '11444777000161'),
    (select jsonb_agg(jsonb_build_object('produto_id', p.id, 'quantidade', x.q, 'custo_unitario', x.c))
       from (values ('FIC-001', 1000, 0.35), ('FIC-012', 60, 4.00), ('CRD-020', 30, 1.50)) x(cod, q, c)
       join produtos p on p.codigo_interno = x.cod),
    'NF 1001', v_hoje - 5, v_hoje + 25);

  perform fn_registrar_entrada(v_tok, (select id from fornecedores where documento = '11222333000181'),
    (select jsonb_agg(jsonb_build_object('produto_id', p.id, 'quantidade', x.q, 'custo_unitario', x.c))
       from (values ('BEB-001', 48, 2.80), ('BEB-002', 36, 1.20), ('BEB-003', 8, 4.50)) x(cod, q, c)
       join produtos p on p.codigo_interno = x.cod),
    'NF 2045', v_hoje - 4, v_hoje + 10);

  perform fn_registrar_entrada(v_tok, (select id from fornecedores where documento = '45997418000153'),
    (select jsonb_agg(jsonb_build_object('produto_id', p.id, 'quantidade', x.q, 'custo_unitario', x.c))
       from (values ('SNK-001', 40, 2.50), ('SNK-002', 30, 2.20)) x(cod, q, c)
       join produtos p on p.codigo_interno = x.cod),
    'NF 3310', v_hoje - 4, v_hoje + 10);

  perform fn_registrar_entrada(v_tok, (select id from fornecedores where documento = '12345678000195'),
    (select jsonb_agg(jsonb_build_object('produto_id', p.id, 'quantidade', x.q, 'custo_unitario', x.c))
       from (values ('PEC-001', 25, 6.00), ('PEC-002', 4, 45.00), ('PEC-003', 1, 85.00), ('PEC-004', 3, 38.00)) x(cod, q, c)
       join produtos p on p.codigo_interno = x.cod),
    'NF 7781', v_hoje - 3, v_hoje + 30);

  -- despesas fixas
  perform fn_salvar_conta(v_tok, jsonb_build_object('tipo', 'Pagar', 'descricao', 'Aluguel do salão',
          'categoria', 'Aluguel', 'valor', 2500, 'data_vencimento', v_hoje + 5));
  perform fn_salvar_conta(v_tok, jsonb_build_object('tipo', 'Pagar', 'descricao', 'Conta de energia',
          'categoria', 'Energia', 'valor', 680.40, 'data_vencimento', v_hoje - 2));      -- aparece como Atrasado
  perform fn_salvar_conta(v_tok, jsonb_build_object('tipo', 'Pagar', 'descricao', 'Internet fibra 500 Mb',
          'categoria', 'Internet', 'valor', 129.90, 'data_vencimento', v_hoje + 12));
  perform fn_salvar_conta(v_tok, jsonb_build_object('tipo', 'Receber', 'descricao', 'Festa de aniversário (reserva do salão)',
          'categoria', 'Eventos', 'valor', 450, 'data_vencimento', v_hoje + 7));

  -- escalas da semana
  perform fn_salvar_escala(v_tok, (select id from colaboradores where login = 'caixa'),   v_hoje,     'Tarde');
  perform fn_salvar_escala(v_tok, (select id from colaboradores where login = 'gerente'), v_hoje,     'Tarde');
  perform fn_salvar_escala(v_tok, (select id from colaboradores where login = 'tecnico'), v_hoje,     'Manhã');
  perform fn_salvar_escala(v_tok, (select id from colaboradores where login = 'caixa'),   v_hoje + 1, 'Noite');
  perform fn_salvar_escala(v_tok, (select id from colaboradores where login = 'gerente'), v_hoje + 5, 'Fim de Semana');

  perform fn_logout(v_tok);
end $$;

-- Fim do script. Teste rápido no SQL Editor:
--   select fn_login('caixa', 'caixa123');
