import { useState } from 'react';
import { LuGamepad2, LuPencil, LuPlus } from 'react-icons/lu';
import Modal from '../components/Modal';
import { Badge, Cabecalho, Campo, Carregando, ErroCarga, Vazio } from '../components/ui';
import { useToast } from '../context/ToastContext';
import { useCarregar } from '../hooks/useCarregar';
import * as api from '../services/api';
import { STATUS_MAQUINA } from '../services/types';
import { data } from '../utils/format';

const TOM = { Ativa: 'sucesso', 'Em Manutenção': 'alerta', Inativa: 'neutro' };

export default function Maquinas() {
    const toast = useToast();
    const { dados, carregando, erro, recarregar } = useCarregar(() => api.listar('maquinas'));
    const [filtro, setFiltro] = useState('');
    const [editando, setEditando] = useState(null);

    async function mudarStatus(m, status) {
        try {
            await api.salvarMaquina({ id: m.id, status });
            toast.sucesso(`${m.nome_jogo}: ${status}.`);
            recarregar();
        }
        catch (e) {
            toast.erro(e);
        }
    }

    const lista = (dados ?? []).filter((m) => !filtro || m.status === filtro);
    const contar = (s) => (dados ?? []).filter((m) => m.status === s).length;

    return (<>
      <Cabecalho titulo="Máquinas" descricao="Inventário dos fliperamas do salão e status operacional." acoes={<button className="btn btn-primario" onClick={() => setEditando('nova')}><LuPlus /> Nova máquina</button>}/>
      <div className="abas mb">
        <button className={`aba ${filtro === '' ? 'ativa' : ''}`} onClick={() => setFiltro('')}>Todas ({dados?.length ?? 0})</button>
        {STATUS_MAQUINA.map((s) => (<button key={s} className={`aba ${filtro === s ? 'ativa' : ''}`} onClick={() => setFiltro(s)}>{s} ({contar(s)})</button>))}
      </div>

      {carregando && !dados ? (<Carregando />) : erro ? (<ErroCarga mensagem={erro} tentarNovamente={recarregar}/>) : lista.length === 0 ? (<Vazio titulo="Nenhuma máquina aqui" icone={<LuGamepad2 />}/>) : (<div className="maquinas-grade">
          {lista.map((m) => (<div key={m.id} className={`cartao maquina ${m.status === 'Em Manutenção' ? 'manutencao' : m.status === 'Inativa' ? 'inativa' : ''}`}>
              <div className="maquina-tela"><LuGamepad2 /></div>
              <div className="maquina-corpo">
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'start' }}>
                  <h3>{m.nome_jogo}</h3>
                  <Badge tom={TOM[m.status]}>{m.status}</Badge>
                </div>
                <span className="sub mono">Patrimônio {m.patrimonio}</span>
                <span className="sub">Adquirida em {data(m.data_aquisicao)}</span>
                {m.observacao && <span className="sub">{m.observacao}</span>}
              </div>
              <div className="maquina-rodape">
                <select value={m.status} onChange={(e) => mudarStatus(m, e.target.value)} aria-label="Status">
                  {STATUS_MAQUINA.map((s) => <option key={s}>{s}</option>)}
                </select>
                <button className="btn btn-secundario btn-pequeno" onClick={() => setEditando(m)}><LuPencil /> Editar</button>
              </div>
            </div>))}
        </div>)}

      {editando && (<ModalMaquina maquina={editando === 'nova' ? null : editando} onFechar={() => setEditando(null)} onSalvo={() => { setEditando(null); recarregar(); toast.sucesso('Máquina salva.'); }}/>)}
    </>);
}

function ModalMaquina({ maquina, onFechar, onSalvo }) {
    const toast = useToast();
    const [f, setF] = useState({
        nome_jogo: maquina?.nome_jogo ?? '',
        patrimonio: maquina?.patrimonio ?? '',
        data_aquisicao: maquina?.data_aquisicao ?? '',
        status: maquina?.status ?? 'Ativa',
        observacao: maquina?.observacao ?? '',
    });
    const [enviando, setEnviando] = useState(false);
    const set = (k, v) => setF((x) => ({ ...x, [k]: v }));

    async function enviar(e) {
        e.preventDefault();
        setEnviando(true);
        try {
            await api.salvarMaquina({
                ...(maquina ? { id: maquina.id } : {}),
                nome_jogo: f.nome_jogo.trim(),
                patrimonio: f.patrimonio.trim(),
                data_aquisicao: f.data_aquisicao || null,
                status: f.status,
                observacao: f.observacao.trim() || null,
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

    return (<Modal titulo={maquina ? 'Editar máquina' : 'Nova máquina'} onFechar={onFechar} largura={500}>
      <form className="form" onSubmit={enviar}>
        <div className="form-grade">
          <Campo rotulo="Nome do jogo"><input value={f.nome_jogo} onChange={(e) => set('nome_jogo', e.target.value)} required autoFocus/></Campo>
          <Campo rotulo="Nº de patrimônio" largura="meia">
            <input value={f.patrimonio} onChange={(e) => set('patrimonio', e.target.value.toUpperCase())} required placeholder="ARC-007"/>
          </Campo>
          <Campo rotulo="Data de aquisição" largura="meia">
            <input type="date" value={f.data_aquisicao} onChange={(e) => set('data_aquisicao', e.target.value)}/>
          </Campo>
          <Campo rotulo="Status">
            <select value={f.status} onChange={(e) => set('status', e.target.value)}>
              {STATUS_MAQUINA.map((s) => <option key={s}>{s}</option>)}
            </select>
          </Campo>
          <Campo rotulo="Observação"><textarea value={f.observacao} onChange={(e) => set('observacao', e.target.value)}/></Campo>
        </div>
        <div className="modal-acoes">
          <button type="button" className="btn btn-fantasma" onClick={onFechar}>Cancelar</button>
          <button className="btn btn-primario" disabled={enviando}>Salvar</button>
        </div>
      </form>
    </Modal>);
}

