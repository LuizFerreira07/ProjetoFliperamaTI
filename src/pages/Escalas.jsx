import { useEffect, useState } from 'react';
import { LuChevronLeft, LuChevronRight, LuClock, LuFingerprint, LuPlus, LuX } from 'react-icons/lu';
import Modal from '../components/Modal';
import { Cabecalho, Campo, Carregando, ErroCarga } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useCarregar } from '../hooks/useCarregar';
import * as api from '../services/api';
import { TURNOS } from '../services/types';
import { isoLocal, hora } from '../utils/format';

const CLASSE_TURNO = {
    'Manhã': 'turno-manha', Tarde: 'turno-tarde', Noite: 'turno-noite', 'Fim de Semana': 'turno-fds',
};
const ORDEM = { 'Manhã': 0, Tarde: 1, Noite: 2, 'Fim de Semana': 3 };

function inicioDaSemana(base) {
    const d = new Date(base);
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); // segunda-feira
    return d;
}

export default function Escalas() {
    const toast = useToast();
    const { sessao, temPerfil } = useAuth();
    const gestor = temPerfil('Gerente');
    const escalas = useCarregar(() => api.listar('escalas'));
    const colaboradores = useCarregar(() => (gestor ? api.listar('colaboradores') : Promise.resolve([])));
    const [semana, setSemana] = useState(() => inicioDaSemana(new Date()));
    const [novoDia, setNovoDia] = useState(null);
    const [agora, setAgora] = useState(new Date());
    const chavePonto = `fliperamada.ponto.${sessao?.colaborador_id}`;
    const [ultimoPonto, setUltimoPonto] = useState(() => {
        try {
            return JSON.parse(localStorage.getItem(chavePonto) ?? 'null');
        }
        catch {
            return null;
        }
    });
    const [registrando, setRegistrando] = useState(false);

    useEffect(() => {
        const t = setInterval(() => setAgora(new Date()), 1000);
        return () => clearInterval(t);
    }, []);

    const dias = Array.from({ length: 7 }, (_, i) => {
        const d = new Date(semana);
        d.setDate(d.getDate() + i);
        return d;
    });
    const hoje = isoLocal(new Date());

    async function baterPonto() {
        setRegistrando(true);
        try {
            const r = await api.registrarPonto();
            setUltimoPonto(r);
            try {
                localStorage.setItem(chavePonto, JSON.stringify(r));
            }
            catch { /* ignora */ }
            toast.sucesso(`${r.acao} registrado às ${hora(r.horario)}.`);
        }
        catch (e) {
            toast.erro(e);
        }
        finally {
            setRegistrando(false);
        }
    }

    async function remover(id) {
        try {
            await api.excluirEscala(id);
            escalas.recarregar();
        }
        catch (e) {
            toast.erro(e);
        }
    }

    const mudarSemana = (n) => setSemana((s) => { const d = new Date(s); d.setDate(d.getDate() + n * 7); return d; });

    return (<>
      <Cabecalho titulo="Escalas e ponto" descricao="Turnos da equipe na semana e registro de início e fim de expediente."/>

      <div className="cartao mb">
        <div className="cartao-corpo ponto">
          <span className="estat-icone" style={{ width: 52, height: 52, borderRadius: 14 }}><LuClock style={{ width: 26, height: 26 }}/></span>
          <div>
            <div className="ponto-relogio">{agora.toLocaleTimeString('pt-BR')}</div>
            <span className="sub">
              {ultimoPonto ? `Último registro: ${ultimoPonto.acao} às ${hora(ultimoPonto.horario)}` : 'Nenhum registro neste dispositivo ainda.'}
            </span>
          </div>
          <button className="btn btn-destaque btn-grande" style={{ marginLeft: 'auto' }} onClick={baterPonto} disabled={registrando}>
            <LuFingerprint /> Registrar ponto
          </button>
        </div>
      </div>

      <div className="cabecalho" style={{ marginBottom: 12 }}>
        <h3 style={{ fontSize: 17 }}>
          Semana de {dias[0].toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' })} a{' '}
          {dias[6].toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' })}
        </h3>
        <div className="cabecalho-acoes">
          <button className="btn btn-secundario btn-pequeno" onClick={() => mudarSemana(-1)} aria-label="Semana anterior"><LuChevronLeft /></button>
          <button className="btn btn-secundario btn-pequeno" onClick={() => setSemana(inicioDaSemana(new Date()))}>Hoje</button>
          <button className="btn btn-secundario btn-pequeno" onClick={() => mudarSemana(1)} aria-label="Próxima semana"><LuChevronRight /></button>
        </div>
      </div>

      {escalas.carregando && !escalas.dados ? <Carregando /> : escalas.erro ? <ErroCarga mensagem={escalas.erro} tentarNovamente={escalas.recarregar}/> : (<div className="semana">
          {dias.map((d) => {
                const iso = isoLocal(d);
                const doDia = (escalas.dados ?? []).filter((e) => e.data === iso).sort((a, b) => ORDEM[a.turno] - ORDEM[b.turno]);
                return (<div key={iso} className={`dia ${iso === hoje ? 'hoje' : ''}`}>
                <div className="dia-topo">
                  <span>{d.toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '')}</span>
                  <strong>{d.getDate()}</strong>
                </div>
                <div className="dia-lista">
                  {doDia.map((e) => (<div key={e.id} className={`turno ${CLASSE_TURNO[e.turno]}`}>
                      <strong>{e.turno}</strong>
                      <span>{e.colaborador}</span>
                      {gestor && <button onClick={() => remover(e.id)} aria-label="Remover turno"><LuX /></button>}
                    </div>))}
                  {gestor && (<button className="btn btn-fantasma btn-pequeno" style={{ marginTop: 'auto' }} onClick={() => setNovoDia(iso)}>
                      <LuPlus /> Turno
                    </button>)}
                </div>
              </div>);
            })}
        </div>)}

      {novoDia && (<ModalEscala dataInicial={novoDia} colaboradores={(colaboradores.dados ?? []).filter((c) => c.ativo)} onFechar={() => setNovoDia(null)} onSalvo={() => { setNovoDia(null); escalas.recarregar(); toast.sucesso('Turno adicionado à escala.'); }}/>)}
    </>);
}

function ModalEscala({ dataInicial, colaboradores, onFechar, onSalvo }) {
    const toast = useToast();
    const [colab, setColab] = useState('');
    const [dia, setDia] = useState(dataInicial);
    const [turno, setTurno] = useState('Tarde');
    const [obs, setObs] = useState('');
    const [enviando, setEnviando] = useState(false);

    async function enviar(e) {
        e.preventDefault();
        setEnviando(true);
        try {
            await api.salvarEscala(Number(colab), dia, turno, obs.trim());
            onSalvo();
        }
        catch (err) {
            toast.erro(err);
        }
        finally {
            setEnviando(false);
        }
    }

    return (<Modal titulo="Adicionar turno" onFechar={onFechar} largura={440}>
      <form className="form" onSubmit={enviar}>
        <Campo rotulo="Colaborador">
          <select value={colab} onChange={(e) => setColab(e.target.value)} required autoFocus>
            <option value="">Selecione…</option>
            {colaboradores.map((c) => <option key={c.id} value={c.id}>{c.nome} · {c.cargo}</option>)}
          </select>
        </Campo>
        <div className="form-grade">
          <Campo rotulo="Data" largura="meia"><input type="date" value={dia} onChange={(e) => setDia(e.target.value)}/></Campo>
          <Campo rotulo="Turno" largura="meia">
            <select value={turno} onChange={(e) => setTurno(e.target.value)}>
              {TURNOS.map((t) => <option key={t}>{t}</option>)}
            </select>
          </Campo>
        </div>
        <Campo rotulo="Observação (opcional)"><input value={obs} onChange={(e) => setObs(e.target.value)}/></Campo>
        <div className="modal-acoes">
          <button type="button" className="btn btn-fantasma" onClick={onFechar}>Cancelar</button>
          <button className="btn btn-primario" disabled={enviando || !colab}>Adicionar</button>
        </div>
      </form>
    </Modal>);
}

