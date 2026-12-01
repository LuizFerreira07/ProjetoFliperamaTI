-- =====================================================================
-- CORREÇÃO DE SEGURANÇA: senha nula/vazia era aceita no login.
-- Rode este arquivo UMA vez no SQL Editor do Supabase (não apaga dados).
-- =====================================================================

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

-- teste: deve dar erro "Usuário ou senha inválidos."
-- select fn_login('admin', null);
