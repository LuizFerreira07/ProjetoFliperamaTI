import { useState } from 'react';
import { LuPencil, LuPower, LuUserPlus } from 'react-icons/lu';
import Modal from '../components/Modal';
import { Badge, Cabecalho, Campo, Carregando, ErroCarga, InputMoeda } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useDialog } from '../context/DialogContext';
import { useToast } from '../context/ToastContext';
import { useCarregar } from '../hooks/useCarregar';
import * as api from '../services/api';
import { PERFIS } from '../services/types';
import { brl, data, dataHora, hojeISO, iniciais, mascaraDocumento, mascaraTelefone, parseValor, soDigitos } from '../utils/format';

const TOM_PERFIL = {
    Administrador: 'destaque', Gerente: 'info', 'Operador de Caixa': 'sucesso', 'Técnico': 'alerta',
};

export default function Colaboradores() {
    const toast = useToast();
    const { sessao } = useAuth();
    const { confirmar } = useDialog();
    const { dados, carregando, erro, recarregar } = useCarregar(() => api.listar('colaboradores'));
    const [editando, setEditando] = useState(null);

    async function alternar(c) {
        if (c.ativo && !(await confirmar('Inativar colaborador', `${c.nome} perderá o acesso ao sistema imediatamente. O histórico é mantido.`, 'Inativar')))
            return;
        try {
            await api.salvarColaborador({ id: c.id, ativo: !c.ativo });
            toast.sucesso(c.ativo ? 'Colaborador inativado.' : 'Colaborador reativado.');
            recarregar();
        }
        catch (e) {
            toast.erro(e);
        }
    }

    return (<>
      <Cabecalho titulo="Colaboradores" descricao="Equipe, perfis de acesso e situação. Colaboradores inativos não conseguem entrar." acoes={<button className="btn btn-primario" onClick={() => setEditando('novo')}><LuUserPlus /> Novo colaborador</button>}/>
      <div className="cartao">
        {carregando && !dados ? <Carregando /> : erro ? <ErroCarga mensagem={erro} tentarNovamente={recarregar}/> : (<div className="tabela-envolve">
            <table className="tabela">
              <thead>
                <tr><th>Colaborador</th><th>CPF</th><th>Cargo / perfil</th><th>Admissão</th><th className="num">Salário base</th><th>Último acesso</th><th>Situação</th><th className="acoes">Ações</th></tr>
              </thead>
              <tbody>
                {(dados ?? []).map((c) => (<tr key={c.id} className={!c.ativo ? 'linha-inativa' : ''}>
                    <td>
                      <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <span className="avatar" style={{ background: c.ativo ? 'var(--primaria-clara)' : '#efebe4', color: 'var(--primaria)' }}>{iniciais(c.nome)}</span>
                        <span><strong>{c.nome}</strong><span className="sub mono">@{c.login}</span></span>
                      </span>
                    </td>
                    <td className="mono">{mascaraDocumento(c.cpf)}</td>
                    <td>{c.cargo}<br /><Badge tom={TOM_PERFIL[c.perfil]}>{c.perfil}</Badge></td>
                    <td>{data(c.data_admissao)}</td>
                    <td className="num">{brl(c.salario_base)}</td>
                    <td>{dataHora(c.ultimo_acesso)}</td>
                    <td>{c.ativo ? <Badge tom="sucesso">Ativo</Badge> : <Badge>Inativo</Badge>}</td>
                    <td className="acoes">
                      <button className="btn btn-fantasma btn-pequeno" onClick={() => setEditando(c)}><LuPencil /> Editar</button>
                      {c.id !== sessao?.colaborador_id && (<button className={`btn btn-pequeno ${c.ativo ? 'btn-perigo' : 'btn-secundario'}`} onClick={() => alternar(c)}>
                          <LuPower /> {c.ativo ? 'Inativar' : 'Reativar'}
                        </button>)}
                    </td>
                  </tr>))}
              </tbody>
            </table>
          </div>)}
      </div>

      {editando && (<ModalColaborador colaborador={editando === 'novo' ? null : editando} onFechar={() => setEditando(null)} onSalvo={() => { setEditando(null); recarregar(); toast.sucesso('Colaborador salvo.'); }}/>)}
    </>);
}

