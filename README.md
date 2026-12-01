# ERP Fliperamada TI

Sistema ERP para o Fliperamada TI: PDV de fichas e conveniência, caixa com sangria/suprimento e fechamento conferido, estoque com entradas e saídas para manutenção, máquinas, equipe (escalas e ponto) e financeiro (contas e fluxo de caixa).

**Stack:** React 19 + Vite (JavaScript) · Supabase (PostgreSQL) · react-icons (Lucide)

![PDV](docs/04-pdv-carrinho.png)

## 1. Configurar o banco de dados

1. Crie um projeto novo em [supabase.com](https://supabase.com).
2. Abra **SQL Editor → New query**, cole o conteúdo de [`supabase/fliperamada_supabase.sql`](supabase/fliperamada_supabase.sql) e clique em **Run**.
   O script cria as tabelas, regras de negócio, funções RPC e a carga inicial de testes.

## 2. Rodar a aplicação

Pré-requisito: Node.js 18 ou superior.

```bash
npm install
cp .env.example .env      # no Windows: copy .env.example .env
```

Preencha o `.env` com os dados de **Project Settings → API** do Supabase:

```
VITE_SUPABASE_URL=https://SEU-PROJETO.supabase.co
VITE_SUPABASE_ANON_KEY=sua-chave-anon-public
```

```bash
npm run dev               # abre em http://localhost:5173
npm run build             # gera a versão de produção em dist/
```

## 3. Credenciais de teste

| Perfil            | Usuário   | Senha        | Acesso                                            |
|-------------------|-----------|--------------|---------------------------------------------------|
| Administrador     | `admin`   | `admin123`   | Tudo, inclusive cadastro de colaboradores         |
| Gerente           | `gerente` | `gerente123` | Operações, estornos, sangrias, ajustes, relatórios|
| Operador de Caixa | `caixa`   | `caixa123`   | PDV, caixa, consulta de estoque, ponto            |
| Técnico           | `tecnico` | `tecnico123` | Máquinas, saída de peças, consulta de estoque     |

## 4. Roteiro da demonstração (dia completo)

1. **admin** → Colaboradores → cadastrar um colaborador.
2. **caixa** → PDV → *Abrir caixa* (fundo de troco).
3. **gerente** → Entrada de mercadorias → registrar nota (com vencimento gera conta a pagar).
4. **caixa** → PDV → vender fichas e bebidas com pagamento combinado (ex.: PIX + dinheiro) → troco.
5. **tecnico** → Saída de peças → baixar botão para uma máquina.
6. **caixa** → Caixa → *Sangria* (o sistema pede login/senha do gerente).
7. **caixa** → Caixa → *Fechar caixa* com a contagem por forma de pagamento.
8. **gerente** → Fluxo de caixa → gerar o relatório do período.

## 5. Arquitetura (camadas)

```
src/
├── services/        # Acesso a dados
│   ├── supabase.ts  #   cliente Supabase
│   ├── api.ts       #   uma função por RPC do banco
│   └── types.ts     #   tipos compartilhados
├── context/         # Sessão (Auth), avisos (Toast), autorização de gerente/confirmação (Dialog)
├── hooks/           # useCarregar (carregamento + erro)
├── components/      # Layout, Modal, Badges, campos, ícones
├── pages/           # Uma tela por arquivo
├── navegacao.ts     # Menu e permissões por perfil
└── styles.css       # Tema visual
```

- **Interface** (`pages`, `components`) não acessa o banco diretamente: chama `services/api.ts`.
- **Regras de negócio** ficam no banco (funções PL/pgSQL), executadas em transações atômicas e validando perfil no servidor.
- Quando o banco responde `RN-04` (falta de alçada), o `DialogContext` abre o modal de autorização do gerente e repete a operação com as credenciais informadas.

## Regras de negócio aplicadas

| Regra | Onde |
|-------|------|
| RN-01 Caixa aberto para vender | `fn_registrar_venda` + bloqueio na tela do PDV |
| RN-02 Estoque nunca negativo | `CHECK` na tabela + funções + limite no carrinho |
| RN-03 Um caixa aberto por operador | índice único parcial + `fn_abrir_caixa` |
| RN-04 Alçada do gerente | `fn_autorizar` + modal de autorização |
| RN-05 Justificativa na quebra de caixa | `fn_fechar_caixa` + campo obrigatório no fechamento |
| RN-06 Exclusão lógica | triggers bloqueiam `DELETE`; telas usam inativar/cancelar |
| RN-07 Peça vinculada à máquina | `CHECK` + máquina obrigatória na saída para manutenção |
| RN-08 Senha com hash | bcrypt (`pgcrypto`) |

## Versionamento

```bash
git init
git add .
git commit -m "Primeira versão do ERP Fliperamada TI"
```
