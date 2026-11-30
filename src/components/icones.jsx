import { LuBanknote, LuCoffee, LuCoins, LuCookie, LuCreditCard, LuPackage, LuQrCode, LuWalletCards, LuWrench, } from 'react-icons/lu';

export function iconeCategoria(categoria) {
    switch (categoria) {
        case 'Fichas/Créditos': return { Icone: LuCoins, classe: 'cat-fichas' };
        case 'Bebidas': return { Icone: LuCoffee, classe: 'cat-bebidas' };
        case 'Snacks': return { Icone: LuCookie, classe: 'cat-snacks' };
        case 'Peças de Manutenção': return { Icone: LuWrench, classe: 'cat-pecas' };
        default: return { Icone: LuPackage, classe: 'cat-bebidas' };
    }
}

export const ICONE_FORMA = {
    Dinheiro: LuBanknote,
    PIX: LuQrCode,
    'Cartão de Débito': LuWalletCards,
    'Cartão de Crédito': LuCreditCard,
};

export const ROTULO_FORMA = {
    Dinheiro: 'Dinheiro',
    PIX: 'PIX',
    'Cartão de Débito': 'Débito',
    'Cartão de Crédito': 'Crédito',
};

