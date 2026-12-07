# 🕹️ Placar ERP

Sistema de gestão (ERP) para o **Placar**, um fliperama fictício. Ele cuida da venda de fichas e conveniência no balcão, do caixa, do estoque, da manutenção das máquinas, da equipe e do financeiro, tudo em um só lugar.

**🔗 Acesse online:** **[projeto-fliperama-ti.vercel.app](https://projeto-fliperama-ti.vercel.app)**

| Usuário de teste | Senha |
|------------------|-------|
| `admin` | `admin123` |

![Tela do PDV](docs/04-pdv-carrinho.png)

> Projeto do curso **Técnico em Desenvolvimento de Sistemas — SENAC**
> Docente: Alan Motta Schumacher · Entrega: 02/12/2026
> No documento de escopo, o fliperama aparece como *Fliperamada TI*; o projeto ganhou o nome **Placar**.

---

## Sumário

1. [Funcionalidades](#funcionalidades)
2. [Tecnologias](#tecnologias)
3. [Usuários de teste](#usuários-de-teste)
4. [Como rodar no seu computador](#como-rodar-no-seu-computador)
5. [Publicação na Vercel](#publicação-na-vercel)
6. [Arquitetura](#arquitetura)
7. [Banco de dados](#banco-de-dados)
8. [Regras de negócio](#regras-de-negócio)
9. [Documentação do projeto](#documentação-do-projeto)

---

## Funcionalidades

| Módulo | O que faz |
|--------|-----------|
| **PDV** | Venda de fichas e produtos, com pagamento combinado (PIX + dinheiro, por exemplo) e cálculo de troco |
| **Caixa** | Abertura com fundo de troco, sangria, suprimento e fechamento conferido por forma de pagamento |
| **Estoque** | Entrada de mercadorias por nota fiscal e saída de peças para manutenção |
| **Máquinas** | Cadastro das máquinas e histórico de manutenção |
| **Equipe** | Colaboradores, perfis de acesso, escalas e ponto |
| **Financeiro** | Contas a pagar e receber, e relatório de fluxo de caixa |
| **Dashboard** | Resumo do dia para o gerente |

<p align="center">
  <img src="docs/10-dashboard-gerente.png" width="49%" alt="Dashboard do gerente">
  <img src="docs/08-fechamento.png" width="49%" alt="Fechamento de caixa">
</p>

## Tecnologias

- **Front-end:** React 19 + Vite, em JavaScript
- **Banco de dados:** Supabase (PostgreSQL), com as regras de negócio em funções PL/pgSQL
- **Ícones:** react-icons (Lucide)
- **Hospedagem:** Vercel
- **Versionamento:** Git + GitHub

## Usuários de teste

| Perfil | Usuário | Senha | Pode acessar |
|--------|---------|-------|--------------|
| Administrador | `admin` | `admin123` | Tudo, inclusive o cadastro de colaboradores |
| Gerente | `gerente` | `gerente123` | Operações, estornos, sangrias, ajustes e relatórios |
| Operador de caixa | `caixa` | `caixa123` | PDV, caixa, consulta de estoque e ponto |
| Técnico | `tecnico` | `tecnico123` | Máquinas, saída de peças e consulta de estoque |

## Como rodar no seu computador

**Você vai precisar de:** Node.js 18 ou superior e uma conta gratuita no [Supabase](https://supabase.com).

### 1. Criar o banco

1. Crie um projeto novo no Supabase.
2. Abra **SQL Editor → New query**, cole o conteúdo de [`supabase/placar_supabase.sql`](supabase/placar_supabase.sql) e clique em **Run**. O script cria as tabelas, as regras, as funções e os dados de teste.
3. Repita o passo 2 com [`supabase/correcao_senha_nula.sql`](supabase/correcao_senha_nula.sql). Esse script bloqueia login com senha vazia.

### 2. Configurar e rodar o app

```bash
git clone https://github.com/LuizFerreira07/ProjetoFliperamaTI.git
cd ProjetoFliperamaTI
npm install
cp .env.example .env      # no Windows: copy .env.example .env
```

Preencha o `.env` com os dados de **Project Settings → API** do Supabase:

```env
VITE_SUPABASE_URL=https://SEU-PROJETO.supabase.co
VITE_SUPABASE_ANON_KEY=sua-chave-anon-public
```

```bash
npm run dev      # abre em http://localhost:5173
npm run build    # gera a versão de produção na pasta dist/
```

> ⚠️ O `.env` tem as chaves do seu banco e **não vai para o GitHub**: ele está no `.gitignore`.

## Publicação na Vercel

1. Na Vercel, clique em **Add New → Project** e importe este repositório. A Vercel detecta o Vite sozinha.
2. Em **Settings → Environment Variables**, cadastre `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`.
3. Faça um **Redeploy**. As variáveis só entram num build novo.

Cada `git push` na branch `main` publica uma nova versão automaticamente.

## Arquitetura

O projeto é separado em camadas: a interface nunca acessa o banco diretamente.

```
src/
├── services/          # Acesso a dados
│   ├── supabase.js    #   cliente do Supabase
│   ├── api.js         #   uma função para cada RPC do banco
│   └── types.js       #   constantes compartilhadas
├── context/           # Sessão (Auth), avisos (Toast) e autorização do gerente (Dialog)
├── hooks/             # useCarregar: carregamento e tratamento de erro
├── components/        # Layout, Modal, campos e ícones
├── pages/             # Uma tela por arquivo
├── utils/             # Formatação de moeda, datas etc.
├── navegacao.js       # Menu e permissões por perfil
└── styles.css         # Tema visual
```

```
Tela (pages) → services/api.js → Supabase RPC → função PL/pgSQL → tabelas
```

- As **regras de negócio ficam no banco** e rodam em transações atômicas: ou a venda inteira é gravada, ou nada é.
- O **perfil do usuário é validado no servidor**, não só na tela.
- Quando uma operação exige o gerente (RN-04), o sistema abre um modal pedindo o login dele e repete a operação já autorizada.

## Banco de dados

São **19 tabelas** em 4 módulos: Gestão de pessoal, Entradas e estoque, Caixa e vendas, e Financeiro. O modelo está normalizado até a 3ª forma normal.

- **Segurança:** RLS ativado e acesso direto às tabelas bloqueado. O app só conversa com o banco por funções RPC que exigem um token de sessão.
- **Senhas:** guardadas com hash bcrypt (`pgcrypto`), nunca em texto puro.
- **DER:** [`outros/DER/`](outros/DER)

## Regras de negócio

| Regra | Como foi implementada |
|-------|------------------------|
| RN-01 Só vende com caixa aberto | `fn_registrar_venda` + bloqueio na tela do PDV |
| RN-02 Estoque nunca negativo | `CHECK (estoque_atual >= 0)` + validação no carrinho |
| RN-03 Um caixa aberto por operador | Índice único parcial + `fn_abrir_caixa` |
| RN-04 Alçada do gerente | `fn_autorizar` + modal de autorização |
| RN-05 Justificativa na quebra de caixa | Campo obrigatório no fechamento |
| RN-06 Exclusão lógica | Triggers bloqueiam `DELETE`; as telas inativam ou cancelam |
| RN-07 Peça vinculada à máquina | `CHECK` + máquina obrigatória na saída para manutenção |
| RN-08 Senha com hash | bcrypt (`pgcrypto`) |

## Documentação do projeto

| Documento | Onde está |
|-----------|-----------|
| Manual do usuário (ABNT) | [`outros/Manual_do_Usuario_Placar_ERP.docx`](outros/Manual_do_Usuario_Placar_ERP.docx) |
| Documentação técnica (ABNT) | [`outros/Documentacao_Tecnica_Placar_ERP.docx`](outros/Documentacao_Tecnica_Placar_ERP.docx) |
| Diagrama entidade-relacionamento (Figma) | [`outros/DER/`](outros/DER) |
| Script do banco | [`supabase/placar_supabase.sql`](supabase/placar_supabase.sql) |
| Capturas de tela | [`docs/`](docs) |

---

Desenvolvido por **Luiz Ferreira** · SENAC · 2026
