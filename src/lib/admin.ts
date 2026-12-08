import "server-only";

import { db } from "@/lib/db";
import { TABELAS } from "@/lib/emprestimos";
import {
    CORES_ESTADO,
    type CorEstado,
    type EquipamentoAdmin,
    type EstadoEquipamento,
    type TipoEquipamento,
} from "@/lib/tipos";

// Consultas e validações do painel administrativo.
// Toda consulta usa parâmetros ($1, $2...): o texto digitado nunca vira SQL.

// ---------------------------------------------------------------
// Validação (lista do que é PERMITIDO, em vez de tentar barrar o proibido)
// ---------------------------------------------------------------

/** Letras, números, espaço e pontuação simples. Sem < > " ` ; = { } */
const NOME_ESTADO = /^[\p{L}\p{N} .,'()/-]{2,40}$/u;
const DESCRICAO_ESTADO = /^[\p{L}\p{N} .,'()/:!?%-]{0,200}$/u;
/** "05", "21", "A3", "LAB-02". Só letras sem acento, dígitos e hífen. */
const NUMERO_EQUIPAMENTO = /^[A-Z0-9-]{1,10}$/;

export type DadosEstado = {
    nome: string;
    descricao: string;
    cor: CorEstado;
    bloqueia_emprestimo: boolean;
};

/** Tira espaços sobrando; qualquer coisa que não seja texto vira null. */
function limpar(valor: unknown): string | null {
    return typeof valor === "string" ? valor.trim().replace(/\s+/g, " ") : null;
}

export function validarEstado(corpo: Record<string, unknown>): DadosEstado | string {
    const nome = limpar(corpo.nome);
    const descricao = limpar(corpo.descricao ?? "");
    const { cor, bloqueia_emprestimo } = corpo;

    if (nome === null || !NOME_ESTADO.test(nome)) {
        return "O nome deve ter de 2 a 40 caracteres: letras, números, espaço e pontuação simples.";
    }
    if (descricao === null || !DESCRICAO_ESTADO.test(descricao)) {
        return "A descrição aceita até 200 caracteres: letras, números e pontuação simples.";
    }
    if (typeof cor !== "string" || !CORES_ESTADO.includes(cor as CorEstado)) {
        return "Escolha uma das cores da lista.";
    }
    if (typeof bloqueia_emprestimo !== "boolean") {
        return "Informe se o estado bloqueia o empréstimo.";
    }
    return { nome, descricao, cor: cor as CorEstado, bloqueia_emprestimo };
}

/** Padroniza o número: maiúsculas e "5" -> "05" (igual aos já cadastrados). */
export function normalizarNumero(valor: unknown): string | null {
    if (typeof valor !== "string") return null;
    let numero = valor.trim().toUpperCase();
    if (/^\d$/.test(numero)) numero = `0${numero}`;
    return NUMERO_EQUIPAMENTO.test(numero) ? numero : null;
}

export function tipoValido(valor: unknown): valor is TipoEquipamento {
    return valor === "notebook" || valor === "celular";
}

// ---------------------------------------------------------------
// Estados
// ---------------------------------------------------------------

export async function listarEstados(): Promise<EstadoEquipamento[]> {
    const { rows } = await db.query<EstadoEquipamento>(`
        SELECT s.id, s.nome, s.descricao, s.cor, s.bloqueia_emprestimo,
               ((SELECT COUNT(*) FROM notebooks WHERE estado_id = s.id) +
                (SELECT COUNT(*) FROM celulares WHERE estado_id = s.id))::int AS total
        FROM estados_equipamento s
        ORDER BY LOWER(s.nome)
    `);
    return rows;
}

export async function criarEstado(dados: DadosEstado): Promise<number> {
    const { rows } = await db.query<{ id: number }>(
        `INSERT INTO estados_equipamento (nome, descricao, cor, bloqueia_emprestimo)
         VALUES ($1, $2, $3, $4) RETURNING id`,
        [dados.nome, dados.descricao, dados.cor, dados.bloqueia_emprestimo]
    );
    return rows[0].id;
}

export async function atualizarEstado(id: number, dados: DadosEstado): Promise<boolean> {
    const { rowCount } = await db.query(
        `UPDATE estados_equipamento
         SET nome = $2, descricao = $3, cor = $4, bloqueia_emprestimo = $5
         WHERE id = $1`,
        [id, dados.nome, dados.descricao, dados.cor, dados.bloqueia_emprestimo]
    );
    return (rowCount ?? 0) > 0;
}

/** Os equipamentos que estavam neste estado ficam sem estado (ON DELETE SET NULL). */
export async function excluirEstado(id: number): Promise<boolean> {
    const { rowCount } = await db.query("DELETE FROM estados_equipamento WHERE id = $1", [id]);
    return (rowCount ?? 0) > 0;
}

// ---------------------------------------------------------------
// Equipamentos
// ---------------------------------------------------------------

export async function listarEquipamentosAdmin(): Promise<EquipamentoAdmin[]> {
    const { rows } = await db.query<EquipamentoAdmin>(`
        SELECT 'notebook' AS tipo, n.id, n.numero, n.estado_id,
               EXISTS (SELECT 1 FROM emprestimo_notebooks en
                       WHERE en.notebook_id = n.id AND en.devolvido_em IS NULL) AS emprestado,
               EXISTS (SELECT 1 FROM emprestimo_notebooks en
                       WHERE en.notebook_id = n.id) AS tem_historico
        FROM notebooks n
        UNION ALL
        SELECT 'celular', c.id, c.numero, c.estado_id,
               EXISTS (SELECT 1 FROM emprestimo_celulares ec
                       WHERE ec.celular_id = c.id AND ec.devolvido_em IS NULL),
               EXISTS (SELECT 1 FROM emprestimo_celulares ec
                       WHERE ec.celular_id = c.id)
        FROM celulares c
        ORDER BY tipo DESC, id
    `);
    return rows;
}

/** Chave estrangeira violada (23503) aqui = estado_id que não existe. */
export async function criarEquipamento(
    tipo: TipoEquipamento,
    numero: string,
    estadoId: number | null
): Promise<number> {
    const { rows } = await db.query<{ id: number }>(
        `INSERT INTO ${TABELAS[tipo].equipamentos} (numero, estado_id) VALUES ($1, $2) RETURNING id`,
        [numero, estadoId]
    );
    return rows[0].id;
}

export async function definirEstadoEquipamento(
    tipo: TipoEquipamento,
    id: number,
    estadoId: number | null
): Promise<boolean> {
    const { rowCount } = await db.query(
        `UPDATE ${TABELAS[tipo].equipamentos} SET estado_id = $2 WHERE id = $1`,
        [id, estadoId]
    );
    return (rowCount ?? 0) > 0;
}

/**
 * Só exclui equipamento que nunca foi emprestado: apagar um com histórico
 * quebraria os registros antigos (o banco recusa com 23503).
 */
export async function excluirEquipamento(tipo: TipoEquipamento, id: number): Promise<boolean> {
    const { rowCount } = await db.query(
        `DELETE FROM ${TABELAS[tipo].equipamentos} WHERE id = $1`,
        [id]
    );
    return (rowCount ?? 0) > 0;
}
