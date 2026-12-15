// Números e datas da tela de analytics (pt-BR).

const INTEIRO = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 });
const DECIMAL = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

export const inteiro = (n: number) => INTEIRO.format(Math.round(n));
export const decimal = (n: number) => DECIMAL.format(n);

/** Parte de um total: nunca "0,0%" para algo real e pequeno, nunca "100%" para 99,6%. */
export function parte(valor: number, total: number) {
    if (total <= 0 || valor <= 0) return "0%";
    const pct = (100 * valor) / total;
    if (pct < 0.1) return "<0,1%";
    if (pct < 0.95) return `${DECIMAL.format(pct)}%`;
    if (pct > 99.5 && valor < total) return ">99%";
    return `${INTEIRO.format(pct)}%`;
}

/** Porcentagem já calculada (0–100), arredondada sem fingir 100% ou 0%. */
export function porcentagem(pct: number) {
    if (pct > 99.5 && pct < 100) return ">99%";
    if (pct > 0 && pct < 0.5) return "<1%";
    return `${INTEIRO.format(pct)}%`;
}

export function plural(n: number, singular: string, pluralTexto: string) {
    return `${inteiro(n)} ${n === 1 ? singular : pluralTexto}`;
}

/** 0 e marcas redondas até cobrir o máximo: 0, 5, 10, 15… */
export function marcasEixo(maximo: number, quantidade = 4): number[] {
    if (!(maximo > 0)) return [0, 1];
    const bruto = maximo / quantidade;
    const potencia = 10 ** Math.floor(Math.log10(bruto));
    const passo = [1, 2, 2.5, 5, 10].map((m) => m * potencia).find((s) => s >= bruto)!;
    // Contagens não têm meio: passo mínimo 1.
    const passoFinal = Math.max(1, passo);
    return Array.from({ length: Math.ceil(maximo / passoFinal) + 1 }, (_, i) => +(i * passoFinal).toFixed(10));
}

const DIAS_CURTOS = ["", "seg", "ter", "qua", "qui", "sex", "sáb", "dom"];
const DIAS_LONGOS = ["", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado", "Domingo"];

function diaDaSemana(iso: string) {
    const [ano, mes, dia] = iso.split("-").map(Number);
    return ((new Date(Date.UTC(ano, mes - 1, dia)).getUTCDay() + 6) % 7) + 1;
}

/** "2026-12-08" -> "08/12" */
export function diaMes(iso: string) {
    return `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
}

/** "2026-12-08" -> "Terça, 08/12" */
export function diaLongo(iso: string) {
    return `${DIAS_LONGOS[diaDaSemana(iso)]}, ${diaMes(iso)}`;
}

/** "2026-12-08" -> "ter" */
export function diaCurto(iso: string) {
    return DIAS_CURTOS[diaDaSemana(iso)];
}

/** "08/12 – 14/12" (com o ano só quando muda). */
export function intervalo(inicio: string, fim: string) {
    if (inicio === fim) return diaMes(inicio);
    const anoInicio = inicio.slice(0, 4);
    const anoFim = fim.slice(0, 4);
    return anoInicio === anoFim
        ? `${diaMes(inicio)} – ${diaMes(fim)}`
        : `${diaMes(inicio)}/${anoInicio} – ${diaMes(fim)}/${anoFim}`;
}
