import { LuCalendarDays, LuChartColumn, LuGamepad2, LuHistory, LuLayoutDashboard, LuPackage, LuPackageMinus, LuPackagePlus, LuReceipt, LuShoppingCart, LuTruck, LuUsers, LuWallet, } from 'react-icons/lu';

const TODOS = ['Gerente', 'Operador de Caixa', 'Técnico'];

export const PAGINAS = [
    { id: 'inicio', titulo: 'Início', grupo: 'Geral', icone: LuLayoutDashboard, perfis: TODOS },
    { id: 'pdv', titulo: 'PDV / Vendas', grupo: 'Balcão', icone: LuShoppingCart, perfis: ['Gerente', 'Operador de Caixa'] },
    { id: 'caixa', titulo: 'Caixa', grupo: 'Balcão', icone: LuWallet, perfis: ['Gerente', 'Operador de Caixa'] },
    { id: 'estoque', titulo: 'Estoque', grupo: 'Estoque', icone: LuPackage, perfis: TODOS },
    { id: 'entradas', titulo: 'Entrada de mercadorias', grupo: 'Estoque', icone: LuPackagePlus, perfis: ['Gerente'] },
    { id: 'saidas', titulo: 'Saída de peças e baixas', grupo: 'Estoque', icone: LuPackageMinus, perfis: ['Gerente', 'Técnico'] },
    { id: 'historico', titulo: 'Histórico', grupo: 'Estoque', icone: LuHistory, perfis: ['Gerente'] },
    { id: 'maquinas', titulo: 'Máquinas', grupo: 'Salão', icone: LuGamepad2, perfis: ['Gerente', 'Técnico'] },
    { id: 'fornecedores', titulo: 'Fornecedores', grupo: 'Cadastros', icone: LuTruck, perfis: ['Gerente'] },
    { id: 'colaboradores', titulo: 'Colaboradores', grupo: 'Cadastros', icone: LuUsers, perfis: [] },
    { id: 'escalas', titulo: 'Escalas e ponto', grupo: 'Equipe', icone: LuCalendarDays, perfis: TODOS },
    { id: 'financeiro', titulo: 'Contas', grupo: 'Financeiro', icone: LuReceipt, perfis: ['Gerente'] },
    { id: 'fluxo', titulo: 'Fluxo de caixa', grupo: 'Financeiro', icone: LuChartColumn, perfis: ['Gerente'] },
];

export const podeAcessar = (pagina, perfil) => perfil === 'Administrador' || pagina.perfis.includes(perfil);

export function navegar(id) {
    window.location.hash = `#/${id}`;
}

