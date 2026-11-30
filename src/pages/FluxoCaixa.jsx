import { useState } from 'react';
import { LuChartColumn, LuPrinter, LuScale, LuTrendingDown, LuTrendingUp } from 'react-icons/lu';
import { Cabecalho, Campo, Carregando, ErroCarga, Estatistica, Vazio } from '../components/ui';
import { useCarregar } from '../hooks/useCarregar';
import * as api from '../services/api';
import { brl, data, hojeISO, isoLocal } from '../utils/format';

function rotulo(periodo, ag) {
    const [a, m, d] = periodo.slice(0, 10).split('-');
    if (ag === 'mes')
        return new Date(Number(a), Number(m) - 1, 1).toLocaleDateString('pt-BR', { month: 'short', year: '2-digit' });
    if (ag === 'semana')
        return `sem. ${d}/${m}`;
    return `${d}/${m}`;
}

export default function FluxoCaixa() {
    const primeiroDoMes = isoLocal(new Date(new Date().getFullYear(), new Date().getMonth(), 1));
    const [filtros, setFiltros] = useState({ inicio: primeiroDoMes, fim: hojeISO(), agrupamento: 'dia' });
    const [aplicados, setAplicados] = useState(filtros);
    const { dados, carregando, erro, recarregar } = useCarregar(() => api.fluxoCaixa(aplicados.inicio, aplicados.fim, aplicados.agrupamento), [aplicados]);

    const linhas = dados ?? [];
    const vendido = linhas.reduce((s, l) => s + Number(l.total_vendido), 0);
    const receitas = linhas.reduce((s, l) => s + Number(l.outras_receitas), 0);
    const despesas = linhas.reduce((s, l) => s + Number(l.total_despesas), 0);
    const saldo = vendido + receitas - despesas;
    const maximo = Math.max(1, ...linhas.map((l) => Math.max(Number(l.total_vendido) + Number(l.outras_receitas), Number(l.total_despesas))));

    return (<>
      <Cabecalho titulo="Fluxo de caixa" descricao={`Período de ${data(aplicados.inicio)} a ${data(aplicados.fim)}.`} acoes={<button className="btn btn-secundario" onClick={() => window.print()}><LuPrinter /> Imprimir</button>}/>

      <div className="cartao mb">
        <form className="filtros" style={{ borderBottom: 'none' }} onSubmit={(e) => { e.preventDefault(); setAplicados(filtros); }}>
          <Campo rotulo="De"><input type="date" value={filtros.inicio} onChange={(e) => setFiltros((f) => ({ ...f, inicio: e.target.value }))}/></Campo>
          <Campo rotulo="Até"><input type="date" value={filtros.fim} onChange={(e) => setFiltros((f) => ({ ...f, fim: e.target.value }))}/></Campo>
          <Campo rotulo="Agrupar por">
            <select value={filtros.agrupamento} onChange={(e) => setFiltros((f) => ({ ...f, agrupamento: e.target.value }))}>
              <option value="dia">Dia</option><option value="semana">Semana</option><option value="mes">Mês</option>
            </select>
          </Campo>
          <button className="btn btn-primario"><LuChartColumn /> Gerar relatório</button>
        </form>
      </div>

      {carregando && !dados ? <Carregando /> : erro ? <ErroCarga mensagem={erro} tentarNovamente={recarregar}/> : (<>
          <div className="grade grade-4 mb">
            <Estatistica rotulo="Total vendido" valor={brl(vendido)} icone={<LuTrendingUp />} tom="sucesso"/>
            <Estatistica rotulo="Outras receitas" valor={brl(receitas)} icone={<LuTrendingUp />} tom="destaque" detalhe="Contas a receber pagas"/>
            <Estatistica rotulo="Total de despesas" valor={brl(despesas)} icone={<LuTrendingDown />} tom="erro" detalhe="Contas a pagar quitadas"/>
            <Estatistica rotulo="Saldo líquido" valor={brl(saldo)} icone={<LuScale />} tom={saldo >= 0 ? 'sucesso' : 'erro'}/>
          </div>

          {linhas.length === 0 ? (<div className="cartao"><Vazio titulo="Sem movimentação no período" descricao="Vendas concluídas e contas pagas aparecem aqui." icone={<LuChartColumn />}/></div>) : (<div className="grade grade-2" style={{ alignItems: 'start' }}>
              <div className="cartao">
                <div className="cartao-topo">
                  <h3>Entradas × saídas</h3>
                  <div className="legenda">
                    <span><i style={{ background: 'var(--primaria)' }}/> Receitas</span>
                    <span><i style={{ background: 'var(--erro)' }}/> Despesas</span>
                  </div>
                </div>
                <div className="grafico">
                  {linhas.map((l) => {
                    const rec = Number(l.total_vendido) + Number(l.outras_receitas);
                    return (<div key={l.periodo} className="grafico-grupo" title={`Receitas ${brl(rec)} · Despesas ${brl(l.total_despesas)}`}>
                        <div className="grafico-barras">
                          <div className="grafico-barra barra-receita" style={{ height: `${(rec / maximo) * 100}%` }}/>
                          <div className="grafico-barra barra-despesa" style={{ height: `${(Number(l.total_despesas) / maximo) * 100}%` }}/>
                        </div>
                        <span className="grafico-rotulo">{rotulo(l.periodo, aplicados.agrupamento)}</span>
                      </div>);
                })}
                </div>
              </div>

              <div className="cartao">
                <div className="cartao-topo"><h3>Detalhamento</h3></div>
                <div className="tabela-envolve">
                  <table className="tabela">
                    <thead><tr><th>Período</th><th className="num">Vendido</th><th className="num">Receitas</th><th className="num">Despesas</th><th className="num">Saldo</th></tr></thead>
                    <tbody>
                      {linhas.map((l) => (<tr key={l.periodo}>
                          <td>{aplicados.agrupamento === 'dia' ? data(l.periodo) : rotulo(l.periodo, aplicados.agrupamento)}</td>
                          <td className="num">{brl(l.total_vendido)}</td>
                          <td className="num">{brl(l.outras_receitas)}</td>
                          <td className="num">{brl(l.total_despesas)}</td>
                          <td className={`num ${Number(l.saldo_liquido) < 0 ? 'dif-neg' : 'dif-pos'}`}>{brl(l.saldo_liquido)}</td>
                        </tr>))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>)}
        </>)}
    </>);
}

