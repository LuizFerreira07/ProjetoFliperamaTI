import { useState } from 'react';
import { LuCheck, LuPackagePlus, LuPlus, LuTrash2 } from 'react-icons/lu';
import { Cabecalho, Campo, Carregando, ErroCarga, InputMoeda } from '../components/ui';
import { useToast } from '../context/ToastContext';
import { useCarregar } from '../hooks/useCarregar';
import * as api from '../services/api';
import { brl, hojeISO, parseValor } from '../utils/format';
const linhaVazia = () => ({ produtoId: '', quantidade: '', custo: '' });

export default function Entradas() {
    const toast = useToast();
    const base = useCarregar(async () => {
        const [fornecedores, produtos] = await Promise.all([api.listar('fornecedores'), api.listar('produtos')]);
        return { fornecedores: fornecedores.filter((f) => f.ativo), produtos: produtos.filter((p) => p.ativo) };
    });
    const [fornecedorId, setFornecedorId] = useState('');
    const [documento, setDocumento] = useState('');
    const [dataEntrada, setDataEntrada] = useState(hojeISO());
    const [vencimento, setVencimento] = useState('');
    const [obs, setObs] = useState('');
    const [linhas, setLinhas] = useState([linhaVazia()]);
    const [enviando, setEnviando] = useState(false);
    const [ultima, setUltima] = useState(null);

    if (base.carregando && !base.dados)
        return <Carregando />;
    if (base.erro || !base.dados)
        return <ErroCarga mensagem={base.erro ?? 'Erro'} tentarNovamente={base.recarregar}/>;
    const { fornecedores, produtos } = base.dados;

    const alterar = (i, campo, valor) => setLinhas((ls) => ls.map((l, j) => {
        if (j !== i)
            return l;
        const nova = { ...l, [campo]: valor };
        if (campo === 'produtoId' && !l.custo) {
            const p = produtos.find((x) => x.id === Number(valor));
            if (p)
                nova.custo = p.preco_custo.toFixed(2).replace('.', ',');
        }
        return nova;
    }));

    const validas = linhas.filter((l) => l.produtoId && parseValor(l.quantidade) > 0 && parseValor(l.custo) >= 0);
    const total = validas.reduce((s, l) => s + parseValor(l.quantidade) * parseValor(l.custo), 0);

    async function enviar(e) {
        e.preventDefault();
        if (!fornecedorId)
            return toast.erro('Selecione o fornecedor.');
        if (validas.length === 0)
            return toast.erro('Adicione ao menos um item com quantidade.');
        setEnviando(true);
        try {
            const id = await api.registrarEntrada({
                fornecedorId: Number(fornecedorId),
                itens: validas.map((l) => ({
                    produto_id: Number(l.produtoId), quantidade: parseValor(l.quantidade), custo_unitario: parseValor(l.custo),
                })),
                numeroDocumento: documento.trim(),
                dataEntrada,
                vencimento,
                observacao: obs.trim(),
            });
            setUltima({ id, total });
            toast.sucesso(`Entrada #${id} registrada. Estoque atualizado${vencimento ? ' e conta a pagar gerada' : ''}.`);
            setLinhas([linhaVazia()]);
            setDocumento('');
            setObs('');
            setVencimento('');
            base.recarregar();
        }
        catch (err) {
            toast.erro(err);
        }
        finally {
            setEnviando(false);
        }
    }

    return (<>
      <Cabecalho titulo="Entrada de mercadorias" descricao="Registre notas e recibos de fornecedores. O estoque é atualizado na hora."/>

      {ultima && (<div className="aviso aviso-sucesso mb">
          <LuCheck /><span>Última entrada: <b>#{ultima.id}</b> no valor de <b>{brl(ultima.total)}</b>.</span>
        </div>)}

      <form onSubmit={enviar} className="grade" style={{ gridTemplateColumns: 'minmax(0, 1fr)' }}>
        <div className="cartao">
          <div className="cartao-topo"><h3>Dados do documento</h3></div>
          <div className="cartao-corpo">
            <div className="form-grade">
              <Campo rotulo="Fornecedor" largura="meia">
                <select value={fornecedorId} onChange={(e) => setFornecedorId(e.target.value)} required>
                  <option value="">Selecione…</option>
                  {fornecedores.map((f) => <option key={f.id} value={f.id}>{f.razao_social} · {f.categoria}</option>)}
                </select>
              </Campo>
              <Campo rotulo="Nº da nota / recibo" largura="meia">
                <input value={documento} onChange={(e) => setDocumento(e.target.value)} placeholder="Ex.: NF 1234"/>
              </Campo>
              <Campo rotulo="Data da entrada" largura="terco">
                <input type="date" value={dataEntrada} onChange={(e) => setDataEntrada(e.target.value)}/>
              </Campo>
              <Campo rotulo="Vencimento (gera conta a pagar)" largura="terco">
                <input type="date" value={vencimento} onChange={(e) => setVencimento(e.target.value)}/>
              </Campo>
              <Campo rotulo="Observação" largura="terco"><input value={obs} onChange={(e) => setObs(e.target.value)}/></Campo>
            </div>
          </div>
        </div>

        <div className="cartao">
          <div className="cartao-topo">
            <h3>Itens</h3>
            <button type="button" className="btn btn-secundario btn-pequeno" onClick={() => setLinhas((l) => [...l, linhaVazia()])}>
              <LuPlus /> Adicionar item
            </button>
          </div>
          <div className="cartao-corpo">
            <div className="itens-entrada">
              <div className="item-entrada item-entrada-cab">
                <span>Produto</span><span>Quantidade</span><span>Custo unitário</span><span style={{ textAlign: 'right' }}>Subtotal</span><span />
              </div>
              {linhas.map((l, i) => (<div key={i} className="item-entrada">
                  <select value={l.produtoId} onChange={(e) => alterar(i, 'produtoId', e.target.value)}>
                    <option value="">Selecione o produto…</option>
                    {produtos.map((p) => <option key={p.id} value={p.id}>{p.codigo_interno} · {p.nome}</option>)}
                  </select>
                  <input inputMode="decimal" placeholder="0" value={l.quantidade} onChange={(e) => alterar(i, 'quantidade', e.target.value)}/>
                  <InputMoeda valor={l.custo} onValor={(v) => alterar(i, 'custo', v)}/>
                  <span style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums', fontWeight: 600 }}>
                    {brl((parseValor(l.quantidade) || 0) * (parseValor(l.custo) || 0))}
                  </span>
                  <button type="button" className="btn-icone" onClick={() => setLinhas((ls) => (ls.length === 1 ? [linhaVazia()] : ls.filter((_, j) => j !== i)))} aria-label="Remover item">
                    <LuTrash2 />
                  </button>
                </div>))}
              <div className="total-entrada">
                <span style={{ color: 'var(--texto-2)' }}>{validas.length} item(ns) · Total da nota</span>
                <strong>{brl(total)}</strong>
              </div>
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button className="btn btn-primario btn-grande" disabled={enviando}>
            <LuPackagePlus /> Registrar entrada
          </button>
        </div>
      </form>
    </>);
}

