import { useState } from 'react';
import { LuPencil, LuPlus, LuSearch, LuSlidersHorizontal } from 'react-icons/lu';
import { iconeCategoria } from '../components/icones';
import Modal from '../components/Modal';
import { Badge, Cabecalho, Campo, Carregando, ErroCarga, InputMoeda, Vazio } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useCarregar } from '../hooks/useCarregar';
import * as api from '../services/api';
import { CATEGORIAS_PRODUTO } from '../services/types';
import { brl, parseValor, qtd } from '../utils/format';

export default function Estoque() {
    const toast = useToast();
    const { temPerfil } = useAuth();
    const gestor = temPerfil('Gerente');
    const { dados, carregando, erro, recarregar } = useCarregar(() => api.listar('produtos'));
    const [categoria, setCategoria] = useState('');
    const [busca, setBusca] = useState('');
    const [soBaixos, setSoBaixos] = useState(false);
    const [mostrarInativos, setMostrarInativos] = useState(false);
    const [editando, setEditando] = useState(null);
    const [ajustando, setAjustando] = useState(null);

    const lista = (dados ?? []).filter((p) => {
        const t = busca.trim().toLowerCase();
        return ((!categoria || p.categoria === categoria) &&
            (!soBaixos || p.abaixo_minimo) &&
            (mostrarInativos || p.ativo) &&
            (!t || p.nome.toLowerCase().includes(t) || p.codigo_interno.toLowerCase().includes(t)));
    });
    const baixos = (dados ?? []).filter((p) => p.ativo && p.abaixo_minimo).length;

    return (<>
      <Cabecalho titulo="Estoque" descricao="Posição atual dos itens. Itens no estoque mínimo ou abaixo aparecem destacados." acoes={gestor && (<button className="btn btn-primario" onClick={() => setEditando('novo')}><LuPlus /> Novo produto</button>)}/>

      <div className="cartao">
        <div className="filtros">
          <div className="busca">
            <LuSearch />
            <input placeholder="Buscar por nome ou código" value={busca} onChange={(e) => setBusca(e.target.value)}/>
          </div>
          <select value={categoria} onChange={(e) => setCategoria(e.target.value)} style={{ width: 210 }}>
            <option value="">Todas as categorias</option>
            {CATEGORIAS_PRODUTO.map((c) => <option key={c}>{c}</option>)}
          </select>
          <label className="check"><input type="checkbox" checked={soBaixos} onChange={(e) => setSoBaixos(e.target.checked)}/> Só abaixo do mínimo ({baixos})</label>
          {gestor && (<label className="check"><input type="checkbox" checked={mostrarInativos} onChange={(e) => setMostrarInativos(e.target.checked)}/> Mostrar inativos</label>)}
        </div>

        {carregando && !dados ? (<Carregando />) : erro ? (<ErroCarga mensagem={erro} tentarNovamente={recarregar}/>) : lista.length === 0 ? (<Vazio titulo="Nenhum item encontrado" descricao="Ajuste os filtros ou cadastre um novo produto."/>) : (<div className="tabela-envolve">
            <table className="tabela">
              <thead>
                <tr>
                  <th>Produto</th><th>Categoria</th><th className="num">Custo</th><th className="num">Venda</th>
                  <th className="num">Estoque</th><th className="num">Mínimo</th><th>Situação</th>
                  {gestor && <th className="acoes">Ações</th>}
                </tr>
              </thead>
              <tbody>
                {lista.map((p) => {
                const { Icone, classe } = iconeCategoria(p.categoria);
                return (<tr key={p.id} className={!p.ativo ? 'linha-inativa' : p.abaixo_minimo ? 'linha-alerta' : ''}>
                      <td>
                        <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                          <span className={`produto-card-icone ${classe}`}><Icone /></span>
                          <span>{p.nome}<span className="sub mono">{p.codigo_interno} · {p.unidade_medida}</span></span>
                        </span>
                      </td>
                      <td>{p.categoria}</td>
                      <td className="num">{brl(p.preco_custo)}</td>
                      <td className="num">{p.vendavel ? brl(p.preco_venda) : <span className="sub">uso interno</span>}</td>
                      <td className="num"><strong>{qtd(p.estoque_atual)}</strong></td>
                      <td className="num">{qtd(p.estoque_minimo)}</td>
                      <td>
                        {!p.ativo ? <Badge>Inativo</Badge> : p.abaixo_minimo ? <Badge tom="alerta">Repor</Badge> : <Badge tom="sucesso">OK</Badge>}
                      </td>
                      {gestor && (<td className="acoes">
                          <button className="btn btn-fantasma btn-pequeno" onClick={() => setAjustando(p)} disabled={!p.ativo}>
                            <LuSlidersHorizontal /> Ajustar
                          </button>
                          <button className="btn btn-fantasma btn-pequeno" onClick={() => setEditando(p)}><LuPencil /> Editar</button>
                        </td>)}
                    </tr>);
            })}
              </tbody>
            </table>
          </div>)}
      </div>

      {editando && (<ModalProduto produto={editando === 'novo' ? null : editando} onFechar={() => setEditando(null)} onSalvo={() => { setEditando(null); recarregar(); toast.sucesso('Produto salvo.'); }}/>)}
      {ajustando && (<ModalAjuste produto={ajustando} onFechar={() => setAjustando(null)} onSalvo={() => { setAjustando(null); recarregar(); toast.sucesso('Estoque ajustado e registrado no histórico.'); }}/>)}
    </>);
}

