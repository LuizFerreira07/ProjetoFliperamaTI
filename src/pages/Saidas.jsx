import { useState } from 'react';
import { LuPackageMinus, LuTriangleAlert, LuWrench } from 'react-icons/lu';
import { iconeCategoria } from '../components/icones';
import { Badge, Cabecalho, Campo, Carregando, ErroCarga } from '../components/ui';
import { useDialog } from '../context/DialogContext';
import { useToast } from '../context/ToastContext';
import { useCarregar } from '../hooks/useCarregar';
import * as api from '../services/api';
import { parseValor, qtd } from '../utils/format';

const MOTIVOS = [
    { valor: 'Manutenção', texto: 'Manutenção de máquina', icone: LuWrench },
    { valor: 'Perda', texto: 'Perda', icone: LuTriangleAlert },
    { valor: 'Vencimento', texto: 'Vencimento', icone: LuTriangleAlert },
    { valor: 'Avaria', texto: 'Avaria', icone: LuTriangleAlert },
];

export default function Saidas() {
    const toast = useToast();
    const { comAutorizacao } = useDialog();
    const base = useCarregar(async () => {
        const [produtos, maquinas] = await Promise.all([api.listar('produtos'), api.listar('maquinas')]);
        return { produtos: produtos.filter((p) => p.ativo), maquinas: maquinas.filter((m) => m.status !== 'Inativa') };
    });
    const [motivo, setMotivo] = useState('Manutenção');
    const [produtoId, setProdutoId] = useState('');
    const [quantidade, setQuantidade] = useState('1');
    const [maquinaId, setMaquinaId] = useState('');
    const [obs, setObs] = useState('');
    const [enviando, setEnviando] = useState(false);

    if (base.carregando && !base.dados)
        return <Carregando />;
    if (base.erro || !base.dados)
        return <ErroCarga mensagem={base.erro ?? 'Erro'} tentarNovamente={base.recarregar}/>;
    const { produtos, maquinas } = base.dados;

    const manutencao = motivo === 'Manutenção';
    const opcoes = manutencao ? produtos.filter((p) => p.categoria === 'Peças de Manutenção') : produtos;
    const produto = produtos.find((p) => p.id === Number(produtoId));
    const q = parseValor(quantidade);
    const pecas = produtos.filter((p) => p.categoria === 'Peças de Manutenção');

    async function enviar(e) {
        e.preventDefault();
        setEnviando(true);
        try {
            await comAutorizacao((a) => api.saidaEstoque({ produtoId: Number(produtoId), quantidade: q, motivo, maquinaId: manutencao ? Number(maquinaId) : null, observacao: obs.trim() }, a));
            const maq = maquinas.find((m) => m.id === Number(maquinaId));
            toast.sucesso(manutencao
                ? `${qtd(q)}× ${produto?.nome} baixado(s) para ${maq?.nome_jogo} (${maq?.patrimonio}).`
                : `Baixa por ${motivo.toLowerCase()} registrada.`);
            setProdutoId('');
            setQuantidade('1');
            setObs('');
            base.recarregar();
        }
        catch (err) {
            toast.erro(err);
        }
        finally {
            setEnviando(false);
        }
    }

    const valido = produtoId && q > 0 && (!manutencao || maquinaId) && (manutencao || obs.trim());

    return (<>
      <Cabecalho titulo="Saída de peças e baixas" descricao="Peças usadas em reparos ficam vinculadas à máquina (RN-07). Perdas e avarias pedem autorização do gerente."/>
      <div className="grade grade-2" style={{ alignItems: 'start' }}>
        <form className="cartao" onSubmit={enviar}>
          <div className="cartao-topo"><h3>Registrar saída</h3></div>
          <div className="cartao-corpo form">
            <div className="abas" style={{ alignSelf: 'flex-start' }}>
              {MOTIVOS.map((m) => (<button type="button" key={m.valor} className={`aba ${motivo === m.valor ? 'ativa' : ''}`} onClick={() => { setMotivo(m.valor); setProdutoId(''); }}>
                  {m.texto}
                </button>))}
            </div>
            <Campo rotulo={manutencao ? 'Peça de reposição' : 'Produto'}>
              <select value={produtoId} onChange={(e) => setProdutoId(e.target.value)}>
                <option value="">Selecione…</option>
                {opcoes.map((p) => (<option key={p.id} value={p.id} disabled={p.estoque_atual <= 0}>
                    {p.nome} — {qtd(p.estoque_atual)} em estoque
                  </option>))}
              </select>
            </Campo>
            <div className="form-grade">
              <Campo rotulo="Quantidade" largura="meia">
                <input inputMode="decimal" value={quantidade} onChange={(e) => setQuantidade(e.target.value)}/>
              </Campo>
              {manutencao && (<Campo rotulo="Máquina atendida" largura="meia">
                  <select value={maquinaId} onChange={(e) => setMaquinaId(e.target.value)}>
                    <option value="">Selecione…</option>
                    {maquinas.map((m) => <option key={m.id} value={m.id}>{m.patrimonio} · {m.nome_jogo}</option>)}
                  </select>
                </Campo>)}
            </div>
            {produto && q > produto.estoque_atual && (<div className="aviso aviso-erro"><LuTriangleAlert /><span>Quantidade maior que o saldo ({qtd(produto.estoque_atual)}). O sistema vai bloquear (RN-02).</span></div>)}
            <Campo rotulo={manutencao ? 'Descrição do reparo (opcional)' : 'Motivo detalhado (obrigatório)'}>
              <textarea value={obs} onChange={(e) => setObs(e.target.value)} placeholder={manutencao ? 'Ex.: troca dos botões do jogador 1' : 'Ex.: 2 latas amassadas na entrega'}/>
            </Campo>
            <button className="btn btn-primario btn-grande" disabled={enviando || !valido}>
              <LuPackageMinus /> Registrar saída
            </button>
          </div>
        </form>

        <div className="cartao">
          <div className="cartao-topo"><h3>Peças de reposição</h3></div>
          <ul className="lista-simples">
            {pecas.map((p) => {
            const { Icone, classe } = iconeCategoria(p.categoria);
            return (<li key={p.id}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <span className={`produto-card-icone ${classe}`}><Icone /></span>
                    <span>{p.nome}<span className="sub">mínimo {qtd(p.estoque_minimo)}</span></span>
                  </span>
                  <Badge tom={p.estoque_atual <= 0 ? 'erro' : p.abaixo_minimo ? 'alerta' : 'sucesso'}>{qtd(p.estoque_atual)} un.</Badge>
                </li>);
        })}
          </ul>
        </div>
      </div>
    </>);
}

