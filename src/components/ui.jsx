import { LuInbox, LuLoaderCircle, LuRefreshCw, LuTriangleAlert } from 'react-icons/lu';

export function Badge({ tom = 'neutro', children }) {
    return <span className={`badge badge-${tom}`}>{children}</span>;
}

export function Cabecalho({ titulo, descricao, acoes }) {
    return (<div className="cabecalho">
      <div>
        <h1>{titulo}</h1>
        {descricao && <p>{descricao}</p>}
      </div>
      {acoes && <div className="cabecalho-acoes">{acoes}</div>}
    </div>);
}

export function Carregando({ texto = 'Carregando…' }) {
    return (<div className="estado">
      <LuLoaderCircle className="girando"/>
      <span>{texto}</span>
    </div>);
}

export function ErroCarga({ mensagem, tentarNovamente }) {
    return (<div className="estado estado-erro">
      <LuTriangleAlert />
      <span>{mensagem}</span>
      {tentarNovamente && (<button className="btn btn-secundario btn-pequeno" onClick={tentarNovamente}>
          <LuRefreshCw /> Tentar novamente
        </button>)}
    </div>);
}

export function Vazio({ titulo, descricao, icone, acao }) {
    return (<div className="vazio">
      <div className="vazio-icone">{icone ?? <LuInbox />}</div>
      <strong>{titulo}</strong>
      {descricao && <p>{descricao}</p>}
      {acao}
    </div>);
}

export function Estatistica({ rotulo, valor, detalhe, icone, tom = 'neutro' }) {
    return (<div className={`estat estat-${tom}`}>
      <div className="estat-topo">
        <span className="estat-rotulo">{rotulo}</span>
        {icone && <span className="estat-icone">{icone}</span>}
      </div>
      <div className="estat-valor">{valor}</div>
      {detalhe && <div className="estat-detalhe">{detalhe}</div>}
    </div>);
}

export function Campo({ rotulo, children, dica, largura }) {
    return (<label className={`campo ${largura ? `campo-${largura}` : ''}`}>
      <span>{rotulo}</span>
      {children}
      {dica && <small>{dica}</small>}
    </label>);
}

/** Campo de valor em reais (aceita vírgula ou ponto) */
export function InputMoeda({ valor, onValor, ...resto }) {
    return (<div className="input-moeda">
      <input inputMode="decimal" placeholder="0,00" value={valor} onChange={(e) => onValor(e.target.value.replace(/[^\d.,]/g, ''))} {...resto}/>
    </div>);
}