function ModalProduto({ produto, onFechar, onSalvo }) {
    const toast = useToast();
    const [f, setF] = useState({
        codigo_interno: produto?.codigo_interno ?? '',
        nome: produto?.nome ?? '',
        categoria: produto?.categoria ?? 'Bebidas',
        unidade_medida: produto?.unidade_medida ?? 'UN',
        preco_custo: produto ? String(produto.preco_custo).replace('.', ',') : '',
        preco_venda: produto ? String(produto.preco_venda).replace('.', ',') : '',
        estoque_minimo: produto ? String(produto.estoque_minimo) : '0',
        vendavel: produto?.vendavel ?? true,
        ativo: produto?.ativo ?? true,
    });
    const [enviando, setEnviando] = useState(false);
    const set = (k, v) => setF((x) => ({ ...x, [k]: v }));

    async function enviar(e) {
        e.preventDefault();
        setEnviando(true);
        try {
            await api.salvarProduto({
                ...(produto ? { id: produto.id } : {}),
                codigo_interno: f.codigo_interno.trim(),
                nome: f.nome.trim(),
                categoria: f.categoria,
                unidade_medida: f.unidade_medida,
                preco_custo: parseValor(f.preco_custo) || 0,
                preco_venda: parseValor(f.preco_venda) || 0,
                estoque_minimo: parseValor(f.estoque_minimo) || 0,
                vendavel: f.vendavel,
                ativo: f.ativo,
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

    return (<Modal titulo={produto ? 'Editar produto' : 'Novo produto'} onFechar={onFechar}>
      <form className="form" onSubmit={enviar}>
        <div className="form-grade">
          <Campo rotulo="Código interno" largura="terco">
            <input value={f.codigo_interno} onChange={(e) => set('codigo_interno', e.target.value.toUpperCase())} required autoFocus/>
          </Campo>
          <Campo rotulo="Nome" largura="terco"><input value={f.nome} onChange={(e) => set('nome', e.target.value)} required/></Campo>
          <Campo rotulo="Categoria" largura="terco">
            <select value={f.categoria} onChange={(e) => { set('categoria', e.target.value); if (!produto)
        set('vendavel', e.target.value !== 'Peças de Manutenção'); }}>
              {CATEGORIAS_PRODUTO.map((c) => <option key={c}>{c}</option>)}
            </select>
          </Campo>
          <Campo rotulo="Unidade" largura="terco">
            <select value={f.unidade_medida} onChange={(e) => set('unidade_medida', e.target.value)}>
              {['UN', 'PCT', 'CX', 'M', 'KG', 'L'].map((u) => <option key={u}>{u}</option>)}
            </select>
          </Campo>
          <Campo rotulo="Preço de custo" largura="terco"><InputMoeda valor={f.preco_custo} onValor={(v) => set('preco_custo', v)}/></Campo>
          <Campo rotulo="Preço de venda" largura="terco"><InputMoeda valor={f.preco_venda} onValor={(v) => set('preco_venda', v)}/></Campo>
          <Campo rotulo="Estoque mínimo" largura="terco">
            <input inputMode="decimal" value={f.estoque_minimo} onChange={(e) => set('estoque_minimo', e.target.value)}/>
          </Campo>
          <Campo rotulo="Opções" largura="terco">
            <label className="check"><input type="checkbox" checked={f.vendavel} onChange={(e) => set('vendavel', e.target.checked)}/> Vendável no PDV</label>
            {produto && <label className="check"><input type="checkbox" checked={f.ativo} onChange={(e) => set('ativo', e.target.checked)}/> Ativo</label>}
          </Campo>
        </div>
        {!produto && (<div className="aviso aviso-info"><span>O saldo começa em zero. Use <b>Entrada de mercadorias</b> para dar entrada no estoque.</span></div>)}
        <div className="modal-acoes">
          <button type="button" className="btn btn-fantasma" onClick={onFechar}>Cancelar</button>
          <button className="btn btn-primario" disabled={enviando}>Salvar</button>
        </div>
      </form>
    </Modal>);
}

function ModalAjuste({ produto, onFechar, onSalvo }) {
    const toast = useToast();
    const [nova, setNova] = useState(String(produto.estoque_atual));
    const [obs, setObs] = useState('');
    const [enviando, setEnviando] = useState(false);
    const n = parseValor(nova);
    const dif = n - produto.estoque_atual;

    async function enviar(e) {
        e.preventDefault();
        setEnviando(true);
        try {
            await api.ajustarEstoque(produto.id, n, obs.trim());
            onSalvo();
        }
        catch (err) {
            toast.erro(err);
        }
        finally {
            setEnviando(false);
        }
    }

    return (<Modal titulo={`Ajustar estoque · ${produto.nome}`} onFechar={onFechar} largura={440}>
      <form className="form" onSubmit={enviar}>
        <div className="form-grade">
          <Campo rotulo="Saldo atual" largura="meia"><input value={qtd(produto.estoque_atual)} disabled/></Campo>
          <Campo rotulo="Saldo contado" largura="meia">
            <input inputMode="decimal" value={nova} onChange={(e) => setNova(e.target.value)} autoFocus/>
          </Campo>
        </div>
        {Number.isFinite(dif) && dif !== 0 && (<div className={`aviso ${dif > 0 ? 'aviso-info' : 'aviso-alerta'}`}>
            <span>Será registrada uma {dif > 0 ? 'entrada' : 'saída'} de ajuste de {qtd(Math.abs(dif))} unidade(s).</span>
          </div>)}
        <Campo rotulo="Motivo do ajuste"><textarea value={obs} onChange={(e) => setObs(e.target.value)} placeholder="Ex.: contagem de inventário mensal"/></Campo>
        <div className="modal-acoes">
          <button type="button" className="btn btn-fantasma" onClick={onFechar}>Cancelar</button>
          <button className="btn btn-primario" disabled={enviando || !obs.trim() || !Number.isFinite(n) || n < 0 || dif === 0}>Confirmar ajuste</button>
        </div>
      </form>
    </Modal>);
}

