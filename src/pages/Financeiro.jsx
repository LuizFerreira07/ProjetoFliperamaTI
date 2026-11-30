import { useState } from 'react';
import { LuBan, LuCircleAlert, LuCircleCheck, LuClock, LuPlus } from 'react-icons/lu';
import Modal from '../components/Modal';
import { Badge, Cabecalho, Campo, Carregando, ErroCarga, Estatistica, InputMoeda, Vazio } from '../components/ui';
import { useDialog } from '../context/DialogContext';
import { useToast } from '../context/ToastContext';
import { useCarregar } from '../hooks/useCarregar';
import * as api from '../services/api';
import { CATEGORIAS_FINANCEIRAS, FORMAS_PAGAMENTO } from '../services/types';
import { brl, data, hojeISO, parseValor } from '../utils/format';

const TOM = {
    Pendente: 'alerta', Atrasado: 'erro', Pago: 'sucesso', Cancelado: 'neutro',
};

export default function Financeiro() {
    const toast = useToast();
    const { confirmar } = useDialog();
    const base = useCarregar(async () => {
        const [contas, fornecedores] = await Promise.all([api.listar('contas'), api.listar('fornecedores')]);
        return { contas, fornecedores };
    });
    const [tipo, setTipo] = useState('Pagar');
    const [status, setStatus] = useState('abertas');
    const [nova, setNova] = useState(false);
    const [baixando, setBaixando] = useState(null);

    if (base.carregando && !base.dados)
        return <Carregando />;
    if (base.erro || !base.dados)
        return <ErroCarga mensagem={base.erro ?? 'Erro'} tentarNovamente={base.recarregar}/>;

    const doTipo = base.dados.contas.filter((c) => c.tipo === tipo);
    const lista = doTipo.filter((c) => status === 'abertas' ? ['Pendente', 'Atrasado'].includes(c.status_atual) : status === 'todas' || c.status_atual === status);
    const soma = (s) => doTipo.filter((c) => c.status_atual === s).reduce((t, c) => t + c.valor, 0);

    async function cancelar(c) {
        if (!(await confirmar('Cancelar conta', `Cancelar "${c.descricao}" de ${brl(c.valor)}? O registro é mantido como cancelado.`, 'Cancelar conta')))
            return;
        try {
            await api.salvarConta({ id: c.id, status: 'Cancelado' });
            toast.sucesso('Conta cancelada.');
            base.recarregar();
        }
        catch (e) {
            toast.erro(e);
        }
    }

    return (<>
      <Cabecalho titulo="Contas a pagar e a receber" descricao="Despesas fixas e variáveis, compras de fornecedores e receitas extras." acoes={<button className="btn btn-primario" onClick={() => setNova(true)}><LuPlus /> Nova conta</button>}/>

      <div className="abas mb">
        <button className={`aba ${tipo === 'Pagar' ? 'ativa' : ''}`} onClick={() => setTipo('Pagar')}>A pagar</button>
        <button className={`aba ${tipo === 'Receber' ? 'ativa' : ''}`} onClick={() => setTipo('Receber')}>A receber</button>
      </div>

      <div className="grade grade-3 mb">
        <Estatistica rotulo="Pendente" valor={brl(soma('Pendente'))} icone={<LuClock />} tom="alerta"/>
        <Estatistica rotulo="Atrasado" valor={brl(soma('Atrasado'))} icone={<LuCircleAlert />} tom="erro"/>
        <Estatistica rotulo={tipo === 'Pagar' ? 'Pago' : 'Recebido'} valor={brl(soma('Pago'))} icone={<LuCircleCheck />} tom="sucesso"/>
      </div>

      <div className="cartao">
        <div className="filtros">
          <select value={status} onChange={(e) => setStatus(e.target.value)} style={{ width: 200 }}>
            <option value="abertas">Em aberto</option>
            <option value="Atrasado">Atrasadas</option>
            <option value="Pago">{tipo === 'Pagar' ? 'Pagas' : 'Recebidas'}</option>
            <option value="Cancelado">Canceladas</option>
            <option value="todas">Todas</option>
          </select>
        </div>
        {lista.length === 0 ? <Vazio titulo="Nenhuma conta neste filtro"/> : (<div className="tabela-envolve">
            <table className="tabela">
              <thead><tr><th>Descrição</th><th>Categoria</th><th>Vencimento</th><th className="num">Valor</th><th>Status</th><th>Pagamento</th><th className="acoes">Ações</th></tr></thead>
              <tbody>
                {lista.map((c) => (<tr key={c.id} className={c.status_atual === 'Cancelado' ? 'linha-inativa' : ''}>
                    <td><strong>{c.descricao}</strong>{c.fornecedor && <span className="sub">{c.fornecedor}</span>}</td>
                    <td>{c.categoria}</td>
                    <td>{data(c.data_vencimento)}</td>
                    <td className="num"><strong>{brl(c.valor)}</strong></td>
                    <td><Badge tom={TOM[c.status_atual]}>{c.status_atual}</Badge></td>
                    <td>{c.data_pagamento ? <>{data(c.data_pagamento)}<span className="sub">{c.forma_pagamento}</span></> : '—'}</td>
                    <td className="acoes">
                      {c.status === 'Pendente' && (<>
                          <button className="btn btn-secundario btn-pequeno" onClick={() => setBaixando(c)}>
                            <LuCircleCheck /> {tipo === 'Pagar' ? 'Pagar' : 'Receber'}
                          </button>
                          <button className="btn btn-fantasma btn-pequeno" onClick={() => cancelar(c)} aria-label="Cancelar"><LuBan /></button>
                        </>)}
                    </td>
                  </tr>))}
              </tbody>
            </table>
          </div>)}
      </div>

      {nova && (<ModalConta tipoInicial={tipo} fornecedores={base.dados.fornecedores.filter((f) => f.ativo)} onFechar={() => setNova(false)} onSalvo={() => { setNova(false); base.recarregar(); toast.sucesso('Conta lançada.'); }}/>)}
      {baixando && (<ModalBaixa conta={baixando} onFechar={() => setBaixando(null)} onSalvo={() => { setBaixando(null); base.recarregar(); toast.sucesso('Baixa financeira registrada.'); }}/>)}
    </>);
}

