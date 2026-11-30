import { useState } from 'react';
import { LuPencil, LuPlus, LuPower, LuSearch } from 'react-icons/lu';
import Modal from '../components/Modal';
import { Badge, Cabecalho, Campo, Carregando, ErroCarga, Vazio } from '../components/ui';
import { useDialog } from '../context/DialogContext';
import { useToast } from '../context/ToastContext';
import { useCarregar } from '../hooks/useCarregar';
import * as api from '../services/api';
import { CATEGORIAS_FORNECEDOR } from '../services/types';
import { mascaraDocumento, mascaraTelefone, soDigitos } from '../utils/format';

export default function Fornecedores() {
    const toast = useToast();
    const { confirmar } = useDialog();
    const { dados, carregando, erro, recarregar } = useCarregar(() => api.listar('fornecedores'));
    const [busca, setBusca] = useState('');
    const [editando, setEditando] = useState(null);

    async function alternar(f) {
        if (f.ativo && !(await confirmar('Inativar fornecedor', `"${f.razao_social}" não aparecerá mais em novas entradas. O histórico é mantido.`, 'Inativar')))
            return;
        try {
            await api.salvarFornecedor({ id: f.id, ativo: !f.ativo });
            toast.sucesso(f.ativo ? 'Fornecedor inativado.' : 'Fornecedor reativado.');
            recarregar();
        }
        catch (e) {
            toast.erro(e);
        }
    }

    const t = busca.trim().toLowerCase();
    const lista = (dados ?? []).filter((f) => !t || f.razao_social.toLowerCase().includes(t) || f.documento.includes(soDigitos(t) || '§'));

    return (<>
      <Cabecalho titulo="Fornecedores" descricao="Parceiros que abastecem bebidas, snacks, fichas e peças." acoes={<button className="btn btn-primario" onClick={() => setEditando('novo')}><LuPlus /> Novo fornecedor</button>}/>
      <div className="cartao">
        <div className="filtros">
          <div className="busca"><LuSearch /><input placeholder="Buscar por razão social ou CNPJ/CPF" value={busca} onChange={(e) => setBusca(e.target.value)}/></div>
        </div>
        {carregando && !dados ? <Carregando /> : erro ? <ErroCarga mensagem={erro} tentarNovamente={recarregar}/> : lista.length === 0 ? (<Vazio titulo="Nenhum fornecedor encontrado"/>) : (<div className="tabela-envolve">
            <table className="tabela">
              <thead><tr><th>Razão social</th><th>CNPJ / CPF</th><th>Categoria</th><th>Contato</th><th>Situação</th><th className="acoes">Ações</th></tr></thead>
              <tbody>
                {lista.map((f) => (<tr key={f.id} className={!f.ativo ? 'linha-inativa' : ''}>
                    <td><strong>{f.razao_social}</strong></td>
                    <td className="mono">{mascaraDocumento(f.documento)}</td>
                    <td><Badge tom="info">{f.categoria}</Badge></td>
                    <td>{f.contato ?? '—'}<span className="sub">{[f.telefone, f.email].filter(Boolean).join(' · ')}</span></td>
                    <td>{f.ativo ? <Badge tom="sucesso">Ativo</Badge> : <Badge>Inativo</Badge>}</td>
                    <td className="acoes">
                      <button className="btn btn-fantasma btn-pequeno" onClick={() => setEditando(f)}><LuPencil /> Editar</button>
                      <button className={`btn btn-pequeno ${f.ativo ? 'btn-perigo' : 'btn-secundario'}`} onClick={() => alternar(f)}>
                        <LuPower /> {f.ativo ? 'Inativar' : 'Reativar'}
                      </button>
                    </td>
                  </tr>))}
              </tbody>
            </table>
          </div>)}
      </div>

      {editando && (<ModalFornecedor fornecedor={editando === 'novo' ? null : editando} onFechar={() => setEditando(null)} onSalvo={() => { setEditando(null); recarregar(); toast.sucesso('Fornecedor salvo.'); }}/>)}
    </>);
}

function ModalFornecedor({ fornecedor, onFechar, onSalvo }) {
    const toast = useToast();
    const [f, setF] = useState({
        razao_social: fornecedor?.razao_social ?? '',
        documento: fornecedor ? mascaraDocumento(fornecedor.documento) : '',
        categoria: fornecedor?.categoria ?? 'Bebidas',
        contato: fornecedor?.contato ?? '',
        telefone: fornecedor?.telefone ?? '',
        email: fornecedor?.email ?? '',
    });
    const [enviando, setEnviando] = useState(false);
    const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
    const doc = soDigitos(f.documento);

    async function enviar(e) {
        e.preventDefault();
        if (doc.length !== 11 && doc.length !== 14)
            return toast.erro('Informe um CPF (11 dígitos) ou CNPJ (14 dígitos).');
        setEnviando(true);
        try {
            await api.salvarFornecedor({
                ...(fornecedor ? { id: fornecedor.id } : {}),
                razao_social: f.razao_social.trim(), documento: doc, categoria: f.categoria,
                contato: f.contato.trim(), telefone: f.telefone.trim(), email: f.email.trim(),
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

    return (<Modal titulo={fornecedor ? 'Editar fornecedor' : 'Novo fornecedor'} onFechar={onFechar}>
      <form className="form" onSubmit={enviar}>
        <div className="form-grade">
          <Campo rotulo="Razão social"><input value={f.razao_social} onChange={(e) => set('razao_social', e.target.value)} required autoFocus/></Campo>
          <Campo rotulo="CNPJ ou CPF" largura="meia">
            <input value={f.documento} onChange={(e) => set('documento', mascaraDocumento(e.target.value))} required inputMode="numeric"/>
          </Campo>
          <Campo rotulo="Categoria de fornecimento" largura="meia">
            <select value={f.categoria} onChange={(e) => set('categoria', e.target.value)}>
              {CATEGORIAS_FORNECEDOR.map((c) => <option key={c}>{c}</option>)}
            </select>
          </Campo>
          <Campo rotulo="Pessoa de contato" largura="meia"><input value={f.contato} onChange={(e) => set('contato', e.target.value)}/></Campo>
          <Campo rotulo="Telefone" largura="meia"><input value={f.telefone} onChange={(e) => set('telefone', mascaraTelefone(e.target.value))} inputMode="tel"/></Campo>
          <Campo rotulo="E-mail"><input type="email" value={f.email} onChange={(e) => set('email', e.target.value)}/></Campo>
        </div>
        <div className="modal-acoes">
          <button type="button" className="btn btn-fantasma" onClick={onFechar}>Cancelar</button>
          <button className="btn btn-primario" disabled={enviando}>Salvar</button>
        </div>
      </form>
    </Modal>);
}

