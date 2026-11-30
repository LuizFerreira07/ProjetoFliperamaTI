import { useState } from 'react';
import { LuArrowDownToLine, LuArrowUpFromLine, LuBan, LuCircleCheck, LuLock, LuTriangleAlert, LuWallet } from 'react-icons/lu';
import AbrirCaixa from '../components/AbrirCaixa';
import { ICONE_FORMA } from '../components/icones';
import Modal from '../components/Modal';
import { Badge, Cabecalho, Campo, Carregando, ErroCarga, Estatistica, InputMoeda } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useDialog } from '../context/DialogContext';
import { useToast } from '../context/ToastContext';
import { useCarregar } from '../hooks/useCarregar';
import * as api from '../services/api';
import { FORMAS_PAGAMENTO } from '../services/types';
import { brl, dataHora, hora, parseValor } from '../utils/format';

export default function Caixa() {
    const toast = useToast();
    const { temPerfil } = useAuth();
    const { comAutorizacao } = useDialog();
    const resumo = useCarregar(() => api.resumoCaixa());
    const historico = useCarregar(() => (temPerfil('Gerente') ? api.listar('caixas') : Promise.resolve([])));
    const [acao, setAcao] = useState(null);
    const [abrindo, setAbrindo] = useState(false);
    const [resultado, setResultado] = useState(null);

    const atualizar = () => { resumo.recarregar(); historico.recarregar(); };

    if (resumo.carregando && !resumo.dados)
        return <Carregando />;
    if (resumo.erro)
        return <ErroCarga mensagem={resumo.erro} tentarNovamente={resumo.recarregar}/>;
    const cx = resumo.dados;

    return (<>
      <Cabecalho titulo="Caixa" descricao="Abertura, sangria, suprimento, cancelamentos e fechamento com conferência." acoes={cx?.aberto ? <Badge tom="sucesso">Caixa #{cx.caixa_id} aberto</Badge> : <Badge>Caixa fechado</Badge>}/>

      {!cx?.aberto ? (<div className="cartao bloqueio">
          <div className="cartao-corpo" style={{ padding: 36 }}>
            <div className="vazio-icone"><LuLock /></div>
            <h2>Nenhum caixa aberto</h2>
            <p>Informe o fundo de troco para começar o turno. Cada operador pode ter apenas um caixa aberto.</p>
            <button className="btn btn-primario btn-grande" onClick={() => setAbrindo(true)}>Abrir caixa</button>
          </div>
        </div>) : (<div className="grade grade-2 mb" style={{ alignItems: 'start' }}>
          <div className="cartao">
            <div className="cartao-topo">
              <h3>Saldo esperado por forma</h3>
              <span className="sub">Aberto às {hora(cx.aberto_em)}</span>
            </div>
            {cx.saldos.map((s) => {
                const Icone = ICONE_FORMA[s.forma];
                return (<div key={s.forma} className="saldo-forma">
                  <span className="saldo-forma-icone"><Icone /></span>
                  <span>
                    <strong>{s.forma}</strong>
                    {s.forma === 'Dinheiro' && <span className="sub">inclui fundo de {brl(cx.valor_inicial)}</span>}
                  </span>
                  <span className="saldo-forma-valor">{brl(s.valor_esperado)}</span>
                </div>);
            })}
          </div>

          <div>
            <div className="grade grade-2 mb">
              <Estatistica rotulo="Vendas no caixa" valor={cx.qtd_vendas} icone={<LuWallet />}/>
              <Estatistica rotulo="Total esperado" tom="destaque" valor={brl(cx.saldos.reduce((s, x) => s + x.valor_esperado, 0))} icone={<LuCircleCheck />}/>
            </div>
            <div className="acoes-caixa">
              <button className="acao-caixa" onClick={() => setAcao('Sangria')}>
                <LuArrowUpFromLine />
                <strong>Sangria</strong>
                <span>Retirar dinheiro do caixa (pede gerente)</span>
              </button>
              <button className="acao-caixa" onClick={() => setAcao('Suprimento')}>
                <LuArrowDownToLine />
                <strong>Suprimento</strong>
                <span>Reforçar o troco</span>
              </button>
              <button className="acao-caixa" onClick={() => setAcao('cancelar')}>
                <LuBan />
                <strong>Cancelar venda</strong>
                <span>Estorna estoque e caixa (pede gerente)</span>
              </button>
              <button className="acao-caixa fechar" onClick={() => setAcao('fechar')}>
                <LuLock />
                <strong>Fechar caixa</strong>
                <span>Conferência por forma de pagamento</span>
              </button>
            </div>
          </div>
        </div>)}

      {temPerfil('Gerente') && (<div className="cartao">
          <div className="cartao-topo"><h3>Histórico de caixas</h3></div>
          <div className="tabela-envolve">
            <table className="tabela">
              <thead>
                <tr>
                  <th>#</th><th>Operador</th><th>Abertura</th><th>Fechamento</th>
                  <th className="num">Esperado</th><th className="num">Contado</th><th className="num">Diferença</th><th>Status</th>
                </tr>
              </thead>
              <tbody>
                {(historico.dados ?? []).map((c) => (<tr key={c.id}>
                    <td className="mono">{c.id}</td>
                    <td>{c.operador}</td>
                    <td>{dataHora(c.aberto_em)}</td>
                    <td>{dataHora(c.fechado_em)}</td>
                    <td className="num">{c.valor_esperado == null ? '—' : brl(c.valor_esperado)}</td>
                    <td className="num">{c.valor_contado == null ? '—' : brl(c.valor_contado)}</td>
                    <td className={`num ${(c.diferenca ?? 0) > 0 ? 'dif-pos' : (c.diferenca ?? 0) < 0 ? 'dif-neg' : ''}`}>
                      {c.diferenca == null ? '—' : brl(c.diferenca)}
                      {c.observacao_fechamento && <span className="sub" title={c.observacao_fechamento}>{c.observacao_fechamento}</span>}
                    </td>
                    <td><Badge tom={c.status === 'Aberto' ? 'sucesso' : 'neutro'}>{c.status}</Badge></td>
                  </tr>))}
                {historico.dados?.length === 0 && (<tr><td colSpan={8} style={{ textAlign: 'center', color: 'var(--texto-2)' }}>Nenhum caixa registrado.</td></tr>)}
              </tbody>
            </table>
          </div>
        </div>)}

      {abrindo && <AbrirCaixa onFechar={() => setAbrindo(false)} onAberto={() => { setAbrindo(false); atualizar(); }}/>}

      {(acao === 'Sangria' || acao === 'Suprimento') && (<ModalMovimento tipo={acao} onFechar={() => setAcao(null)} onEnviar={async (valor, justificativa) => {
                await comAutorizacao((a) => api.movimentarCaixa(acao, valor, justificativa, a));
                toast.sucesso(`${acao} de ${brl(valor)} registrada.`);
                setAcao(null);
                atualizar();
            }}/>)}

      {acao === 'cancelar' && (<ModalCancelamento onFechar={() => setAcao(null)} onEnviar={async (vendaId, motivo) => {
                await comAutorizacao((a) => api.cancelarVenda(vendaId, motivo, a));
                toast.sucesso(`Venda #${vendaId} cancelada. Estoque e caixa estornados.`);
                setAcao(null);
                atualizar();
            }}/>)}

      {acao === 'fechar' && cx?.aberto && (<ModalFechamento esperado={Object.fromEntries(cx.saldos.map((s) => [s.forma, s.valor_esperado]))} onFechar={() => setAcao(null)} onEnviar={async (contagem, obs) => {
                const r = await api.fecharCaixa(contagem, obs);
                setAcao(null);
                setResultado(r);
                atualizar();
            }}/>)}

      {resultado && (<Modal titulo={`Caixa #${resultado.caixa_id} fechado`} onFechar={() => setResultado(null)} largura={520}>
          <div className={`aviso ${resultado.situacao === 'Conferido' ? 'aviso-sucesso' : resultado.situacao === 'Sobra' ? 'aviso-info' : 'aviso-erro'}`}>
            {resultado.situacao === 'Conferido' ? <LuCircleCheck /> : <LuTriangleAlert />}
            <span>
              {resultado.situacao === 'Conferido'
                ? 'Caixa conferido sem diferenças.'
                : `${resultado.situacao} de caixa: ${brl(Math.abs(resultado.diferenca))}.`}
            </span>
          </div>
          <table className="tabela">
            <thead><tr><th>Forma</th><th className="num">Esperado</th><th className="num">Contado</th><th className="num">Diferença</th></tr></thead>
            <tbody>
              {resultado.conferencia.map((c) => (<tr key={c.forma_pagamento}>
                  <td>{c.forma_pagamento}</td>
                  <td className="num">{brl(c.valor_esperado)}</td>
                  <td className="num">{brl(c.valor_contado)}</td>
                  <td className={`num ${c.diferenca > 0 ? 'dif-pos' : c.diferenca < 0 ? 'dif-neg' : ''}`}>{brl(c.diferenca)}</td>
                </tr>))}
              <tr>
                <td><strong>Total</strong></td>
                <td className="num"><strong>{brl(resultado.valor_esperado)}</strong></td>
                <td className="num"><strong>{brl(resultado.valor_contado)}</strong></td>
                <td className={`num ${resultado.diferenca > 0 ? 'dif-pos' : resultado.diferenca < 0 ? 'dif-neg' : ''}`}>{brl(resultado.diferenca)}</td>
              </tr>
            </tbody>
          </table>
          <div className="modal-acoes"><button className="btn btn-primario" onClick={() => setResultado(null)}>Concluir</button></div>
        </Modal>)}
    </>);
}

function useEnvio() {
    const toast = useToast();
    const [enviando, setEnviando] = useState(false);
    const executar = async (fn) => {
        setEnviando(true);
        try {
            await fn();
        }
        catch (e) {
            toast.erro(e);
        }
        finally {
            setEnviando(false);
        }
    };
    return { enviando, executar };
}

function ModalMovimento({ tipo, onFechar, onEnviar }) {
    const [valor, setValor] = useState('');
    const [justificativa, setJustificativa] = useState('');
    const { enviando, executar } = useEnvio();
    const v = parseValor(valor);

    const enviar = (e) => {
        e.preventDefault();
        executar(() => onEnviar(v, justificativa.trim()));
    };

    return (<Modal titulo={tipo} onFechar={onFechar} largura={420}>
      <form className="form" onSubmit={enviar}>
        <Campo rotulo="Valor em dinheiro"><InputMoeda valor={valor} onValor={setValor} autoFocus/></Campo>
        <Campo rotulo="Justificativa">
          <textarea value={justificativa} onChange={(e) => setJustificativa(e.target.value)} placeholder={tipo === 'Sangria' ? 'Ex.: depósito no cofre' : 'Ex.: reforço de moedas'}/>
        </Campo>
        <div className="modal-acoes">
          <button type="button" className="btn btn-fantasma" onClick={onFechar}>Cancelar</button>
          <button className="btn btn-primario" disabled={enviando || !(v > 0) || !justificativa.trim()}>Registrar {tipo.toLowerCase()}</button>
        </div>
      </form>
    </Modal>);
}

function ModalCancelamento({ onFechar, onEnviar }) {
    const [venda, setVenda] = useState('');
    const [motivo, setMotivo] = useState('');
    const { enviando, executar } = useEnvio();

    const enviar = (e) => {
        e.preventDefault();
        executar(() => onEnviar(Number(venda), motivo.trim()));
    };

    return (<Modal titulo="Cancelar venda" onFechar={onFechar} largura={420}>
      <form className="form" onSubmit={enviar}>
        <Campo rotulo="Número da venda" dica="Aparece no comprovante ao finalizar a venda.">
          <input inputMode="numeric" value={venda} onChange={(e) => setVenda(e.target.value.replace(/\D/g, ''))} autoFocus/>
        </Campo>
        <Campo rotulo="Motivo do cancelamento">
          <textarea value={motivo} onChange={(e) => setMotivo(e.target.value)}/>
        </Campo>
        <div className="modal-acoes">
          <button type="button" className="btn btn-fantasma" onClick={onFechar}>Voltar</button>
          <button className="btn btn-perigo" disabled={enviando || !venda || !motivo.trim()}><LuBan /> Cancelar venda</button>
        </div>
      </form>
    </Modal>);
}

function ModalFechamento({ esperado, onFechar, onEnviar }) {
    const [contado, setContado] = useState({
        Dinheiro: '', PIX: '', 'Cartão de Débito': '', 'Cartão de Crédito': '',
    });
    const [obs, setObs] = useState('');
    const { enviando, executar } = useEnvio();

    const numeros = Object.fromEntries(FORMAS_PAGAMENTO.map((f) => [f, parseValor(contado[f]) || 0]));
    const difs = FORMAS_PAGAMENTO.map((f) => Math.round((numeros[f] - esperado[f]) * 100) / 100);
    const temDiferenca = difs.some((d) => d !== 0);
    const totalDif = difs.reduce((s, d) => s + d, 0);

    const enviar = (e) => {
        e.preventDefault();
        executar(() => onEnviar(numeros, obs.trim()));
    };

    return (<Modal titulo="Fechar caixa" onFechar={onFechar} largura={600}>
      <form className="form" onSubmit={enviar}>
        <p style={{ margin: 0, color: 'var(--texto-2)' }}>Conte o dinheiro e confira os comprovantes de cada forma.</p>
        <div className="conferencia">
          <span className="conferencia-cab">Forma</span>
          <span className="conferencia-cab" style={{ textAlign: 'right' }}>Esperado</span>
          <span className="conferencia-cab">Contado</span>
          <span className="conferencia-cab" style={{ textAlign: 'right' }}>Diferença</span>
          {FORMAS_PAGAMENTO.map((f, i) => (<FragmentoLinha key={f} forma={f} esperado={esperado[f]} dif={difs[i]}>
              <InputMoeda valor={contado[f]} onValor={(v) => setContado((c) => ({ ...c, [f]: v }))} autoFocus={i === 0}/>
            </FragmentoLinha>))}
        </div>
        <div className={`aviso ${temDiferenca ? (totalDif < 0 ? 'aviso-erro' : 'aviso-info') : 'aviso-sucesso'}`}>
          {temDiferenca ? <LuTriangleAlert /> : <LuCircleCheck />}
          <span>
            {temDiferenca
            ? `Diferença total de ${brl(totalDif)} (${totalDif < 0 ? 'quebra' : totalDif > 0 ? 'sobra' : 'compensada entre formas'}). Explique abaixo.`
            : 'Valores conferem com o sistema.'}
          </span>
        </div>
        <Campo rotulo={temDiferenca ? 'Observação (obrigatória — RN-05)' : 'Observação (opcional)'}>
          <textarea value={obs} onChange={(e) => setObs(e.target.value)}/>
        </Campo>
        <div className="modal-acoes">
          <button type="button" className="btn btn-fantasma" onClick={onFechar}>Voltar</button>
          <button className="btn btn-primario" disabled={enviando || (temDiferenca && !obs.trim())}><LuLock /> Fechar caixa</button>
        </div>
      </form>
    </Modal>);
}

function FragmentoLinha({ forma, esperado, dif, children }) {
    const Icone = ICONE_FORMA[forma];
    return (<>
      <span style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600 }}><Icone /> {forma}</span>
      <span style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{brl(esperado)}</span>
      {children}
      <span className={dif > 0 ? 'dif-pos' : dif < 0 ? 'dif-neg' : ''} style={{ textAlign: 'right' }}>{brl(dif)}</span>
    </>);
}

