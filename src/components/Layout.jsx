import { useEffect, useState } from 'react';
import { LuLogOut, LuMenu, LuX } from 'react-icons/lu';
import { useAuth } from '../context/AuthContext';
import { PAGINAS, podeAcessar } from '../navegacao';
import { iniciais } from '../utils/format';
import Logo from './Logo';

export default function Layout({ paginaAtual, children }) {
    const { sessao, sair } = useAuth();
    const [menuAberto, setMenuAberto] = useState(false);

    useEffect(() => setMenuAberto(false), [paginaAtual]);

    if (!sessao)
        return null;
    const visiveis = PAGINAS.filter((p) => podeAcessar(p, sessao.perfil));
    const grupos = [...new Set(visiveis.map((p) => p.grupo))];
    const atual = PAGINAS.find((p) => p.id === paginaAtual);

    return (<div className={`app ${menuAberto ? 'menu-aberto' : ''}`}>
      <aside className="lateral">
        <div className="lateral-topo">
          <Logo />
          <button className="btn-icone lateral-fechar" onClick={() => setMenuAberto(false)} aria-label="Fechar menu">
            <LuX />
          </button>
        </div>
        <nav className="lateral-nav">
          {grupos.map((g) => (<div key={g} className="lateral-grupo">
              <span className="lateral-grupo-titulo">{g}</span>
              {visiveis
                .filter((p) => p.grupo === g)
                .map((p) => {
                const Icone = p.icone;
                return (<a key={p.id} href={`#/${p.id}`} className={`lateral-item ${p.id === paginaAtual ? 'ativo' : ''}`}>
                      <Icone />
                      <span>{p.titulo}</span>
                    </a>);
            })}
            </div>))}
        </nav>
        <div className="lateral-usuario">
          <div className="avatar">{iniciais(sessao.nome)}</div>
          <div className="lateral-usuario-info">
            <strong>{sessao.nome}</strong>
            <span>{sessao.perfil}</span>
          </div>
          <button className="btn-icone" onClick={() => sair()} title="Sair" aria-label="Sair">
            <LuLogOut />
          </button>
        </div>
      </aside>
      <div className="lateral-sombra" onClick={() => setMenuAberto(false)}/>

      <div className="principal">
        <header className="topo">
          <button className="btn-icone topo-menu" onClick={() => setMenuAberto(true)} aria-label="Abrir menu">
            <LuMenu />
          </button>
          <span className="topo-titulo">{atual?.titulo}</span>
          <span className="topo-data">
            {new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long' })}
          </span>
        </header>
        <main className="conteudo">{children}</main>
      </div>
    </div>);
}

