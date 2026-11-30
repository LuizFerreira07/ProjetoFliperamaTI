import { useState } from 'react';
import { LuCircleAlert, LuLoaderCircle, LuLogIn } from 'react-icons/lu';
import Logo from '../components/Logo';
import { useAuth } from '../context/AuthContext';
import { supabaseConfigurado } from '../services/supabase';
import { mensagemErro } from '../utils/format';

export default function Login() {
    const { entrar, avisoSaida } = useAuth();
    const [usuario, setUsuario] = useState('');
    const [senha, setSenha] = useState('');
    const [erro, setErro] = useState(null);
    const [enviando, setEnviando] = useState(false);

    async function enviar(e) {
        e.preventDefault();
        setErro(null);
        setEnviando(true);
        try {
            await entrar(usuario, senha);
        }
        catch (err) {
            setErro(mensagemErro(err));
        }
        finally {
            setEnviando(false);
        }
    }

    return (<div className="login">
      <section className="login-arte">
        <Logo />
        <div>
          <h2>
            Fichas, caixa e equipe <em>no mesmo placar.</em>
          </h2>
          <p>Vendas no balcão, estoque, manutenção das máquinas e fechamento de caixa em um só lugar.</p>
        </div>
        <small style={{ color: 'var(--lateral-texto-2)' }}>Fliperamada TI · Sistema ERP integrado</small>
        <div className="login-fichas" aria-hidden="true">
          <span /><span /><span />
        </div>
      </section>

      <section className="login-form-area">
        <div className="login-cartao">
          <Logo grande/>
          <h1>Entrar</h1>
          <p>Use seu usuário e senha de colaborador.</p>

          {!supabaseConfigurado && (<div className="aviso aviso-erro mb">
              <LuCircleAlert />
              <span>Supabase não configurado. Crie o arquivo <b>.env</b> a partir do <b>.env.example</b>.</span>
            </div>)}
          {avisoSaida && !erro && (<div className="aviso aviso-alerta mb"><LuCircleAlert /><span>{avisoSaida}</span></div>)}

          <form className="form" onSubmit={enviar}>
            <label className="campo">
              <span>Usuário</span>
              <input autoFocus value={usuario} onChange={(e) => setUsuario(e.target.value)} autoComplete="username"/>
            </label>
            <label className="campo">
              <span>Senha</span>
              <input type="password" value={senha} onChange={(e) => setSenha(e.target.value)} autoComplete="current-password"/>
            </label>
            {erro && <div className="aviso aviso-erro"><LuCircleAlert /><span>{erro}</span></div>}
            <button className="btn btn-primario btn-grande btn-bloco" disabled={enviando || !usuario || !senha}>
              {enviando ? <LuLoaderCircle className="girando"/> : <LuLogIn />}
              {enviando ? 'Entrando…' : 'Entrar'}
            </button>
          </form>

          <div className="login-dica">
            Usuários de teste: <code>admin</code> <code>gerente</code> <code>caixa</code> <code>tecnico</code> — senha
            = usuário + <code>123</code>
          </div>
        </div>
      </section>
    </div>);
}

