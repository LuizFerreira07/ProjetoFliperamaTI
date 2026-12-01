import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { LuCircleAlert, LuCircleCheck, LuInfo, LuX } from 'react-icons/lu';
import { mensagemErro } from '../utils/format';

const ToastContext = createContext(null);
let proximoId = 1;

export function ToastProvider({ children }) {
    const [toasts, setToasts] = useState([]);

    const remover = useCallback((id) => setToasts((t) => t.filter((x) => x.id !== id)), []);

    const mostrar = useCallback((tom, texto) => {
        const id = proximoId++;
        setToasts((t) => [...t.slice(-3), { id, tom, texto }]);
        setTimeout(() => remover(id), tom === 'erro' ? 7000 : 4500);
    }, [remover]);

    const valor = useMemo(() => ({
        sucesso: (t) => mostrar('sucesso', t),
        erro: (e) => mostrar('erro', mensagemErro(e)),
        info: (t) => mostrar('info', t),
    }), [mostrar]);

    const Icone = { sucesso: LuCircleCheck, erro: LuCircleAlert, info: LuInfo };

    return (<ToastContext.Provider value={valor}>
      {children}
      <div className="toasts" role="status" aria-live="polite">
        {toasts.map((t) => {
            const I = Icone[t.tom];
            return (<div key={t.id} className={`toast toast-${t.tom}`}>
              <I className="toast-icone"/>
              <span>{t.texto}</span>
              <button className="toast-fechar" onClick={() => remover(t.id)} aria-label="Fechar">
                <LuX />
              </button>
            </div>);
        })}
      </div>
    </ToastContext.Provider>);
}

export function useToast() {
    const ctx = useContext(ToastContext);
    if (!ctx)
        throw new Error('useToast fora do ToastProvider');
    return ctx;
}

