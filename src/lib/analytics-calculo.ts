// Cálculos da tela de analytics, sem banco e sem fuso: recebe as linhas já
// lidas (datas como AAAA-MM-DD no horário de Brasília) e devolve tudo pronto
// para desenhar. Fica separado das consultas para poder ser testado com uma
// fixture (ver analytics-calculo.test.ts).
//
// Só "import type" aqui: o arquivo roda direto no Node nos testes.

export type Tipo = "notebook" | "celular";

/** Uma linha de item de empréstimo (cada saída de um equipamento). */
export type ItemBruto = {
    emprestimoId: number;
    professor: string;
    /** Data do empréstimo, AAAA-MM-DD. */
    data: string;
    tipo: Tipo;
    equipamentoId: number;
    /** Data local (Brasília) em que voltou, ou null se ainda está com o professor. */
    devolvidoData: string | null;
    /** Hora local (0–23) em que voltou. */
    devolvidoHora: number | null;
    /** "14:05" (horário local da devolução), para o histórico. */
    devolvidoHorario?: string | null;
};

export type EquipamentoBruto = {
    tipo: Tipo;
    id: number;
    numero: string;
    estado: string | null;
    cor: string | null;
    bloqueia: boolean;
};

export const PERIODOS = ["7", "30", "90", "tudo"] as const;
export type ChavePeriodo = (typeof PERIODOS)[number];

export const ROTULO_PERIODO: Record<ChavePeriodo, string> = {
    "7": "7 dias",
    "30": "30 dias",
    "90": "90 dias",
    tudo: "Tudo",
};

/** Abaixo disto, "devolução no mesmo dia" de um dia letivo aparece como problema. */
export const META_MESMO_DIA = 90;

/** Quantos dias letivos o mapa de equipamentos mostra. */
export const DIAS_MAPA = 10;

/** Acima de tantos dias no gráfico, agrupa por semana. */
const MAX_BARRAS_DIARIAS = 66;

// ---------------------------------------------------------------
// Datas (AAAA-MM-DD, aritmética em UTC para não depender do fuso)
// ---------------------------------------------------------------

const DIA_MS = 86_400_000;

// As mesmas poucas centenas de datas são lidas milhares de vezes por cálculo:
// guardar o resultado tira a leitura do caminho quente.
const MS_DA_DATA = new Map<string, number>();

function paraMs(iso: string) {
    let ms = MS_DA_DATA.get(iso);
    if (ms === undefined) {
        ms = Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)));
        MS_DA_DATA.set(iso, ms);
    }
    return ms;
}

function deMs(ms: number) {
    return new Date(ms).toISOString().slice(0, 10);
}

export function somarDias(iso: string, dias: number) {
    return deMs(paraMs(iso) + dias * DIA_MS);
}

export function diferencaDias(depois: string, antes: string) {
    return Math.round((paraMs(depois) - paraMs(antes)) / DIA_MS);
}

/** 1 = segunda … 7 = domingo */
export function diaDaSemana(iso: string) {
    // 01/01/1970 foi uma quinta (4).
    return ((Math.floor(paraMs(iso) / DIA_MS) + 3) % 7) + 1;
}

export function ehLetivo(iso: string) {
    return diaDaSemana(iso) <= 5;
}

/** Os `quantidade` dias letivos que terminam em `ate` (inclusive), do mais antigo ao mais novo. */
function ultimosLetivos(ate: string, quantidade: number) {
    const dias: string[] = [];
    for (let dia = ate; dias.length < quantidade; dia = somarDias(dia, -1)) {
        if (ehLetivo(dia)) dias.unshift(dia);
    }
    return dias;
}

function segundaDaSemana(iso: string) {
    return somarDias(iso, 1 - diaDaSemana(iso));
}

// ---------------------------------------------------------------
// Texto
// ---------------------------------------------------------------

const CHAVE_DO_NOME = new Map<string, string>();

/** "José " e "jose" são o mesmo professor. */
export function chaveProfessor(nome: string) {
    let chave = CHAVE_DO_NOME.get(nome);
    if (chave === undefined) {
        chave = nome.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim().replace(/\s+/g, " ");
        CHAVE_DO_NOME.set(nome, chave);
    }
    return chave;
}

// Comparadores criados uma vez: localeCompare com idioma ou opções monta um
// comparador novo a cada chamada, e as ordenações chamam milhares de vezes.
const TEXTO = new Intl.Collator("pt-BR");
const NUMERO = new Intl.Collator("pt-BR", { numeric: true });

/** Ordem alfabética em português ("Ângela" junto de "Ana"). */
export const compararTexto = TEXTO.compare;

