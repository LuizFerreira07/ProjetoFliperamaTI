import { useCallback, useEffect, useRef, useState } from 'react';
import { mensagemErro } from '../utils/format';

/** Carrega dados de uma função assíncrona e expõe estado de carregamento/erro. */
export function useCarregar(funcao, deps = []) {
    const [dados, setDados] = useState(null);
    const [carregando, setCarregando] = useState(true);
    const [erro, setErro] = useState(null);
    const funcaoRef = useRef(funcao);
    funcaoRef.current = funcao;

    const recarregar = useCallback(async () => {
        setCarregando(true);
        try {
            setDados(await funcaoRef.current());
            setErro(null);
        }
        catch (e) {
            setErro(mensagemErro(e));
        }
        finally {
            setCarregando(false);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, deps);

    useEffect(() => {
        recarregar();
    }, [recarregar]);

    return { dados, carregando, erro, recarregar, setDados };
}

