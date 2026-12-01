import { useEffect, useMemo, useRef, useState } from 'react';
import { LuCheck, LuLoaderCircle, LuLock, LuMinus, LuPlus, LuSearch, LuShoppingCart, LuTrash2, LuX, } from 'react-icons/lu';
import AbrirCaixa from '../components/AbrirCaixa';
import { ICONE_FORMA, ROTULO_FORMA, iconeCategoria } from '../components/icones';
import Modal from '../components/Modal';
import { Carregando, ErroCarga, InputMoeda, Vazio } from '../components/ui';
import { useDialog } from '../context/DialogContext';
import { useToast } from '../context/ToastContext';
import { useCarregar } from '../hooks/useCarregar';
import * as api from '../services/api';
import { FORMAS_PAGAMENTO } from '../services/types';
import { brl, parseValor, qtd } from '../utils/format';

const ABAS = ['Todos', 'Fichas/Créditos', 'Bebidas', 'Snacks'];
const paraTexto = (n) => (n > 0 ? n.toFixed(2).replace('.', ',') : '');

export default function PDV() {
    const toast = useToast();
    const { comAutorizacao } = useDialog();
    const caixa = useCarregar(() => api.resumoCaixa());
    const produtos = useCarregar(() => api.listar('produtos'));

    const [aba, setAba] = useState('Todos');
    const [busca, setBusca] = useState('');
    const [carrinho, setCarrinho] = useState({});
    const [desconto, setDesconto] = useState('');
    const [pagamentos, setPagamentos] = useState([]);
    const [finalizando, setFinalizando] = useState(false);
    const [recibo, setRecibo] = useState(null);
    const [abrindo, setAbrindo] = useState(false);
    const buscaRef = useRef(null);

    const vendaveis = useMemo(() => (produtos.dados ?? []).filter((p) => p.vendavel && p.ativo), [produtos.dados]);
    const visiveis = vendaveis.filter((p) => {
        const termo = busca.trim().toLowerCase();
        return ((aba === 'Todos' || p.categoria === aba) &&
            (!termo || p.nome.toLowerCase().includes(termo) || p.codigo_interno.toLowerCase().includes(termo)));
    });

    const itens = Object.entries(carrinho)
        .map(([id, q]) => ({ produto: vendaveis.find((p) => p.id === Number(id)), quantidade: q }))
        .filter((i) => i.produto);
    const subtotal = itens.reduce((s, i) => s + Math.round(i.quantidade * i.produto.preco_venda * 100) / 100, 0);
    const descontoNum = Math.max(0, parseValor(desconto) || 0);
    const total = Math.max(0, subtotal - descontoNum);
    const pago = pagamentos.reduce((s, p) => s + (parseValor(p.valor) || 0), 0);
    const dinheiro = pagamentos.filter((p) => p.forma === 'Dinheiro').reduce((s, p) => s + (parseValor(p.valor) || 0), 0);
    const diferenca = Math.round((pago - total) * 100) / 100;
    const trocoInvalido = diferenca > 0 && diferenca > dinheiro + 0.001;
    const podeFinalizar = itens.length > 0 && diferenca >= 0 && !trocoInvalido && descontoNum <= subtotal && !finalizando;

    function adicionar(id, delta = 1) {
        const produto = vendaveis.find((p) => p.id === id);
        if (!produto)
            return;
        setCarrinho((c) => {
            const novo = (c[id] ?? 0) + delta;
            if (novo > produto.estoque_atual) {
                toast.info(`Só há ${qtd(produto.estoque_atual)} unidade(s) de "${produto.nome}" em estoque.`);
                return c;
            }
            const copia = { ...c };
            if (novo <= 0)
                delete copia[id];
            else
                copia[id] = novo;
            return copia;
        });
    }

    function adicionarForma(forma) {
        const existente = pagamentos.find((p) => p.forma === forma);
        const campo = () => document.getElementById(`pag-${forma}`);
        if (existente) {
            campo()?.focus();
            return;
        }
        const restante = Math.max(0, Math.round((total - pago) * 100) / 100);
        setPagamentos((ps) => [...ps, { forma, valor: paraTexto(restante) }]);
        setTimeout(() => campo()?.select(), 0);
    }

    function limpar() {
        setCarrinho({});
        setDesconto('');
        setPagamentos([]);
    }

    async function finalizar() {
        if (!podeFinalizar)
            return;
        setFinalizando(true);
        try {
            const resultado = await comAutorizacao((a) => api.registrarVenda(itens.map((i) => ({ produto_id: i.produto.id, quantidade: i.quantidade })), pagamentos
                .map((p) => ({ forma: p.forma, valor: parseValor(p.valor) || 0 }))
                .filter((p) => p.valor > 0), descontoNum, a));
            setRecibo(resultado);
            limpar();
            produtos.recarregar();
            caixa.recarregar();
        }
        catch (e) {
            toast.erro(e);
        }
        finally {
            setFinalizando(false);
        }
    }

    // Atalhos de teclado: F2 busca · F4 pagamento · F9 finalizar
    const finalizarRef = useRef(finalizar);
    finalizarRef.current = finalizar;
    const formaRef = useRef(adicionarForma);
    formaRef.current = adicionarForma;
    useEffect(() => {
        const tecla = (e) => {
            if (e.key === 'F2') {
                e.preventDefault();
                buscaRef.current?.focus();
            }
            if (e.key === 'F4') {
                e.preventDefault();
                formaRef.current('Dinheiro');
            }
            if (e.key === 'F9') {
                e.preventDefault();
                finalizarRef.current();
            }
        };
        window.addEventListener('keydown', tecla);
        return () => window.removeEventListener('keydown', tecla);
    }, []);

    if (caixa.carregando && !caixa.dados)
        return <Carregando />;
    if (caixa.erro)
        return <ErroCarga mensagem={caixa.erro} tentarNovamente={caixa.recarregar}/>;

    if (!caixa.dados?.aberto) {
        return (<div className="cartao bloqueio">
        <div className="cartao-corpo" style={{ padding: 36 }}>
          <div className="vazio-icone"><LuLock /></div>
          <h2>Caixa fechado</h2>
          <p>Para registrar vendas é preciso abrir um caixa com o fundo de troco (RN-01).</p>
          <button className="btn btn-primario btn-grande" onClick={() => setAbrindo(true)}>Abrir caixa</button>
        </div>
        {abrindo && (<AbrirCaixa onFechar={() => setAbrindo(false)} onAberto={() => { setAbrindo(false); caixa.recarregar(); }}/>)}
      </div>);
    }

    return (<div className="pdv">
      <section className="pdv-catalogo">
        <div className="pdv-barra">
          <div className="busca">
            <LuSearch />
            <input ref={buscaRef} placeholder="Buscar produto ou código (F2)" value={busca} onChange={(e) => setBusca(e.target.value)} onKeyDown={(e) => {
            if (e.key === 'Enter' && visiveis.length === 1) {
                adicionar(visiveis[0].id);
                setBusca('');
            }
        }}/>
          </div>
          <div className="abas">
            {ABAS.map((a) => (<button key={a} className={`aba ${aba === a ? 'ativa' : ''}`} onClick={() => setAba(a)}>{a}</button>))}
          </div>
        </div>

        {produtos.carregando && !produtos.dados ? (<Carregando />) : produtos.erro ? (<ErroCarga mensagem={produtos.erro} tentarNovamente={produtos.recarregar}/>) : visiveis.length === 0 ? (<Vazio titulo="Nenhum produto encontrado" descricao="Tente outra busca ou categoria."/>) : (<div className="produtos-grade">
            {visiveis.map((p) => {
                const { Icone, classe } = iconeCategoria(p.categoria);
                const noCarrinho = carrinho[p.id] ?? 0;
                return (<button key={p.id} className="produto-card" onClick={() => adicionar(p.id)} disabled={p.estoque_atual <= 0}>
                  {noCarrinho > 0 && <span className="produto-card-qtd">{qtd(noCarrinho)}</span>}
                  <span className={`produto-card-icone ${classe}`}><Icone /></span>
                  <span className="produto-card-nome">{p.nome}</span>
                  <span className="produto-card-rodape">
                    <span className="produto-card-preco">{brl(p.preco_venda)}</span>
                    <span className="produto-card-estoque" style={p.abaixo_minimo ? { color: 'var(--alerta-texto)' } : undefined}>
                      {p.estoque_atual <= 0 ? 'Esgotado' : `${qtd(p.estoque_atual)} un.`}
                    </span>
                  </span>
                </button>);
            })}
          </div>)}
      </section>

      <aside className="cartao carrinho">
        <div className="carrinho-topo">
          <h3><LuShoppingCart /> Venda atual</h3>
          {itens.length > 0 && (<button className="btn btn-fantasma btn-pequeno" onClick={limpar}><LuTrash2 /> Limpar</button>)}
        </div>

        <div className="carrinho-itens">
          {itens.length === 0 ? (<div className="carrinho-vazio">Toque nos produtos para adicionar à venda.</div>) : (itens.map(({ produto, quantidade }) => (<div key={produto.id} className="carrinho-item">
                <span className="carrinho-item-nome">{produto.nome}</span>
                <span className="carrinho-item-total">{brl(quantidade * produto.preco_venda)}</span>
                <span className="carrinho-item-preco">{brl(produto.preco_venda)} cada</span>
                <span className="contador">
                  <button onClick={() => adicionar(produto.id, -1)} aria-label="Diminuir"><LuMinus /></button>
                  <span>{qtd(quantidade)}</span>
                  <button onClick={() => adicionar(produto.id, 1)} aria-label="Aumentar"><LuPlus /></button>
                </span>
              </div>)))}
        </div>

        <div className="carrinho-resumo">
          <div className="linha-valor"><span>Subtotal</span><span>{brl(subtotal)}</span></div>
          <div className="linha-valor">
            <span>Desconto <small style={{ color: 'var(--texto-3)' }}>(&gt;10% pede gerente)</small></span>
            <InputMoeda valor={desconto} onValor={setDesconto}/>
          </div>
          <div className="linha-valor total"><span>Total</span><span>{brl(total)}</span></div>

          <div className="formas">
            {FORMAS_PAGAMENTO.map((f) => {
            const Icone = ICONE_FORMA[f];
            return (<button key={f} className={`forma-btn ${pagamentos.some((p) => p.forma === f) ? 'usada' : ''}`} onClick={() => adicionarForma(f)} disabled={itens.length === 0}>
                  <Icone />
                  {ROTULO_FORMA[f]}
                </button>);
        })}
          </div>

          {pagamentos.map((p, i) => (<div key={p.forma} className="pagamento-linha">
              <span style={{ fontWeight: 600, fontSize: 13 }}>{p.forma}</span>
              <InputMoeda valor={p.valor} onValor={(v) => setPagamentos((ps) => ps.map((x, j) => (j === i ? { ...x, valor: v } : x)))} id={`pag-${p.forma}`} aria-label={`Valor em ${p.forma}`} autoComplete="off" onFocus={(e) => e.currentTarget.select()} onKeyDown={(e) => e.key === 'Enter' && finalizar()}/>
              <button className="btn-icone" onClick={() => setPagamentos((ps) => ps.filter((_, j) => j !== i))} aria-label="Remover pagamento">
                <LuX />
              </button>
            </div>))}

          {itens.length > 0 && pagamentos.length > 0 && (diferenca < 0 ? (<div className="troco falta"><span>Falta receber</span><span>{brl(-diferenca)}</span></div>) : trocoInvalido ? (<div className="troco falta" style={{ fontSize: 12.5 }}>Troco só pode sair de pagamento em dinheiro.</div>) : (<div className="troco"><span>Troco</span><span>{brl(diferenca)}</span></div>))}

          <button className="btn btn-destaque btn-grande btn-bloco" disabled={!podeFinalizar} onClick={finalizar}>
            {finalizando ? <LuLoaderCircle className="girando"/> : <LuCheck />}
            Finalizar venda
          </button>
          <div className="teclas"><kbd>F2</kbd> buscar · <kbd>F4</kbd> dinheiro · <kbd>F9</kbd> finalizar</div>
        </div>
      </aside>

      {recibo && (<Modal titulo={`Venda #${recibo.venda_id} concluída`} onFechar={() => setRecibo(null)} largura={380}>
          <div className="recibo">
            <span className="recibo-icone"><LuCheck /></span>
            <span style={{ color: 'var(--texto-2)' }}>Troco</span>
            <span className="recibo-troco">{brl(recibo.troco)}</span>
            <div className="recibo-linhas">
              <div className="linha-valor"><span>Subtotal</span><span>{brl(recibo.subtotal)}</span></div>
              {recibo.desconto > 0 && (<div className="linha-valor"><span>Desconto</span><span>− {brl(recibo.desconto)}</span></div>)}
              <div className="linha-valor"><strong>Total</strong><strong>{brl(recibo.total)}</strong></div>
              <div className="linha-valor"><span>Recebido</span><span>{brl(recibo.valor_pago)}</span></div>
            </div>
            <button className="btn btn-primario btn-bloco" autoFocus onClick={() => { setRecibo(null); buscaRef.current?.focus(); }}>
              Nova venda
            </button>
          </div>
        </Modal>)}
    </div>);
}

