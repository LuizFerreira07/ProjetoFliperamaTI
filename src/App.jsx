import { useEffect, useState } from 'react';
import Layout from './components/Layout';
import { useAuth } from './context/AuthContext';
import { PAGINAS, podeAcessar } from './navegacao';
import Caixa from './pages/Caixa';
import Colaboradores from './pages/Colaboradores';
import Dashboard from './pages/Dashboard';
import Entradas from './pages/Entradas';
import Escalas from './pages/Escalas';
import Estoque from './pages/Estoque';
import Financeiro from './pages/Financeiro';
import FluxoCaixa from './pages/FluxoCaixa';
import Fornecedores from './pages/Fornecedores';
import Historico from './pages/Historico';
import Login from './pages/Login';
import Maquinas from './pages/Maquinas';
import PDV from './pages/PDV';
import Saidas from './pages/Saidas';

const TELAS = {
    inicio: Dashboard,
    pdv: PDV,
    caixa: Caixa,
    estoque: Estoque,
    entradas: Entradas,
    saidas: Saidas,
    historico: Historico,
    maquinas: Maquinas,
    fornecedores: Fornecedores,
    colaboradores: Colaboradores,
    escalas: Escalas,
    financeiro: Financeiro,
    fluxo: FluxoCaixa,
};

function lerHash() {
    const id = window.location.hash.replace(/^#\/?/, '');
    return id in TELAS ? id : 'inicio';
}

export default function App() {
    const { sessao } = useAuth();
    const [pagina, setPagina] = useState(lerHash);

    useEffect(() => {
        const mudou = () => setPagina(lerHash());
        window.addEventListener('hashchange', mudou);
        return () => window.removeEventListener('hashchange', mudou);
    }, []);

    if (!sessao)
        return <Login />;

    // Bloqueia acesso por URL a telas que o perfil não pode ver
    const config = PAGINAS.find((p) => p.id === pagina);
    const permitida = podeAcessar(config, sessao.perfil) ? pagina : 'inicio';
    const Tela = TELAS[permitida];

    return (<Layout paginaAtual={permitida}>
      <Tela key={permitida}/>
    </Layout>);
}

