import { useState } from 'react';
import { LuLockOpen } from 'react-icons/lu';
import { useToast } from '../context/ToastContext';
import * as api from '../services/api';
import { parseValor } from '../utils/format';
import Modal from './Modal';
import { Campo, InputMoeda } from './ui';

export default function AbrirCaixa({ onFechar, onAberto }) {
    const toast = useToast();
    const [valor, setValor] = useState('100,00');
    const [enviando, setEnviando] = useState(false);

    async function enviar(e) {
        e.preventDefault();
        const v = parseValor(valor);
        if (!Number.isFinite(v) || v < 0)
            return toast.erro('Informe um valor inicial válido.');
        setEnviando(true);
        try {
            const id = await api.abrirCaixa(v);
            toast.sucesso(`Caixa #${id} aberto. Boas vendas!`);
            onAberto();
        }
        catch (err) {
            toast.erro(err);
        }
        finally {
            setEnviando(false);
        }
    }

    return (<Modal titulo="Abrir caixa" onFechar={onFechar} largura={400}>
      <form className="form" onSubmit={enviar}>
        <Campo rotulo="Fundo de troco (valor inicial em dinheiro)">
          <InputMoeda valor={valor} onValor={setValor} autoFocus/>
        </Campo>
        <p style={{ margin: 0, color: 'var(--texto-2)', fontSize: 13 }}>
          Data, hora e operador são registrados automaticamente.
        </p>
        <div className="modal-acoes">
          <button type="button" className="btn btn-fantasma" onClick={onFechar}>Cancelar</button>
          <button className="btn btn-primario" disabled={enviando}><LuLockOpen /> Abrir caixa</button>
        </div>
      </form>
    </Modal>);
}

