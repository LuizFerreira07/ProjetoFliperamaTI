const moeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const numero = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 3 });

export const brl = (v) => moeda.format(Number(v ?? 0));

export const qtd = (v) => numero.format(Number(v ?? 0));

/** "2026-11-30" -> "30/11/2026" (sem conversão de fuso) */
export function data(iso) {
    if (!iso)
        return '—';
    const [a, m, d] = iso.slice(0, 10).split('-');
    return `${d}/${m}/${a}`;
}

export function dataHora(iso) {
    if (!iso)
        return '—';
    return new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
}

export function hora(iso) {
    if (!iso)
        return '—';
    return new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

/** Data local no formato YYYY-MM-DD (para inputs type=date) */
export function hojeISO(deslocamentoDias = 0) {
    const d = new Date();
    d.setDate(d.getDate() + deslocamentoDias);
    return isoLocal(d);
}

export function isoLocal(d) {
    const p = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** Aceita "12,50", "12.50" ou "1.234,56" */
export function parseValor(v) {
    if (typeof v === 'number')
        return v;
    if (!v)
        return 0;
    const s = v.trim();
    const normalizado = s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : s;
    const n = Number(normalizado);
    return Number.isFinite(n) ? n : NaN;
}

export const soDigitos = (v) => v.replace(/\D/g, '');

export function mascaraDocumento(v) {
    const d = soDigitos(v).slice(0, 14);
    if (d.length <= 11) {
        return d.replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d{1,2})$/, '$1-$2');
    }
    return d
        .replace(/^(\d{2})(\d)/, '$1.$2')
        .replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3')
        .replace(/\.(\d{3})(\d)/, '.$1/$2')
        .replace(/(\d{4})(\d)/, '$1-$2');
}

export function mascaraTelefone(v) {
    const d = soDigitos(v).slice(0, 11);
    if (d.length <= 10)
        return d.replace(/^(\d{2})(\d)/, '($1) $2').replace(/(\d{4})(\d)/, '$1-$2');
    return d.replace(/^(\d{2})(\d)/, '($1) $2').replace(/(\d{5})(\d)/, '$1-$2');
}

export const mensagemErro = (e) => e instanceof Error ? e.message : typeof e === 'string' ? e : 'Erro inesperado.';

export const iniciais = (nome) => nome.split(' ').filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase()).join('');

