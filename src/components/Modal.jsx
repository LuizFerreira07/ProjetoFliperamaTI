import { useEffect } from 'react';
import { LuX } from 'react-icons/lu';

export default function Modal({ titulo, onFechar, children, largura = 560 }) {
    useEffect(() => {
        const tecla = (e) => e.key === 'Escape' && onFechar();
        window.addEventListener('keydown', tecla);
        return () => window.removeEventListener('keydown', tecla);
    }, [onFechar]);

    return (<div className="modal-fundo" onMouseDown={(e) => e.target === e.currentTarget && onFechar()}>
      <div className="modal" style={{ maxWidth: largura }} role="dialog" aria-modal="true" aria-label={titulo}>
        <div className="modal-topo">
          <h2>{titulo}</h2>
          <button className="btn-icone" onClick={onFechar} aria-label="Fechar">
            <LuX />
          </button>
        </div>
        <div className="modal-corpo">{children}</div>
      </div>
    </div>);
}

