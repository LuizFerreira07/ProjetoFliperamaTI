/**
 * Camada de acesso a dados: uma função por RPC do banco.
 * Nenhuma tela acessa o Supabase diretamente — tudo passa por aqui.
 */
import { supabase } from './supabase';

export class ErroApi extends Error {
    codigo;
    constructor(mensagem, codigo) {
        super(mensagem);
        this.name = 'ErroApi';
        this.codigo = codigo;
    }
}

let tokenAtual = null;
let aoExpirarSessao = () => { };

export function configurarSessao(token, aoExpirar) {
    tokenAtual = token;
    aoExpirarSessao = aoExpirar;
}

/** Erro de alçada: a operação precisa de credenciais de Gerente/Administrador */
export function precisaAutorizacao(e) {
    return e instanceof ErroApi && e.message.startsWith('RN-04: esta operação exige');
}

async function rpc(funcao, args = {}, comToken = true) {
    const params = comToken ? { p_token: tokenAtual, ...args } : args;
    const { data, error } = await supabase.rpc(funcao, params);
    if (error) {
        const mensagem = error.message || 'Erro inesperado ao falar com o servidor.';
        if (comToken && mensagem.startsWith('Sessão inválida'))
            aoExpirarSessao();
        throw new ErroApi(mensagem, error.code);
    }
    return data;
}

const aut = (a) => a ? { p_login_autorizador: a.login, p_senha_autorizador: a.senha } : {};

// ---------- Autenticação ----------
export function login(usuario, senha) {
    if (!usuario?.trim() || !senha)
        return Promise.reject(new ErroApi('Informe usuário e senha.'));
    return rpc('fn_login', { p_login: usuario.trim(), p_senha: senha }, false);
}

export const logout = () => rpc('fn_logout');
export function listar(recurso) {
    return rpc('fn_listar', { p_recurso: recurso });
}

// ---------- Cadastros (sem id = novo; com id = atualização parcial) ----------
export const salvarColaborador = (dados) => rpc('fn_salvar_colaborador', { p_dados: dados });
export const salvarFornecedor = (dados) => rpc('fn_salvar_fornecedor', { p_dados: dados });
export const salvarProduto = (dados) => rpc('fn_salvar_produto', { p_dados: dados });
export const salvarMaquina = (dados) => rpc('fn_salvar_maquina', { p_dados: dados });
export const salvarConta = (dados) => rpc('fn_salvar_conta', { p_dados: dados });

// ---------- Escalas e ponto ----------
export const salvarEscala = (colaboradorId, data, turno, observacao) => rpc('fn_salvar_escala', {
    p_colaborador_id: colaboradorId, p_data: data, p_turno: turno, p_observacao: observacao || null,
});

export const excluirEscala = (escalaId) => rpc('fn_excluir_escala', { p_escala_id: escalaId });

export const registrarPonto = () => rpc('fn_registrar_ponto');

// ---------- Estoque ----------
export const registrarEntrada = (e) => rpc('fn_registrar_entrada', {
    p_fornecedor_id: e.fornecedorId,
    p_itens: e.itens,
    p_numero_documento: e.numeroDocumento || null,
    p_data_entrada: e.dataEntrada || null,
    p_vencimento: e.vencimento || null,
    p_observacao: e.observacao || null,
});

export const saidaEstoque = (s, a) => rpc('fn_saida_estoque', {
    p_produto_id: s.produtoId,
    p_quantidade: s.quantidade,
    p_motivo: s.motivo,
    p_maquina_id: s.maquinaId ?? null,
    p_observacao: s.observacao || null,
    ...aut(a),
});

export const ajustarEstoque = (produtoId, novaQuantidade, observacao) => rpc('fn_ajustar_estoque', {
    p_produto_id: produtoId, p_nova_quantidade: novaQuantidade, p_observacao: observacao,
});

export const historicoMovimentacoes = (f) => rpc('fn_historico_movimentacoes', {
    p_inicio: f.inicio || null,
    p_fim: f.fim || null,
    p_produto_id: f.produtoId || null,
    p_tipo: f.tipo || null,
    p_colaborador_id: f.colaboradorId || null,
});

// ---------- Caixa ----------
export const abrirCaixa = (valorInicial) => rpc('fn_abrir_caixa', { p_valor_inicial: valorInicial });

export const resumoCaixa = () => rpc('fn_resumo_caixa');

export const movimentarCaixa = (tipo, valor, justificativa, a) => rpc('fn_movimentar_caixa', { p_tipo: tipo, p_valor: valor, p_justificativa: justificativa, ...aut(a) });

export const fecharCaixa = (contagem, observacao) => rpc('fn_fechar_caixa', { p_contagem: contagem, p_observacao: observacao || null });

// ---------- Vendas ----------
export const registrarVenda = (itens, pagamentos, desconto, a) => rpc('fn_registrar_venda', {
    p_itens: itens, p_pagamentos: pagamentos, p_desconto: desconto, ...aut(a),
});

export const cancelarVenda = (vendaId, motivo, a) => rpc('fn_cancelar_venda', { p_venda_id: vendaId, p_motivo: motivo, ...aut(a) });

// ---------- Financeiro ----------
export const baixarConta = (contaId, dataPagamento, forma) => rpc('fn_baixar_conta', {
    p_conta_id: contaId, p_data_pagamento: dataPagamento || null, p_forma: forma || null,
});

export const fluxoCaixa = (inicio, fim, agrupamento) => rpc('fn_fluxo_caixa', { p_inicio: inicio, p_fim: fim, p_agrupamento: agrupamento });

