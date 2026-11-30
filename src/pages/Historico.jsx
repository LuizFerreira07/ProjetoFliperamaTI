import { useState } from 'react';
import { LuArrowDownLeft, LuArrowUpRight, LuFilter } from 'react-icons/lu';
import { Badge, Cabecalho, Campo, Carregando, ErroCarga, Vazio } from '../components/ui';
import { useCarregar } from '../hooks/useCarregar';
import * as api from '../services/api';
import { dataHora, hojeISO, qtd } from '../utils/format';

export default function Historico() {
    const [filtros, setFiltros] = useState({ inicio: hojeISO(-30), fim: hojeISO(), tipo: '', produtoId: '', colaboradorId: '' });
    const [aplicados, setAplicados] = useState(filtros);

    const opcoes = useCarregar(async () => {
        const [produtos, colaboradores] = await Promise.all([api.listar('produtos'), api.listar('colaboradores')]);
        return { produtos, colaboradores };
    });
    const movs = useCarregar(() => api.historicoMovimentacoes({
        inicio: aplicados.inicio,
        fim: aplicados.fim,
        tipo: aplicados.tipo,
        produtoId: Number(aplicados.produtoId) || null,
        colaboradorId: Number(aplicados.colaboradorId) || null,
    }), [aplicados]);
    const set = (k, v) => setFiltros((f) => ({ ...f, [k]: v }));

    return (<>
      <Cabecalho titulo="Histórico de movimentações" descricao="Toda alteração de estoque fica registrada com data, hora e responsável."/>
      <div className="cartao">
        <form className="filtros" onSubmit={(e) => { e.preventDefault(); setAplicados(filtros); }}>
          <Campo rotulo="De"><input type="date" value={filtros.inicio} onChange={(e) => set('inicio', e.target.value)}/></Campo>
          <Campo rotulo="Até"><input type="date" value={filtros.fim} onChange={(e) => set('fim', e.target.value)}/></Campo>
          <Campo rotulo="Tipo">
            <select value={filtros.tipo} onChange={(e) => set('tipo', e.target.value)}>
              <option value="">Entradas e saídas</option><option>Entrada</option><option>Saída</option>
            </select>
          </Campo>
          <Campo rotulo="Produto">
            <select value={filtros.produtoId} onChange={(e) => set('produtoId', e.target.value)}>
              <option value="">Todos</option>
              {opcoes.dados?.produtos.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
            </select>
          </Campo>
          <Campo rotulo="Operador">
            <select value={filtros.colaboradorId} onChange={(e) => set('colaboradorId', e.target.value)}>
              <option value="">Todos</option>
              {opcoes.dados?.colaboradores.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
            </select>
          </Campo>
          <button className="btn btn-primario"><LuFilter /> Filtrar</button>
        </form>

        {movs.carregando && !movs.dados ? (<Carregando />) : movs.erro ? (<ErroCarga mensagem={movs.erro} tentarNovamente={movs.recarregar}/>) : !movs.dados?.length ? (<Vazio titulo="Nenhuma movimentação no período"/>) : (<div className="tabela-envolve">
            <table className="tabela">
              <thead>
                <tr>
                  <th>Data/hora</th><th>Produto</th><th>Movimento</th><th className="num">Qtd.</th>
                  <th className="num">Saldo após</th><th>Responsável</th><th>Vínculo / observação</th>
                </tr>
              </thead>
              <tbody>
                {movs.dados.map((m) => (<tr key={m.id}>
                    <td style={{ whiteSpace: 'nowrap' }}>{dataHora(m.criado_em)}</td>
                    <td>{m.produto}<span className="sub">{m.categoria}</span></td>
                    <td>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                        {m.tipo === 'Entrada'
                    ? <LuArrowDownLeft style={{ color: 'var(--sucesso)' }}/>
                    : <LuArrowUpRight style={{ color: 'var(--erro)' }}/>}
                        <Badge tom={m.tipo === 'Entrada' ? 'sucesso' : 'erro'}>{m.motivo}</Badge>
                      </span>
                    </td>
                    <td className="num" style={{ color: m.tipo === 'Entrada' ? 'var(--sucesso)' : 'var(--erro)', fontWeight: 600 }}>
                      {m.tipo === 'Entrada' ? '+' : '−'}{qtd(m.quantidade)}
                    </td>
                    <td className="num">{qtd(m.saldo_apos)}</td>
                    <td>{m.colaborador}{m.autorizado_por && m.autorizado_por !== m.colaborador && <span className="sub">aut.: {m.autorizado_por}</span>}</td>
                    <td style={{ maxWidth: 280 }}>
                      {m.maquina && <span>{m.patrimonio} · {m.maquina}</span>}
                      {m.fornecedor && <span>{m.fornecedor}</span>}
                      {m.venda_id && <span>Venda #{m.venda_id}</span>}
                      {m.observacao && <span className="sub">{m.observacao}</span>}
                    </td>
                  </tr>))}
              </tbody>
            </table>
          </div>)}
      </div>
    </>);
}

