export type TipoEquipamento = "notebook" | "celular";

export type Equipamento = {
    id: number;
    numero: string;
};

export type EquipamentoDisponivel = Equipamento & {
    /** Livre para emprestar: não está emprestado nem num estado que bloqueia. */
    disponivel: boolean;
    emprestado: boolean;
    /** Nome do estado atual ("Em manutenção"...) ou null se não tiver. */
    estado: string | null;
};

// ---------- Painel administrativo ----------

export const CORES_ESTADO = ["cinza", "vermelho", "laranja", "amarelo", "verde", "azul", "roxo"] as const;
export type CorEstado = (typeof CORES_ESTADO)[number];

export const NOMES_COR: Record<CorEstado, string> = {
    cinza: "Cinza",
    vermelho: "Vermelho",
    laranja: "Laranja",
    amarelo: "Amarelo",
    verde: "Verde",
    azul: "Azul",
    roxo: "Roxo",
};

export type EstadoEquipamento = {
    id: number;
    nome: string;
    descricao: string;
    cor: CorEstado;
    bloqueia_emprestimo: boolean;
    /** Quantos equipamentos estão neste estado agora. */
    total: number;
};

export type EquipamentoAdmin = Equipamento & {
    tipo: TipoEquipamento;
    estado_id: number | null;
    emprestado: boolean;
    /** Já participou de algum empréstimo (por isso não pode ser excluído). */
    tem_historico: boolean;
};

export type EquipamentosPorTipo = Record<TipoEquipamento, EquipamentoDisponivel[]>;

export type Emprestimo = {
    id: number;
    professor: string;
    /** Formato AAAA-MM-DD */
    data_emprestimo: string;
    tipo_emprestimo: TipoEquipamento;
    devolvido: boolean;
    /** ISO 8601 ou null se ainda não foi devolvido */
    devolvido_em: string | null;
    equipamentos: ItemEmprestimo[];
};

/** Um equipamento dentro de um empréstimo, com a situação dele. */
export type ItemEmprestimo = Equipamento & {
    /**
     * Id da linha deste item no empréstimo. Diferente de `id` (o equipamento):
     * o mesmo equipamento pode aparecer mais de uma vez num empréstimo, se
     * saiu numa troca e depois voltou.
     */
    item_id: number;
    /** ISO 8601 de quando este item voltou (devolução ou troca), ou null se ainda está com o professor. */
    devolvido_em: string | null;
    /** ISO 8601 de quando foi adicionado a um empréstimo já em andamento (null nos originais e nas trocas). */
    adicionado_em: string | null;
    /** Número do equipamento que entrou no lugar deste numa troca. */
    trocado_por: string | null;
    /** Número do equipamento que este substituiu numa troca. */
    no_lugar_de: string | null;
};

export const NOMES_TIPO: Record<TipoEquipamento, { singular: string; plural: string }> = {
    notebook: { singular: "Notebook", plural: "Notebooks" },
    celular: { singular: "Celular", plural: "Celulares" },
};
