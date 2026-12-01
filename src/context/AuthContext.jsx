import { createContext, useCallback, useContext, useRef, useState } from 'react';
import * as api from '../services/api';

const CHAVE = 'fliperamada.sessao';

const AuthContext = createContext(null);

function lerSessao() {
    try {
        const bruto = localStorage.getItem(CHAVE);
        return bruto ? JSON.parse(bruto) : null;
    }
    catch {
        return null;
    }
}

export function AuthProvider({ children }) {
    const [sessao, setSessao] = useState(lerSessao);
    const [avisoSaida, setAvisoSaida] = useState(null);
    const sairRef = useRef(() => { });

    const sair = useCallback((motivo) => {
        const tinhaSessao = Boolean(localStorage.getItem(CHAVE));
        if (tinhaSessao && !motivo)
            api.logout().catch(() => { });
        try {
            localStorage.removeItem(CHAVE);
        }
        catch { /* ignora */ }
        setAvisoSaida(motivo ?? null);
        setSessao(null);
    }, []);
    sairRef.current = sair;

    // O token precisa estar disponível já no primeiro render das telas.
    api.configurarSessao(sessao?.token ?? null, () => sairRef.current('Sua sessão expirou. Entre novamente.'));

    const entrar = useCallback(async (usuario, senha) => {
        const nova = await api.login(usuario, senha);
        try {
            localStorage.setItem(CHAVE, JSON.stringify(nova));
        }
        catch { /* ignora */ }
        setAvisoSaida(null);
        setSessao(nova);
    }, []);

    const temPerfil = useCallback((...perfis) => !!sessao && (sessao.perfil === 'Administrador' || perfis.includes(sessao.perfil)), [sessao]);

    return (<AuthContext.Provider value={{ sessao, entrar, sair, temPerfil, avisoSaida }}>{children}</AuthContext.Provider>);
}

export function useAuth() {
    const ctx = useContext(AuthContext);
    if (!ctx)
        throw new Error('useAuth fora do AuthProvider');
    return ctx;
}