const NOMES_DIA = ["", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado", "Domingo"];

// ---------------------------------------------------------------
// Tipos do resultado
// ---------------------------------------------------------------

export type ChaveMetrica = "emprestimos" | "itens" | "professores" | "mesmoDia";

export type ValoresMetricas = {
    emprestimos: number;
    itens: number;
    professores: number;
    /** % devolvido no mesmo dia (null sem base: nenhum dia fechado). */
    mesmoDia: number | null;
    mesmoDiaBase: number;
};

export type Comparacao = {
    /** Dias letivos fechados comparados de cada lado. */
    dias: number;
    atual: ValoresMetricas;
    anterior: ValoresMetricas;
};

export type Barra = {
    /** Primeiro dia do grupo (o próprio dia, ou a segunda-feira da semana). */
    inicio: string;
    fim: string;
    valores: ValoresMetricas;
    /** Mesmo dia letivo do período anterior (só no modo diário com comparação). */
    anterior: ValoresMetricas | null;
    /** Ainda em andamento (hoje, ou a semana de hoje). */
    parcial: boolean;
};

export type LinhaRanking = { nome: string; valor: number; detalhe?: string };

export type AtrasoProfessor = {
    nome: string;
    /** Itens que voltaram num dia depois do empréstimo, ou que ainda estão fora de um dia anterior. */
    atrasos: number;
    /** Itens do professor no período com o dia já encerrado (base da porcentagem). */
    itens: number;
    /** Maior atraso em dias (contando os que ainda estão fora até hoje). */
    maiorAtraso: number;
    /** Desses atrasos, quantos ainda não voltaram. */
    aindaFora: number;
};

export type Atrasado = {
    emprestimoId: number;
    professor: string;
    data: string;
    tipo: Tipo;
    numero: string;
    diasFora: number;
};

export type FrotaTipo = {
    total: number;
    emUso: number;
    atrasados: number;
    livres: number;
    indisponiveis: number;
    /** Indisponíveis por estado (só os que não estão emprestados). */
    estados: { nome: string; cor: string; quantidade: number }[];
};

export type CelulaMapa = {
    /** Saídas deste equipamento no dia. */
    saidas: number;
    professores: string[];
    /** "atrasado": saiu neste dia e ainda não voltou; "fora": continua fora desde um dia anterior; "agora": saiu hoje e está fora. */
    marca: "atrasado" | "fora" | "agora" | null;
};

export type LinhaMapa = {
    tipo: Tipo;
    id: number;
    numero: string;
    estado: string | null;
    cor: string | null;
    bloqueia: boolean;
    /** Onde o equipamento está agora. */
    situacao: "livre" | "fora" | "atrasado";
    celulas: CelulaMapa[];
    usoPeriodo: number;
};

export type AnalyticsPeriodo = {
    chave: ChavePeriodo;
    inicio: string;
    fim: string;
    /** Dias letivos (e dias com empréstimo) no período. */
    diasNoPeriodo: number;
    total: ValoresMetricas;
    comparacao: Comparacao | null;
    agrupamento: "dia" | "semana";
    barras: Barra[];
    resumo: {
        mediaPorDia: number;
        pico: { valor: number; inicio: string; fim: string } | null;
        itensPorEmprestimo: number | null;
        notebooks: number;
        celulares: number;
    };
    professores: { linhas: LinhaRanking[]; total: number; restantes: number; emprestimos: number };
    /** Professores com mais itens devolvidos depois do dia (ou ainda fora de um dia anterior). */
    atrasosProfessores: { linhas: AtrasoProfessor[]; total: number; restantes: number };
    diasSemana: { dia: number; nome: string; emprestimos: number; ocorrencias: number; media: number }[];
    horasDevolucao: { hora: number; itens: number }[];
    tempoDevolucao: { chave: string; nome: string; itens: number; problema: boolean }[];
    mapa: LinhaMapa[];
    parados: LinhaMapa[];
};

/** Situação de cada equipamento agora (a mesma regra da frota: emprestado vale mais que o estado). */
export type EquipamentoAgora = {
    tipo: Tipo;
    id: number;
    numero: string;
    estado: string | null;
    cor: string | null;
    bloqueia: boolean;
    situacao: "livre" | "em-uso" | "atrasado" | "indisponivel";
    emprestimo: { id: number; professor: string; data: string; dias: number } | null;
};

export type AnalyticsAgora = {
    hoje: string;
    frota: Record<Tipo, FrotaTipo>;
    atrasados: Atrasado[];
    diasMapa: string[];
    equipamentos: EquipamentoAgora[];
};

export type Analytics = {
    agora: AnalyticsAgora;
    periodos: Record<ChavePeriodo, AnalyticsPeriodo>;
    /** Todos os dias com empréstimo, do mais recente ao mais antigo (para os detalhes). */
    agenda: DiaAgenda[];
};

// ---------------------------------------------------------------
// Métricas de um conjunto de linhas
// ---------------------------------------------------------------

function medir(linhas: ItemBruto[], hoje: string): ValoresMetricas {
    const emprestimos = new Set<number>();
    const professores = new Set<string>();
    let base = 0;
    let noMesmoDia = 0;

    for (const linha of linhas) {
        emprestimos.add(linha.emprestimoId);
        professores.add(chaveProfessor(linha.professor));
        // Hoje ainda não acabou: um item de hoje que está fora não é "atraso".
        if (linha.data < hoje) {
            base++;
            // Devolução com data anterior ao empréstimo (data digitada errada) conta como mesmo dia.
            if (linha.devolvidoData !== null && linha.devolvidoData <= linha.data) noMesmoDia++;
        }
    }

    return {
        emprestimos: emprestimos.size,
        itens: linhas.length,
        professores: professores.size,
        mesmoDia: base > 0 ? (100 * noMesmoDia) / base : null,
        mesmoDiaBase: base,
    };
}

function agruparPorData(itens: ItemBruto[]) {
    const mapa = new Map<string, ItemBruto[]>();
    for (const item of itens) {
        const lista = mapa.get(item.data);
        if (lista) lista.push(item);
        else mapa.set(item.data, [item]);
    }
    return mapa;
}

function linhasDosDias(porData: Map<string, ItemBruto[]>, dias: string[]) {
    return dias.flatMap((dia) => porData.get(dia) ?? []);
}

/**
 * Início, fim e dias do período: os letivos, mais qualquer outro dia que
 * tenha empréstimo (assim a soma das barras sempre bate com o total).
 */
function janelaDoPeriodo(chave: ChavePeriodo, itens: ItemBruto[], porData: Map<string, ItemBruto[]>, hoje: string) {
    const primeiraData = itens.reduce((menor, item) => (item.data < menor ? item.data : menor), hoje);
    const inicio = chave === "tudo" ? primeiraData : somarDias(hoje, -(Number(chave) - 1));
    const fim = hoje;
    const dias: string[] = [];
    for (let dia = inicio; dia <= fim; dia = somarDias(dia, 1)) {
        if (ehLetivo(dia) || porData.has(dia)) dias.push(dia);
    }
    return { inicio, fim, dias };
}

/**
 * Dias de atraso de um item: quantos dias depois do empréstimo ele voltou,
 * ou há quantos dias está fora (se saiu antes de hoje). 0 = sem atraso.
 */
function diasDeAtraso(item: ItemBruto, hoje: string) {
    if (item.devolvidoData !== null) return Math.max(0, diferencaDias(item.devolvidoData, item.data));
    return item.data < hoje ? diferencaDias(hoje, item.data) : 0;
}

/** Uma linha por equipamento: saídas em cada dia de `dias` e o total em `linhasPeriodo`. */
function montarLinhasMapa(
    equipamentos: EquipamentoBruto[],
    dias: string[],
    linhasPeriodo: ItemBruto[],
    porData: Map<string, ItemBruto[]>,
    fora: Map<string, Fora>
): LinhaMapa[] {
    const usoNoPeriodo = new Map<string, number>();
    for (const linha of linhasPeriodo) {
        const chaveEq = chaveEquipamento(linha.tipo, linha.equipamentoId);
        usoNoPeriodo.set(chaveEq, (usoNoPeriodo.get(chaveEq) ?? 0) + 1);
    }
    // Saídas por equipamento e dia, montado uma vez (e não filtrando o dia inteiro a cada célula).
    const porEquipamentoDia = new Map<string, ItemBruto[]>();
    for (const dia of dias) {
        for (const linha of porData.get(dia) ?? []) {
            const chave = `${chaveEquipamento(linha.tipo, linha.equipamentoId)}|${dia}`;
            const lista = porEquipamentoDia.get(chave);
            if (lista) lista.push(linha);
            else porEquipamentoDia.set(chave, [linha]);
        }
    }

    return equipamentos.map((eq) => {
        const chaveEq = chaveEquipamento(eq.tipo, eq.id);
        const situacao = fora.get(chaveEq);
        const celulas = dias.map((dia): CelulaMapa => {
            const doDia = porEquipamentoDia.get(`${chaveEq}|${dia}`) ?? [];
            let marca: CelulaMapa["marca"] = null;
            if (situacao) {
                if (situacao.item.data === dia) marca = situacao.atrasado ? "atrasado" : "agora";
                else if (situacao.atrasado && dia > situacao.item.data) marca = "fora";
            }
            return {
                saidas: doDia.length,
                professores: [...new Set(doDia.map((linha) => linha.professor.trim()))],
                marca,
            };
        });
        return {
            tipo: eq.tipo,
            id: eq.id,
            numero: eq.numero,
            estado: eq.estado,
            cor: eq.cor,
            bloqueia: eq.bloqueia,
            situacao: situacao ? (situacao.atrasado ? "atrasado" : "fora") : "livre",
            celulas,
            usoPeriodo: usoNoPeriodo.get(chaveEq) ?? 0,
        };
    });
}

// ---------------------------------------------------------------
// Situação atual (não depende do período)
// ---------------------------------------------------------------

type Fora = { item: ItemBruto; atrasado: boolean };

function chaveEquipamento(tipo: Tipo, id: number) {
    return `${tipo}:${id}`;
}

function calcularAgora(itens: ItemBruto[], equipamentos: EquipamentoBruto[], hoje: string) {
    const fora = new Map<string, Fora>();
    for (const item of itens) {
        if (item.devolvidoData === null) {
            fora.set(chaveEquipamento(item.tipo, item.equipamentoId), { item, atrasado: item.data < hoje });
        }
    }

    const numeroDe = new Map(equipamentos.map((eq) => [chaveEquipamento(eq.tipo, eq.id), eq.numero]));

    const frota = {} as Record<Tipo, FrotaTipo>;
    for (const tipo of ["notebook", "celular"] as const) {
        const doTipo = equipamentos.filter((eq) => eq.tipo === tipo);
        const estados = new Map<string, { nome: string; cor: string; quantidade: number }>();
        const resultado: FrotaTipo = { total: doTipo.length, emUso: 0, atrasados: 0, livres: 0, indisponiveis: 0, estados: [] };

        for (const eq of doTipo) {
            const situacao = fora.get(chaveEquipamento(tipo, eq.id));
            // Emprestado conta como emprestado mesmo que tenha ganhado um estado depois:
            // fisicamente ele está com o professor.
            if (situacao?.atrasado) resultado.atrasados++;
            else if (situacao) resultado.emUso++;
            else if (eq.bloqueia) {
                resultado.indisponiveis++;
                const nome = eq.estado ?? "Indisponível";
                const atual = estados.get(nome) ?? { nome, cor: eq.cor ?? "cinza", quantidade: 0 };
                atual.quantidade++;
                estados.set(nome, atual);
            } else resultado.livres++;
        }
        resultado.estados = [...estados.values()].sort((a, b) => b.quantidade - a.quantidade || compararTexto(a.nome, b.nome));
        frota[tipo] = resultado;
    }

    const atrasados: Atrasado[] = [...fora.values()]
        .filter((situacao) => situacao.atrasado)
        .map(({ item }) => ({
            emprestimoId: item.emprestimoId,
            professor: item.professor,
            data: item.data,
            tipo: item.tipo,
            numero: numeroDe.get(chaveEquipamento(item.tipo, item.equipamentoId)) ?? String(item.equipamentoId),
            diasFora: diferencaDias(hoje, item.data),
        }))
        .sort((a, b) => (a.data < b.data ? -1 : a.data > b.data ? 1 : 0) || NUMERO.compare(a.numero, b.numero));

    const equipamentosAgora: EquipamentoAgora[] = equipamentos.map((eq) => {
        const situacao = fora.get(chaveEquipamento(eq.tipo, eq.id));
        return {
            tipo: eq.tipo,
            id: eq.id,
            numero: eq.numero,
            estado: eq.estado,
            cor: eq.cor,
            bloqueia: eq.bloqueia,
            situacao: situacao ? (situacao.atrasado ? "atrasado" : "em-uso") : eq.bloqueia ? "indisponivel" : "livre",
            emprestimo: situacao
                ? {
                      id: situacao.item.emprestimoId,
                      professor: situacao.item.professor.trim(),
                      data: situacao.item.data,
                      dias: diferencaDias(hoje, situacao.item.data),
                  }
                : null,
        };
    });

    return { fora, frota, atrasados, equipamentosAgora };
}

// ---------------------------------------------------------------
// Período
// ---------------------------------------------------------------

function calcularPeriodo(
    chave: ChavePeriodo,
    itens: ItemBruto[],
    porData: Map<string, ItemBruto[]>,
    equipamentos: EquipamentoBruto[],
    fora: Map<string, Fora>,
    diasMapa: string[],
    hoje: string
): AnalyticsPeriodo {
    const { inicio, fim, dias } = janelaDoPeriodo(chave, itens, porData, hoje);
    const linhas = linhasDosDias(porData, dias);
    const total = medir(linhas, hoje);

    // Comparação: o mesmo número de dias letivos logo antes do início, alinhados
    // um a um. Hoje fica de fora dos dois lados porque ainda não acabou.
    const letivos = dias.filter(ehLetivo);
    const anteriores = chave === "tudo" ? [] : ultimosLetivos(somarDias(inicio, -1), letivos.length);
    let comparacao: Comparacao | null = null;
    if (anteriores.length > 0) {
        const fechados = letivos.filter((dia) => dia < hoje);
        const pares = anteriores.slice(0, fechados.length);
        comparacao = {
            dias: fechados.length,
            atual: medir(linhasDosDias(porData, fechados), hoje),
            anterior: medir(linhasDosDias(porData, pares), hoje),
        };
    }

    // Barras
    const agrupamento = dias.length > MAX_BARRAS_DIARIAS ? "semana" : "dia";
    let barras: Barra[];
    if (agrupamento === "dia") {
        const anteriorDe = new Map(letivos.map((dia, i) => [dia, anteriores[i]]));
        barras = dias.map((dia) => {
            const par = anteriorDe.get(dia);
            return {
                inicio: dia,
                fim: dia,
                valores: medir(porData.get(dia) ?? [], hoje),
                anterior: par ? medir(porData.get(par) ?? [], hoje) : null,
                parcial: dia === hoje,
            };
        });
    } else {
        const semanas = new Map<string, string[]>();
        for (const dia of dias) {
            const segunda = segundaDaSemana(dia);
            const lista = semanas.get(segunda);
            if (lista) lista.push(dia);
            else semanas.set(segunda, [dia]);
        }
        barras = [...semanas.values()].map((diasDaSemana) => ({
            inicio: diasDaSemana[0],
            fim: diasDaSemana[diasDaSemana.length - 1],
            valores: medir(linhasDosDias(porData, diasDaSemana), hoje),
            anterior: null,
            parcial: diasDaSemana.includes(hoje),
        }));
    }

    // Resumo
    let pico: AnalyticsPeriodo["resumo"]["pico"] = null;
    for (const barra of barras) {
        if (barra.valores.emprestimos > 0 && (!pico || barra.valores.emprestimos > pico.valor)) {
            pico = { valor: barra.valores.emprestimos, inicio: barra.inicio, fim: barra.fim };
        }
    }
    const resumo = {
        mediaPorDia: dias.length > 0 ? total.emprestimos / dias.length : 0,
        pico,
        itensPorEmprestimo: total.emprestimos > 0 ? total.itens / total.emprestimos : null,
        notebooks: linhas.filter((linha) => linha.tipo === "notebook").length,
        celulares: linhas.filter((linha) => linha.tipo === "celular").length,
    };

    // Professores (grafias diferentes do mesmo nome contam juntas; aparece a mais usada)
    type Acumulado = {
        emprestimos: Set<number>;
        itens: number;
        grafias: Map<string, number>;
        fechados: number;
        atrasos: number;
        maiorAtraso: number;
        aindaFora: number;
    };
    const porProfessor = new Map<string, Acumulado>();
    for (const linha of linhas) {
        const chaveNome = chaveProfessor(linha.professor);
        const atual: Acumulado = porProfessor.get(chaveNome) ?? {
            emprestimos: new Set(),
            itens: 0,
            grafias: new Map(),
            fechados: 0,
            atrasos: 0,
            maiorAtraso: 0,
            aindaFora: 0,
        };
        atual.emprestimos.add(linha.emprestimoId);
        atual.itens++;
        const grafia = linha.professor.trim();
        atual.grafias.set(grafia, (atual.grafias.get(grafia) ?? 0) + 1);
        // Atraso: voltou num dia depois do empréstimo, ou ainda está fora de um dia anterior.
        // Itens de hoje que ainda estão fora não contam (o dia não acabou).
        if (linha.data < hoje || linha.devolvidoData !== null) {
            atual.fechados++;
            const dias = diasDeAtraso(linha, hoje);
            if (dias > 0) {
                atual.atrasos++;
                atual.maiorAtraso = Math.max(atual.maiorAtraso, dias);
                if (linha.devolvidoData === null) atual.aindaFora++;
            }
        }
        porProfessor.set(chaveNome, atual);
    }
    const nomeMaisUsado = (professor: Acumulado) =>
        [...professor.grafias.entries()].sort((a, b) => b[1] - a[1] || compararTexto(a[0], b[0]))[0][0];
    const rankingProfessores = [...porProfessor.values()]
        .map((professor) => ({
            nome: nomeMaisUsado(professor),
            valor: professor.emprestimos.size,
            detalhe: `${professor.itens} ${professor.itens === 1 ? "item" : "itens"}`,
        }))
        .sort((a, b) => b.valor - a.valor || compararTexto(a.nome, b.nome));
    // Ordem: mais atrasos; empate, a maior proporção; depois o maior atraso.
    const rankingAtrasos: AtrasoProfessor[] = [...porProfessor.values()]
        .filter((professor) => professor.atrasos > 0)
        .map((professor) => ({
            nome: nomeMaisUsado(professor),
            atrasos: professor.atrasos,
            itens: professor.fechados,
            maiorAtraso: professor.maiorAtraso,
            aindaFora: professor.aindaFora,
        }))
        .sort(
            (a, b) =>
                b.atrasos - a.atrasos ||
                b.atrasos / b.itens - a.atrasos / a.itens ||
                b.maiorAtraso - a.maiorAtraso ||
                compararTexto(a.nome, b.nome)
        );
    // 5 linhas: mesma altura dos outros painéis da linha (dias da semana, tempo até devolver).
    const LIMITE_PROFESSORES = 5;

    // Dias da semana: média por ocorrência, porque o período pode ter mais segundas que sextas.
    const diasSemana = [1, 2, 3, 4, 5].map((numero) => {
        const ocorrencias = letivos.filter((dia) => diaDaSemana(dia) === numero);
        const emprestimos = new Set(linhasDosDias(porData, ocorrencias).map((linha) => linha.emprestimoId)).size;
        return {
            dia: numero,
            nome: NOMES_DIA[numero],
            emprestimos,
            ocorrencias: ocorrencias.length,
            media: ocorrencias.length > 0 ? emprestimos / ocorrencias.length : 0,
        };
    });

    // Horário de devolução (itens do período que já voltaram)
    const porHora = new Map<number, number>();
    for (const linha of linhas) {
        if (linha.devolvidoHora !== null) porHora.set(linha.devolvidoHora, (porHora.get(linha.devolvidoHora) ?? 0) + 1);
    }
    const horasComDados = [...porHora.keys()];
    const primeiraHora = Math.min(7, ...horasComDados);
    const ultimaHora = Math.max(18, ...horasComDados);
    const horasDevolucao = [];
    for (let hora = primeiraHora; hora <= ultimaHora; hora++) horasDevolucao.push({ hora, itens: porHora.get(hora) ?? 0 });

    // Tempo até devolver
    const faixas = { mesmo: 0, um: 0, semana: 0, mais: 0, fora: 0 };
    for (const linha of linhas) {
        if (linha.devolvidoData === null) {
            if (linha.data < hoje) faixas.fora++;
            continue;
        }
        const dias = Math.max(0, diferencaDias(linha.devolvidoData, linha.data));
        if (dias === 0) faixas.mesmo++;
        else if (dias === 1) faixas.um++;
        else if (dias <= 7) faixas.semana++;
        else faixas.mais++;
    }
    const tempoDevolucao = [
        { chave: "mesmo", nome: "Mesmo dia", itens: faixas.mesmo, problema: false },
        { chave: "um", nome: "1 dia", itens: faixas.um, problema: false },
        { chave: "semana", nome: "2 a 7 dias", itens: faixas.semana, problema: false },
        { chave: "mais", nome: "Mais de 7 dias", itens: faixas.mais, problema: false },
        { chave: "fora", nome: "Ainda fora", itens: faixas.fora, problema: faixas.fora > 0 },
    ];

    // Mapa: últimos dias letivos (janela fixa) + uso no período escolhido
    const mapa = montarLinhasMapa(equipamentos, diasMapa, linhas, porData, fora);

    return {
        chave,
        inicio,
        fim,
        diasNoPeriodo: dias.length,
        total,
        comparacao,
        agrupamento,
        barras,
        resumo,
        professores: {
            linhas: rankingProfessores.slice(0, LIMITE_PROFESSORES),
            total: rankingProfessores.length,
            restantes: Math.max(0, rankingProfessores.length - LIMITE_PROFESSORES),
            emprestimos: total.emprestimos,
        },
        atrasosProfessores: {
            linhas: rankingAtrasos.slice(0, LIMITE_PROFESSORES),
            total: rankingAtrasos.length,
            restantes: Math.max(0, rankingAtrasos.length - LIMITE_PROFESSORES),
        },
        diasSemana,
        horasDevolucao,
        tempoDevolucao,
        mapa,
        // Livres para emprestar (nem bloqueados nem fora) e sem nenhuma saída no período.
        parados: mapa.filter((linha) => !linha.bloqueia && linha.situacao === "livre" && linha.usoPeriodo === 0),
    };
}

/** Notebooks antes de celulares; dentro do tipo, pelo número ("2" antes de "10"). */
function ordemEquipamento(a: { tipo: Tipo; numero: string }, b: { tipo: Tipo; numero: string }) {
    if (a.tipo !== b.tipo) return a.tipo === "notebook" ? -1 : 1;
    return NUMERO.compare(a.numero, b.numero);
}

export function calcularAnalytics(itens: ItemBruto[], equipamentos: EquipamentoBruto[], hoje: string): Analytics {
    const ordenados = [...equipamentos].sort(ordemEquipamento);
    // Empréstimos com data no futuro (digitada errada) não entram em nenhum período.
    const validos = itens.filter((item) => item.data <= hoje);
    const porData = agruparPorData(validos);
    const { fora, frota, atrasados, equipamentosAgora } = calcularAgora(itens, ordenados, hoje);
    const diasMapa = ultimosLetivos(hoje, DIAS_MAPA);

    const periodos = {} as Record<ChavePeriodo, AnalyticsPeriodo>;
    for (const chave of PERIODOS) {
        periodos[chave] = calcularPeriodo(chave, validos, porData, ordenados, fora, diasMapa, hoje);
    }

    const todosOsDias = [...porData.keys()].sort().reverse();
    const agenda = montarAgenda(todosOsDias, porData, ordenados, hoje);

    return { agora: { hoje, frota, atrasados, diasMapa, equipamentos: equipamentosAgora }, periodos, agenda };
}

// ---------------------------------------------------------------
// Página de equipamentos: agenda do período inteiro e histórico dia a dia
// ---------------------------------------------------------------

/** "no-dia": voltou no dia; "depois": voltou num dia seguinte; "em-uso": saiu hoje; "atrasado": de dia anterior e ainda fora. */
export type SituacaoItemAgenda = "no-dia" | "depois" | "em-uso" | "atrasado";

export type ItemAgenda = {
    tipo: Tipo;
    equipamentoId: number;
    numero: string;
    situacao: SituacaoItemAgenda;
    devolvidoData: string | null;
    devolvidoHorario: string | null;
    devolvidoHora: number | null;
    /** Dias depois do empréstimo em que voltou, ou há quantos dias está fora. */
    diasAtraso: number;
};

export type EmprestimoAgenda = { id: number; professor: string; itens: ItemAgenda[] };

export type DiaAgenda = { data: string; emprestimos: EmprestimoAgenda[]; itens: number };

export type PaginaEquipamentos = {
    chave: ChavePeriodo;
    inicio: string;
    fim: string;
    hoje: string;
    /** Colunas da agenda: dias letivos do período (e dias com empréstimo). */
    dias: string[];
    linhas: LinhaMapa[];
    /** Dias com empréstimo, do mais recente para o mais antigo. */
    agenda: DiaAgenda[];
    equipamentosAgora: EquipamentoAgora[];
    resumo: {
        saidas: number;
        usados: number;
        total: number;
        maisUsado: { tipo: Tipo; numero: string; saidas: number } | null;
        parados: number;
        atrasadosAgora: number;
    };
};

/** Empréstimos de cada dia (na ordem de `dias`), com a situação de cada item. Dias sem empréstimo ficam de fora. */
function montarAgenda(dias: string[], porData: Map<string, ItemBruto[]>, equipamentos: EquipamentoBruto[], hoje: string): DiaAgenda[] {
    const numeroDe = new Map(equipamentos.map((eq) => [chaveEquipamento(eq.tipo, eq.id), eq.numero]));
    const agenda: DiaAgenda[] = [];
    for (const dia of dias) {
        const doDia = porData.get(dia) ?? [];
        if (doDia.length === 0) continue;
        const porEmprestimo = new Map<number, EmprestimoAgenda>();
        for (const item of doDia) {
            let emprestimo = porEmprestimo.get(item.emprestimoId);
            if (!emprestimo) {
                emprestimo = { id: item.emprestimoId, professor: item.professor.trim(), itens: [] };
                porEmprestimo.set(item.emprestimoId, emprestimo);
            }
            const atraso = diasDeAtraso(item, hoje);
            let situacao: SituacaoItemAgenda;
            if (item.devolvidoData === null) situacao = item.data < hoje ? "atrasado" : "em-uso";
            else situacao = atraso > 0 ? "depois" : "no-dia";
            emprestimo.itens.push({
                tipo: item.tipo,
                equipamentoId: item.equipamentoId,
                numero: numeroDe.get(chaveEquipamento(item.tipo, item.equipamentoId)) ?? String(item.equipamentoId),
                situacao,
                devolvidoData: item.devolvidoData,
                devolvidoHorario: item.devolvidoHorario ?? null,
                devolvidoHora: item.devolvidoHora,
                diasAtraso: atraso,
            });
        }
        const emprestimos = [...porEmprestimo.values()].sort((a, b) => b.id - a.id);
        for (const emprestimo of emprestimos) emprestimo.itens.sort(ordemEquipamento);
        agenda.push({ data: dia, emprestimos, itens: doDia.length });
    }
    return agenda;
}

export function calcularPaginaEquipamentos(
    itens: ItemBruto[],
    equipamentos: EquipamentoBruto[],
    hoje: string,
    chave: ChavePeriodo
): PaginaEquipamentos {
    const ordenados = [...equipamentos].sort(ordemEquipamento);
    const validos = itens.filter((item) => item.data <= hoje);
    const porData = agruparPorData(validos);
    const { fora, atrasados, equipamentosAgora } = calcularAgora(itens, ordenados, hoje);
    const { inicio, fim, dias } = janelaDoPeriodo(chave, validos, porData, hoje);
    const linhasPeriodo = linhasDosDias(porData, dias);
    const linhas = montarLinhasMapa(ordenados, dias, linhasPeriodo, porData, fora);
    const agenda = montarAgenda([...dias].reverse(), porData, ordenados, hoje);

    let maisUsado: PaginaEquipamentos["resumo"]["maisUsado"] = null;
    for (const linha of linhas) {
        if (linha.usoPeriodo > 0 && (!maisUsado || linha.usoPeriodo > maisUsado.saidas)) {
            maisUsado = { tipo: linha.tipo, numero: linha.numero, saidas: linha.usoPeriodo };
        }
    }

    return {
        chave,
        inicio,
        fim,
        hoje,
        dias,
        linhas,
        agenda,
        equipamentosAgora,
        resumo: {
            saidas: linhasPeriodo.length,
            usados: linhas.filter((linha) => linha.usoPeriodo > 0).length,
            total: linhas.length,
            maisUsado,
            parados: linhas.filter((linha) => !linha.bloqueia && linha.situacao === "livre" && linha.usoPeriodo === 0).length,
            atrasadosAgora: atrasados.length,
        },
    };
}

// ---------------------------------------------------------------
// Detalhes (popups). Cada lista soma exatamente o número do painel que a abre:
// as mesmas regras de "dia fechado", atraso e faixa de tempo usadas acima.
// ---------------------------------------------------------------

/** Intervalo de datas do período escolhido (inclusive). */
export type Janela = { inicio: string; fim: string };

export function diasNaJanela(agenda: DiaAgenda[], janela: Janela) {
    return agenda.filter((dia) => dia.data >= janela.inicio && dia.data <= janela.fim);
}

/** Um item com o dia e o empréstimo de onde veio. */
export type ItemDetalhe = ItemAgenda & { data: string; emprestimoId: number; professor: string };

export function itensNaJanela(agenda: DiaAgenda[], janela: Janela): ItemDetalhe[] {
    return diasNaJanela(agenda, janela).flatMap((dia) =>
        dia.emprestimos.flatMap((emprestimo) =>
            emprestimo.itens.map((item) => ({ ...item, data: dia.data, emprestimoId: emprestimo.id, professor: emprestimo.professor }))
        )
    );
}

/** O item tem dia encerrado (saiu antes de hoje ou já voltou): entra na base do atraso. */
const fechado = (item: ItemAgenda) => item.situacao !== "em-uso";
/** Voltou num dia depois do empréstimo, ou ainda está fora de um dia anterior. */
export const comAtraso = (item: ItemAgenda) => item.situacao === "depois" || item.situacao === "atrasado";

export type FaixaTempo = "mesmo" | "um" | "semana" | "mais" | "fora";

/** Faixa de "Tempo até devolver". Item de hoje ainda fora não tem faixa. */
export function faixaDoItem(item: ItemAgenda): FaixaTempo | null {
    if (item.situacao === "em-uso") return null;
    if (item.situacao === "atrasado") return "fora";
    if (item.diasAtraso === 0) return "mesmo";
    if (item.diasAtraso === 1) return "um";
    return item.diasAtraso <= 7 ? "semana" : "mais";
}

/** "Devolvidos no dia" como nos indicadores: base são os itens de dias anteriores a hoje. */
function taxaMesmoDia(itens: ItemDetalhe[], hoje: string) {
    const base = itens.filter((item) => item.data < hoje);
    const noDia = base.filter((item) => item.situacao === "no-dia").length;
    return { taxa: base.length > 0 ? (100 * noDia) / base.length : null, base: base.length, noDia };
}

function nomeMaisUsado(grafias: Map<string, number>) {
    return [...grafias.entries()].sort((a, b) => b[1] - a[1] || compararTexto(a[0], b[0]))[0][0];
}

// --- Dia -------------------------------------------------------

export type ResumoDia = {
    emprestimos: number;
    itens: number;
    professores: number;
    /** Devolvidos no mesmo dia (null hoje: o dia não acabou). */
    mesmoDia: number | null;
    atrasos: number;
    aindaFora: number;
    emUso: number;
    /** Equipamentos diferentes usados no dia, por tipo. */
    porTipo: Record<Tipo, number>;
    ultimaDevolucao: string | null;
};

export function resumirDia(dia: DiaAgenda | undefined, hoje: string): ResumoDia {
    const itens = dia
        ? dia.emprestimos.flatMap((e) => e.itens.map((item) => ({ ...item, data: dia.data, emprestimoId: e.id, professor: e.professor })))
        : [];
    const usados = { notebook: new Set<number>(), celular: new Set<number>() };
    for (const item of itens) usados[item.tipo].add(item.equipamentoId);
    const devolucoes = itens.filter((item) => item.situacao === "no-dia" && item.devolvidoHorario).map((item) => item.devolvidoHorario!);
    return {
        emprestimos: dia?.emprestimos.length ?? 0,
        itens: itens.length,
        professores: new Set(dia?.emprestimos.map((e) => chaveProfessor(e.professor)) ?? []).size,
        mesmoDia: taxaMesmoDia(itens, hoje).taxa,
        atrasos: itens.filter(comAtraso).length,
        aindaFora: itens.filter((item) => item.situacao === "atrasado").length,
        emUso: itens.filter((item) => item.situacao === "em-uso").length,
        porTipo: { notebook: usados.notebook.size, celular: usados.celular.size },
        ultimaDevolucao: devolucoes.sort().at(-1) ?? null,
    };
}

/** Dias de uma faixa (semana ou período): os letivos e os que tiveram empréstimo, com os números de cada um. */
export function diasDoIntervalo(agenda: DiaAgenda[], janela: Janela, filtro?: (dia: string) => boolean) {
    const porData = new Map(agenda.map((dia) => [dia.data, dia]));
    const dias: { data: string; emprestimos: number; itens: number }[] = [];
    for (let data = janela.inicio; data <= janela.fim; data = somarDias(data, 1)) {
        const dia = porData.get(data);
        if (!ehLetivo(data) && !dia) continue;
        if (filtro && !filtro(data)) continue;
        dias.push({ data, emprestimos: dia?.emprestimos.length ?? 0, itens: dia?.itens ?? 0 });
    }
    return dias;
}

/** Ocorrências de um dia da semana (1 = segunda) no período, como em "Dia da semana" (só dias letivos). */
export function ocorrenciasDoDiaDaSemana(agenda: DiaAgenda[], janela: Janela, numero: number) {
    return diasDoIntervalo(agenda, janela, (data) => ehLetivo(data) && diaDaSemana(data) === numero);
}

// --- Professores -----------------------------------------------

export type LinhaProfessor = {
    chave: string;
    nome: string;
    emprestimos: number;
    itens: number;
    /** Itens com o dia encerrado (base da taxa de atraso). */
    fechados: number;
    atrasos: number;
    maiorAtraso: number;
    aindaFora: number;
};

export function listarProfessores(agenda: DiaAgenda[], janela: Janela): LinhaProfessor[] {
    const porChave = new Map<string, LinhaProfessor & { grafias: Map<string, number>; ids: Set<number> }>();
    for (const item of itensNaJanela(agenda, janela)) {
        const chave = chaveProfessor(item.professor);
        let linha = porChave.get(chave);
        if (!linha) {
            linha = { chave, nome: "", emprestimos: 0, itens: 0, fechados: 0, atrasos: 0, maiorAtraso: 0, aindaFora: 0, grafias: new Map(), ids: new Set() };
            porChave.set(chave, linha);
        }
        linha.ids.add(item.emprestimoId);
        linha.itens++;
        linha.grafias.set(item.professor, (linha.grafias.get(item.professor) ?? 0) + 1);
        if (fechado(item)) {
            linha.fechados++;
            if (comAtraso(item)) {
                linha.atrasos++;
                linha.maiorAtraso = Math.max(linha.maiorAtraso, item.diasAtraso);
                if (item.situacao === "atrasado") linha.aindaFora++;
            }
        }
    }
    return [...porChave.values()].map(({ grafias, ids, ...linha }) => ({ ...linha, nome: nomeMaisUsado(grafias), emprestimos: ids.size }));
}

export type DetalheProfessor = LinhaProfessor & {
    grafias: string[];
    mesmoDia: number | null;
    equipamentos: { tipo: Tipo; equipamentoId: number; numero: string; vezes: number }[];
    /** Só os empréstimos dele, do dia mais recente ao mais antigo. */
    dias: DiaAgenda[];
};

export function detalharProfessor(agenda: DiaAgenda[], janela: Janela, chave: string, hoje: string): DetalheProfessor | null {
    const linha = listarProfessores(agenda, janela).find((p) => p.chave === chave);
    if (!linha) return null;
    const dias: DiaAgenda[] = [];
    for (const dia of diasNaJanela(agenda, janela)) {
        const emprestimos = dia.emprestimos.filter((e) => chaveProfessor(e.professor) === chave);
        if (emprestimos.length > 0) dias.push({ data: dia.data, emprestimos, itens: emprestimos.reduce((s, e) => s + e.itens.length, 0) });
    }
    const itens = dias.flatMap((dia) => dia.emprestimos.flatMap((e) => e.itens.map((item) => ({ ...item, data: dia.data, emprestimoId: e.id, professor: e.professor }))));
    const usos = new Map<string, DetalheProfessor["equipamentos"][number]>();
    for (const item of itens) {
        const k = chaveEquipamento(item.tipo, item.equipamentoId);
        const atual = usos.get(k) ?? { tipo: item.tipo, equipamentoId: item.equipamentoId, numero: item.numero, vezes: 0 };
        atual.vezes++;
        usos.set(k, atual);
    }
    return {
        ...linha,
        grafias: [...new Set(itens.map((item) => item.professor))].sort(),
        mesmoDia: taxaMesmoDia(itens, hoje).taxa,
        equipamentos: [...usos.values()].sort((a, b) => b.vezes - a.vezes || ordemEquipamento(a, b)),
        dias,
    };
}

// --- Equipamento -----------------------------------------------

export type DetalheEquipamento = {
    saidas: number;
    diasUsados: number;
    atrasos: number;
    mesmoDia: number | null;
    professores: { chave: string; nome: string; vezes: number }[];
    /** Cada saída do equipamento, da mais recente à mais antiga. */
    usos: ItemDetalhe[];
};

export function detalharEquipamento(agenda: DiaAgenda[], janela: Janela, tipo: Tipo, id: number, hoje: string): DetalheEquipamento {
    const usos = itensNaJanela(agenda, janela).filter((item) => item.tipo === tipo && item.equipamentoId === id);
    const porProfessor = new Map<string, { grafias: Map<string, number>; vezes: number }>();
    for (const item of usos) {
        const chave = chaveProfessor(item.professor);
        const atual = porProfessor.get(chave) ?? { grafias: new Map(), vezes: 0 };
        atual.vezes++;
        atual.grafias.set(item.professor, (atual.grafias.get(item.professor) ?? 0) + 1);
        porProfessor.set(chave, atual);
    }
    return {
        saidas: usos.length,
        diasUsados: new Set(usos.map((item) => item.data)).size,
        atrasos: usos.filter((item) => fechado(item) && comAtraso(item)).length,
        mesmoDia: taxaMesmoDia(usos, hoje).taxa,
        professores: [...porProfessor.entries()]
            .map(([chave, p]) => ({ chave, nome: nomeMaisUsado(p.grafias), vezes: p.vezes }))
            .sort((a, b) => b.vezes - a.vezes || compararTexto(a.nome, b.nome)),
        usos,
    };
}
