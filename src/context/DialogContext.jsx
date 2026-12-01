import { createContext, useCallback, useContext, useRef, useState } from 'react';
import { LuShieldCheck, LuTriangleAlert } from 'react-icons/lu';
import Modal from '../components/Modal';
import { ErroApi, precisaAutorizacao } from '../services/api';

const DialogContext = createContext(null);

export function DialogProvider({ children }) {
    const [pedindoAut, setPedindoAut] = useState(false);
    const [confirmacao, setConfirmacao] = useState(null);
    const resolverAut = useRef(() => { });
    const resolverConf = useRef(() => { });
    const [login, setLogin] = useState('');
    const [senha, setSenha] = useState('');

    const pedirAutorizacao = useCallback(() => new Promise((resolve) => {
        setLogin('');
        setSenha('');
        resolverAut.current = resolve;
        setPedindoAut(true);
    }), []);

    const comAutorizacao = useCallback(async (chamada) => {
        try {
            return await chamada();
        }
        catch (e) {
            if (!precisaAutorizacao(e))
                throw e;
            const credenciais = await pedirAutorizacao();
            if (!credenciais)
                throw new ErroApi('Operação cancelada: autorização do gerente não informada.');
            return chamada(credenciais);
        }
    }, [pedirAutorizacao]);

    const confirmar = useCallback((titulo, mensagem, botao = 'Confirmar') => new Promise((resolve) => {
        resolverConf.current = resolve;
        setConfirmacao({ titulo, mensagem, botao });
    }), []);

    const fecharAut = (a) => {
        setPedindoAut(false);
        resolverAut.current(a);
    };

    const enviarAut = (e) => {
        e.preventDefault();
        if (login.trim() && senha)
            fecharAut({ login: login.trim(), senha });
    };

    const fecharConf = (ok) => {
        setConfirmacao(null);
        resolverConf.current(ok);
    };

    return (<DialogContext.Provider value={{ comAutorizacao, confirmar }}>
      {children}

      {pedindoAut && (<Modal titulo="Autorização do gerente" onFechar={() => fecharAut(null)} largura={420}>
          <form onSubmit={enviarAut} className="form">
            <div className="aviso aviso-info">
              <LuShieldCheck />
              <span>Esta operação exige a aprovação de um Gerente ou Administrador (RN-04).</span>
            </div>
            <label className="campo">
              <span>Usuário do autorizador</span>
              <input autoFocus value={login} onChange={(e) => setLogin(e.target.value)} autoComplete="off"/>
            </label>
            <label className="campo">
              <span>Senha</span>
              <input type="password" value={senha} onChange={(e) => setSenha(e.target.value)} autoComplete="off"/>
            </label>
            <div className="modal-acoes">
              <button type="button" className="btn btn-fantasma" onClick={() => fecharAut(null)}>Cancelar</button>
              <button className="btn btn-primario" disabled={!login.trim() || !senha}>Autorizar</button>
            </div>
          </form>
        </Modal>)}

      {confirmacao && (<Modal titulo={confirmacao.titulo} onFechar={() => fecharConf(false)} largura={420}>
          <div className="aviso aviso-alerta">
            <LuTriangleAlert />
            <span>{confirmacao.mensagem}</span>
          </div>
          <div className="modal-acoes">
            <button className="btn btn-fantasma" onClick={() => fecharConf(false)}>Voltar</button>
            <button className="btn btn-primario" autoFocus onClick={() => fecharConf(true)}>{confirmacao.botao}</button>
          </div>
        </Modal>)}
    </DialogContext.Provider>);
}

export function useDialog() {
    const ctx = useContext(DialogContext);
    if (!ctx)
        throw new Error('useDialog fora do DialogProvider');
    return ctx;
}

