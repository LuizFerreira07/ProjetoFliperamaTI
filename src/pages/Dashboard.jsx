import { LuCalendarClock, LuChevronRight, LuCircleAlert, LuPackage, LuReceipt, LuTrendingUp, LuWallet } from 'react-icons/lu';
import { Badge, Carregando, Estatistica } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useCarregar } from '../hooks/useCarregar';
import { PAGINAS, podeAcessar } from '../navegacao';
import * as api from '../services/api';
import { brl, data, hojeISO, hora, qtd } from '../utils/format';

function saudacao() {
    const h = new Date().getHours();
    return h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
}

export default function Dashboard() {
    const { sessao, temPerfil } = useAuth();
    const vende = temPerfil('Gerente', 'Operador de Caixa');
    const gestor = temPerfil('Gerente');

    const { dados, carregando } = useCarregar(async () => {
        const [caixa, produtos, contas, fluxo] = await Promise.all([
            vende ? api.resumoCaixa() : Promise.resolve(null),
            api.listar('produtos'),
            gestor ? api.listar('contas') : Promise.resolve(null),
            gestor ? api.fluxoCaixa(hojeISO(), hojeISO(), 'dia') : Promise.resolve(null),
        ]);
        return { caixa, produtos, contas, hoje: fluxo?.[0] ?? null };
    });

    if (!sessao)
        return null;
    const atalhos = PAGINAS.filter((p) => p.id !== 'inicio' && podeAcessar(p, sessao.perfil));
    const baixos = dados?.produtos.filter((p) => p.ativo && p.abaixo_minimo) ?? [];
    const atrasadas = dados?.contas?.filter((c) => c.status_atual === 'Atrasado') ?? [];
    const proximas = dados?.contas
        ?.filter((c) => c.status_atual === 'Pendente' && c.tipo === 'Pagar')
        .slice(0, 5) ?? [];

    return (<>
      <div className="saudacao">
        <h1>{saudacao()}, {sessao.nome.split(' ')[0]}!</h1>
        <p>Aqui está o resumo do Fliperamada hoje.</p>
      </div>

      {carregando && !dados ? (<Carregando />) : (<>
          <div className="grade grade-4 mb">
            {vende && (<Estatistica rotulo="Meu caixa" icone={<LuWallet />} tom={dados?.caixa?.aberto ? 'sucesso' : 'neutro'} valor={dados?.caixa?.aberto ? 'Aberto' : 'Fechado'} detalhe={dados?.caixa?.aberto
                    ? `Desde ${hora(dados.caixa.aberto_em)} · ${dados.caixa.qtd_vendas} venda(s)`
                    : 'Abra o caixa para vender'}/>)}
            {gestor && (<Estatistica rotulo="Vendas de hoje" icone={<LuTrendingUp />} tom="destaque" valor={brl(dados?.hoje?.total_vendido)} detalhe={`Saldo do dia: ${brl(dados?.hoje?.saldo_liquido)}`}/>)}
            <Estatistica rotulo="Itens abaixo do mínimo" icone={<LuPackage />} tom={baixos.length ? 'alerta' : 'sucesso'} valor={baixos.length} detalhe={baixos.length ? 'Precisam de reposição' : 'Estoque em dia'}/>
            {gestor && (<Estatistica rotulo="Contas atrasadas" icone={<LuCircleAlert />} tom={atrasadas.length ? 'erro' : 'sucesso'} valor={atrasadas.length} detalhe={atrasadas.length ? brl(atrasadas.reduce((s, c) => s + c.valor, 0)) : 'Nada vencido'}/>)}
          </div>

          <div className="grade grade-2 mb">
            <div className="cartao">
              <div className="cartao-topo">
                <h3>Reposição de estoque</h3>
                <a className="btn btn-fantasma btn-pequeno" href="#/estoque">Ver estoque <LuChevronRight /></a>
              </div>
              {baixos.length === 0 ? (<div className="vazio"><strong>Tudo certo por aqui</strong><p>Nenhum item abaixo do estoque mínimo.</p></div>) : (<ul className="lista-simples">
                  {baixos.slice(0, 6).map((p) => (<li key={p.id}>
                      <span>
                        {p.nome}
                        <span className="sub">{p.categoria}</span>
                      </span>
                      <Badge tom="alerta">{qtd(p.estoque_atual)} / mín. {qtd(p.estoque_minimo)}</Badge>
                    </li>))}
                </ul>)}
            </div>

            {gestor ? (<div className="cartao">
                <div className="cartao-topo">
                  <h3>Próximas contas a pagar</h3>
                  <a className="btn btn-fantasma btn-pequeno" href="#/financeiro">Ver contas <LuChevronRight /></a>
                </div>
                {[...atrasadas, ...proximas].length === 0 ? (<div className="vazio"><strong>Sem contas pendentes</strong></div>) : (<ul className="lista-simples">
                    {[...atrasadas, ...proximas].slice(0, 6).map((c) => (<li key={c.id}>
                        <span>
                          {c.descricao}
                          <span className="sub"><LuCalendarClock style={{ verticalAlign: -2 }}/> {data(c.data_vencimento)}</span>
                        </span>
                        <span style={{ textAlign: 'right' }}>
                          <strong>{brl(c.valor)}</strong>
                          <br />
                          <Badge tom={c.status_atual === 'Atrasado' ? 'erro' : 'alerta'}>{c.status_atual}</Badge>
                        </span>
                      </li>))}
                  </ul>)}
              </div>) : (<div className="cartao">
                <div className="cartao-topo"><h3>Seu turno</h3></div>
                <div className="cartao-corpo">
                  <p style={{ marginTop: 0, color: 'var(--texto-2)' }}>
                    Registre o início e o fim do expediente e confira a escala da semana.
                  </p>
                  <a className="btn btn-primario" href="#/escalas"><LuReceipt /> Escalas e ponto</a>
                </div>
              </div>)}
          </div>

          <h3 style={{ fontSize: 16, marginBottom: 12 }}>Atalhos</h3>
          <div className="atalhos">
            {atalhos.map((p) => {
                const Icone = p.icone;
                return (<a key={p.id} href={`#/${p.id}`} className="atalho">
                  <span className="atalho-icone"><Icone /></span>
                  {p.titulo}
                </a>);
            })}
          </div>
        </>)}
    </>);
}

