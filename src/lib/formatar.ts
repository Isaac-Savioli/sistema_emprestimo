import { NOMES_TIPO, type Emprestimo, type TipoEquipamento } from "@/lib/tipos";

const FUSO = "America/Sao_Paulo";

/** "2026-12-05" -> "05/12/2026" (sem passar por Date, evita erro de fuso). */
export function formatarData(data: string) {
    const [ano, mes, dia] = data.slice(0, 10).split("-");
    return `${dia}/${mes}/${ano}`;
}

const FORMATO_DATA_HORA = new Intl.DateTimeFormat("pt-BR", {
    timeZone: FUSO,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
});

/**
 * "05/12/2026 14:30" sempre no horário de Brasília, independente do fuso do servidor.
 * Montado por partes para sair idêntico no servidor e no navegador (sem erro de hidratação).
 */
export function formatarDataHora(data: string | Date) {
    const partes = Object.fromEntries(
        FORMATO_DATA_HORA.formatToParts(new Date(data)).map(({ type, value }) => [type, value])
    );
    return `${partes.day}/${partes.month}/${partes.year} ${partes.hour}:${partes.minute}`;
}

/** Data de hoje (AAAA-MM-DD) no horário de Brasília. */
export function hojeISO() {
    return new Date().toLocaleDateString("en-CA", { timeZone: FUSO });
}

/** 1 -> "1 notebook", 3 -> "3 notebooks" */
export function contarEquipamentos(tipo: TipoEquipamento, quantidade: number) {
    const nome = quantidade === 1 ? NOMES_TIPO[tipo].singular : NOMES_TIPO[tipo].plural;
    return `${quantidade} ${nome.toLowerCase()}`;
}

/** Remove acentos e caixa para buscas ("José" encontra "jose"). */
export function normalizar(texto: string) {
    return texto.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim();
}

/** Busca por nome do professor (parcial) ou número exato do equipamento. */
export function filtrarEmprestimos(emprestimos: Emprestimo[], busca: string) {
    const termo = normalizar(busca);
    if (!termo) return emprestimos;

    return emprestimos.filter(
        (emprestimo) =>
            normalizar(emprestimo.professor).includes(termo) ||
            emprestimo.equipamentos.some((item) => normalizar(item.numero) === termo)
    );
}