function ModalColaborador({ colaborador, onFechar, onSalvo }) {
    const toast = useToast();
    const [f, setF] = useState({
        nome: colaborador?.nome ?? '',
        cpf: colaborador ? mascaraDocumento(colaborador.cpf) : '',
        cargo: colaborador?.cargo ?? '',
        telefone: colaborador?.telefone ?? '',
        email: colaborador?.email ?? '',
        data_admissao: colaborador?.data_admissao ?? hojeISO(),
        salario_base: colaborador ? colaborador.salario_base.toFixed(2).replace('.', ',') : '',
        perfil: colaborador?.perfil ?? 'Operador de Caixa',
        login: colaborador?.login ?? '',
        senha: '',
    });
    const [enviando, setEnviando] = useState(false);
    const set = (k, v) => setF((x) => ({ ...x, [k]: v }));

    async function enviar(e) {
        e.preventDefault();
        if (soDigitos(f.cpf).length !== 11)
            return toast.erro('CPF deve ter 11 dígitos.');
        if (!colaborador && f.senha.length < 6)
            return toast.erro('A senha inicial deve ter ao menos 6 caracteres.');
        setEnviando(true);
        try {
            await api.salvarColaborador({
                ...(colaborador ? { id: colaborador.id } : {}),
                nome: f.nome.trim(), cpf: soDigitos(f.cpf), cargo: f.cargo.trim(), telefone: f.telefone.trim(),
                email: f.email.trim(), data_admissao: f.data_admissao, salario_base: parseValor(f.salario_base) || 0,
                perfil: f.perfil, login: f.login.trim().toLowerCase(),
                ...(f.senha ? { senha: f.senha } : {}),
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

    return (<Modal titulo={colaborador ? 'Editar colaborador' : 'Novo colaborador'} onFechar={onFechar} largura={620}>
      <form className="form" onSubmit={enviar}>
        <div className="form-grade">
          <Campo rotulo="Nome completo"><input value={f.nome} onChange={(e) => set('nome', e.target.value)} required autoFocus/></Campo>
          <Campo rotulo="CPF" largura="terco"><input value={f.cpf} onChange={(e) => set('cpf', mascaraDocumento(e.target.value).slice(0, 14))} inputMode="numeric" required/></Campo>
          <Campo rotulo="Cargo" largura="terco"><input value={f.cargo} onChange={(e) => set('cargo', e.target.value)} required/></Campo>
          <Campo rotulo="Admissão" largura="terco"><input type="date" value={f.data_admissao} onChange={(e) => set('data_admissao', e.target.value)}/></Campo>
          <Campo rotulo="Telefone" largura="terco"><input value={f.telefone} onChange={(e) => set('telefone', mascaraTelefone(e.target.value))} inputMode="tel"/></Campo>
          <Campo rotulo="E-mail" largura="terco"><input type="email" value={f.email} onChange={(e) => set('email', e.target.value)}/></Campo>
          <Campo rotulo="Salário base" largura="terco"><InputMoeda valor={f.salario_base} onValor={(v) => set('salario_base', v)}/></Campo>
          <Campo rotulo="Perfil de acesso" largura="terco">
            <select value={f.perfil} onChange={(e) => set('perfil', e.target.value)}>
              {PERFIS.map((p) => <option key={p}>{p}</option>)}
            </select>
          </Campo>
          <Campo rotulo="Usuário (login)" largura="terco"><input value={f.login} onChange={(e) => set('login', e.target.value.toLowerCase().replace(/\s/g, ''))} required/></Campo>
          <Campo rotulo={colaborador ? 'Nova senha' : 'Senha inicial'} largura="terco" dica={colaborador ? 'Deixe em branco para manter' : 'Mínimo 6 caracteres'}>
            <input type="password" value={f.senha} onChange={(e) => set('senha', e.target.value)} autoComplete="new-password"/>
          </Campo>
        </div>
        <div className="modal-acoes">
          <button type="button" className="btn btn-fantasma" onClick={onFechar}>Cancelar</button>
          <button className="btn btn-primario" disabled={enviando}>Salvar</button>
        </div>
      </form>
    </Modal>);
}