function ModalConta({ tipoInicial, fornecedores, onFechar, onSalvo }) {
    const toast = useToast();
    const [f, setF] = useState({ tipo: tipoInicial, descricao: '', categoria: 'Outros', fornecedor_id: '', valor: '', data_vencimento: hojeISO(7) });
    const [enviando, setEnviando] = useState(false);
    const set = (k, v) => setF((x) => ({ ...x, [k]: v }));

    async function enviar(e) {
        e.preventDefault();
        setEnviando(true);
        try {
            await api.salvarConta({
                tipo: f.tipo, descricao: f.descricao.trim(), categoria: f.categoria,
                fornecedor_id: f.fornecedor_id ? Number(f.fornecedor_id) : null,
                valor: parseValor(f.valor), data_vencimento: f.data_vencimento,
            });
            onSalvo();
        }
        catch (err) {
            toast.erro(err);
        }
        finally {
            setEnviando(false);
        }
    }

    return (<Modal titulo="Nova conta" onFechar={onFechar}>
      <form className="form" onSubmit={enviar}>
        <div className="form-grade">
          <Campo rotulo="Tipo" largura="meia">
            <select value={f.tipo} onChange={(e) => set('tipo', e.target.value)}>
              <option value="Pagar">A pagar</option><option value="Receber">A receber</option>
            </select>
          </Campo>
          <Campo rotulo="Categoria" largura="meia">
            <select value={f.categoria} onChange={(e) => set('categoria', e.target.value)}>
              {CATEGORIAS_FINANCEIRAS.map((c) => <option key={c}>{c}</option>)}
            </select>
          </Campo>
          <Campo rotulo="Descrição"><input value={f.descricao} onChange={(e) => set('descricao', e.target.value)} required autoFocus/></Campo>
          <Campo rotulo="Valor" largura="terco"><InputMoeda valor={f.valor} onValor={(v) => set('valor', v)}/></Campo>
          <Campo rotulo="Vencimento" largura="terco"><input type="date" value={f.data_vencimento} onChange={(e) => set('data_vencimento', e.target.value)} required/></Campo>
          <Campo rotulo="Fornecedor (opcional)" largura="terco">
            <select value={f.fornecedor_id} onChange={(e) => set('fornecedor_id', e.target.value)}>
              <option value="">—</option>
              {fornecedores.map((x) => <option key={x.id} value={x.id}>{x.razao_social}</option>)}
            </select>
          </Campo>
        </div>
        <div className="modal-acoes">
          <button type="button" className="btn btn-fantasma" onClick={onFechar}>Cancelar</button>
          <button className="btn btn-primario" disabled={enviando || !(parseValor(f.valor) > 0) || !f.descricao.trim()}>Lançar conta</button>
        </div>
      </form>
    </Modal>);
}

function ModalBaixa({ conta, onFechar, onSalvo }) {
    const toast = useToast();
    const [dia, setDia] = useState(hojeISO());
    const [forma, setForma] = useState('PIX');
    const [enviando, setEnviando] = useState(false);

    async function enviar(e) {
        e.preventDefault();
        setEnviando(true);
        try {
            await api.baixarConta(conta.id, dia, forma);
            onSalvo();
        }
        catch (err) {
            toast.erro(err);
        }
        finally {
            setEnviando(false);
        }
    }

    return (<Modal titulo={conta.tipo === 'Pagar' ? 'Registrar pagamento' : 'Registrar recebimento'} onFechar={onFechar} largura={440}>
      <form className="form" onSubmit={enviar}>
        <div className="recibo-linhas">
          <div className="linha-valor"><span>{conta.descricao}</span><strong>{brl(conta.valor)}</strong></div>
          <div className="linha-valor"><span className="sub">Vencimento</span><span className="sub">{data(conta.data_vencimento)}</span></div>
        </div>
        <div className="form-grade">
          <Campo rotulo="Data" largura="meia"><input type="date" value={dia} onChange={(e) => setDia(e.target.value)}/></Campo>
          <Campo rotulo="Forma" largura="meia">
            <select value={forma} onChange={(e) => setForma(e.target.value)}>
              {FORMAS_PAGAMENTO.map((x) => <option key={x}>{x}</option>)}
            </select>
          </Campo>
        </div>
        <div className="modal-acoes">
          <button type="button" className="btn btn-fantasma" onClick={onFechar}>Cancelar</button>
          <button className="btn btn-primario" disabled={enviando}><LuCircleCheck /> Confirmar baixa</button>
        </div>
      </form>
    </Modal>);
}

