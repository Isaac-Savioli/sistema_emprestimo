// Totais conhecidos da tela de analytics: uma fixture pequena com as respostas
// calculadas à mão (nos comentários). Rodar com: npm run test:analytics
import { test } from "node:test";
import assert from "node:assert/strict";
import {
    PERIODOS,
    calcularAnalytics,
    calcularPaginaEquipamentos,
    chaveProfessor,
    detalharEquipamento,
    detalharProfessor,
    faixaDoItem,
    itensNaJanela,
    listarProfessores,
    ocorrenciasDoDiaDaSemana,
    resumirDia,
    type EquipamentoBruto,
    type ItemBruto,
} from "./analytics-calculo.ts";

// Segunda-feira.
const HOJE = "2026-12-14";

const EQUIPAMENTOS: EquipamentoBruto[] = [
    { tipo: "notebook", id: 1, numero: "01", estado: null, cor: null, bloqueia: false },
    { tipo: "notebook", id: 2, numero: "02", estado: null, cor: null, bloqueia: false },
    // Em manutenção, mas ainda está com um professor (atrasado): conta como atrasado.
    { tipo: "notebook", id: 3, numero: "03", estado: "Em manutenção", cor: "laranja", bloqueia: true },
    { tipo: "celular", id: 10, numero: "01", estado: null, cor: null, bloqueia: false },
];

function item(
    emprestimoId: number,
    professor: string,
    data: string,
    tipo: "notebook" | "celular",
    equipamentoId: number,
    devolvidoData: string | null,
    devolvidoHora: number | null
): ItemBruto {
    return { emprestimoId, professor, data, tipo, equipamentoId, devolvidoData, devolvidoHora };
}

const ITENS: ItemBruto[] = [
    item(1, "Ana", "2026-12-14", "notebook", 1, null, null), //           A: hoje, fora (em uso)
    item(2, "ana ", "2026-12-11", "notebook", 2, "2026-12-11", 14), //    B: mesmo dia
    item(2, "ana ", "2026-12-11", "celular", 10, "2026-12-12", 9), //     C: 1 dia
    item(3, "Bruno", "2026-12-10", "notebook", 3, null, null), //         D: atrasado (4 dias)
    item(4, "Bruno", "2026-11-20", "notebook", 1, "2026-11-20", 16), //   E: só no período de 30 dias
    item(5, "Carla", "2026-12-08", "notebook", 1, "2026-12-08", 16), //   F: mesmo dia
    item(6, "Carla", "2026-12-01", "notebook", 2, "2026-12-01", 10), //   G: período anterior dos 7 dias
];

const resultado = calcularAnalytics(ITENS, EQUIPAMENTOS, HOJE);
const sete = resultado.periodos["7"];

test("7 dias: totais do período", () => {
    // 08/12 a 14/12. Itens F, D, B, C, A.
    assert.equal(sete.inicio, "2026-12-08");
    assert.equal(sete.diasNoPeriodo, 5); // 8, 9, 10, 11 e 14 (sábado e domingo sem empréstimo)
    assert.deepEqual(
        { emprestimos: sete.total.emprestimos, itens: sete.total.itens, professores: sete.total.professores },
        { emprestimos: 4, itens: 5, professores: 3 } // "Ana" e "ana " são a mesma pessoa
    );
    // Base: os 4 itens de dias fechados (F, D, B, C); no mesmo dia: F e B.
    assert.equal(sete.total.mesmoDiaBase, 4);
    assert.equal(sete.total.mesmoDia, 50);
});

test("7 dias: comparação com os dias letivos anteriores, sem hoje", () => {
    const comparacao = sete.comparacao!;
    assert.equal(comparacao.dias, 4); // 8, 9, 10, 11
    assert.equal(comparacao.atual.itens, 4);
    assert.equal(comparacao.atual.emprestimos, 3);
    // Pares: 01, 02, 03 e 04/12. Só G.
    assert.equal(comparacao.anterior.itens, 1);
    assert.equal(comparacao.anterior.emprestimos, 1);
    assert.equal(comparacao.anterior.mesmoDia, 100);
});

test("7 dias: as barras somam o total e marcam hoje como parcial", () => {
    assert.equal(sete.agrupamento, "dia");
    assert.deepEqual(
        sete.barras.map((barra) => [barra.inicio, barra.valores.emprestimos]),
        [["2026-12-08", 1], ["2026-12-09", 0], ["2026-12-10", 1], ["2026-12-11", 1], ["2026-12-14", 1]]
    );
    const soma = sete.barras.reduce((total, barra) => total + barra.valores.itens, 0);
    assert.equal(soma, sete.total.itens);
    assert.equal(sete.barras.at(-1)!.parcial, true);
    assert.equal(sete.barras.at(-1)!.valores.mesmoDia, null); // hoje não tem base
    assert.equal(sete.barras[0].anterior!.emprestimos, 1); // 08/12 ↔ 01/12 (G)
    assert.deepEqual(sete.resumo.pico, { valor: 1, inicio: "2026-12-08", fim: "2026-12-08" });
});

test("7 dias: professores, dias da semana, horários e tempo até devolver", () => {
    assert.deepEqual(
        sete.professores.linhas.map((linha) => [linha.nome, linha.valor]),
        [["ana", 2], ["Bruno", 1], ["Carla", 1]] // "ana " (2 itens) é a grafia mais usada
    );
    assert.deepEqual(
        sete.diasSemana.map((dia) => [dia.nome, dia.emprestimos, dia.ocorrencias]),
        [["Segunda", 1, 1], ["Terça", 1, 1], ["Quarta", 0, 1], ["Quinta", 1, 1], ["Sexta", 1, 1]]
    );
    const horas = Object.fromEntries(sete.horasDevolucao.filter((h) => h.itens > 0).map((h) => [h.hora, h.itens]));
    assert.deepEqual(horas, { 9: 1, 14: 1, 16: 1 });
    assert.equal(sete.horasDevolucao[0].hora, 7);
    assert.equal(sete.horasDevolucao.at(-1)!.hora, 18);
    assert.deepEqual(
        Object.fromEntries(sete.tempoDevolucao.map((faixa) => [faixa.chave, faixa.itens])),
        { mesmo: 2, um: 1, semana: 0, mais: 0, fora: 1 } // A (hoje) não entra
    );
});

test("agora: frota e atrasados", () => {
    assert.deepEqual(resultado.agora.frota.notebook, {
        total: 3,
        emUso: 1, // 01
        atrasados: 1, // 03, mesmo estando "Em manutenção"
        livres: 1, // 02
        indisponiveis: 0,
        estados: [],
    });
    assert.equal(resultado.agora.frota.celular.livres, 1);
    assert.deepEqual(resultado.agora.atrasados, [
        { emprestimoId: 3, professor: "Bruno", data: "2026-12-10", tipo: "notebook", numero: "03", diasFora: 4 },
    ]);
});

test("mapa: últimos 10 dias letivos com atraso marcado", () => {
    assert.deepEqual(resultado.agora.diasMapa, [
        "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-07",
        "2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11", "2026-12-14",
    ]);
    const nb3 = sete.mapa.find((linha) => linha.tipo === "notebook" && linha.numero === "03")!;
    assert.deepEqual(
        nb3.celulas.slice(7).map((celula) => [celula.saidas, celula.marca]),
        [[1, "atrasado"], [0, "fora"], [0, "fora"]]
    );
    const nb1 = sete.mapa.find((linha) => linha.tipo === "notebook" && linha.numero === "01")!;
    assert.equal(nb1.celulas.at(-1)!.marca, "agora");
    assert.equal(nb1.usoPeriodo, 2); // F e A
    assert.equal(sete.parados.length, 0);
});

test("30 dias e tudo", () => {
    const trinta = resultado.periodos["30"];
    assert.equal(trinta.inicio, "2026-11-15");
    assert.equal(trinta.total.itens, 7);
    assert.equal(trinta.total.emprestimos, 6);
    assert.equal(resultado.periodos.tudo.inicio, "2026-11-20");
    assert.equal(resultado.periodos.tudo.comparacao, null);
});

test("7 dias: professores com atraso", () => {
    // Bruno: D ainda fora desde 10/12 (4 dias), 1 de 1 item.
    // ana: C voltou 1 dia depois; B no dia; A é de hoje e não conta. 1 de 2 itens.
    // Carla: F voltou no dia, sem atraso.
    assert.deepEqual(sete.atrasosProfessores.linhas, [
        { nome: "Bruno", atrasos: 1, itens: 1, maiorAtraso: 4, aindaFora: 1 },
        { nome: "ana", atrasos: 1, itens: 2, maiorAtraso: 1, aindaFora: 0 },
    ]);
    assert.equal(sete.atrasosProfessores.total, 2);
});

test("página de equipamentos: agenda e resumo do período", () => {
    const pagina = calcularPaginaEquipamentos(ITENS, EQUIPAMENTOS, HOJE, "7");
    assert.deepEqual(pagina.dias, ["2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11", "2026-12-14"]);
    assert.deepEqual(
        pagina.agenda.map((dia) => [dia.data, dia.itens]),
        [["2026-12-14", 1], ["2026-12-11", 2], ["2026-12-10", 1], ["2026-12-08", 1]]
    );
    const dia11 = pagina.agenda[1].emprestimos[0];
    assert.equal(dia11.professor, "ana");
    assert.deepEqual(
        dia11.itens.map((item) => [item.tipo, item.numero, item.situacao, item.diasAtraso]),
        [["notebook", "02", "no-dia", 0], ["celular", "01", "depois", 1]]
    );
    assert.equal(pagina.agenda[0].emprestimos[0].itens[0].situacao, "em-uso");
    assert.equal(pagina.agenda[2].emprestimos[0].itens[0].situacao, "atrasado");
    assert.deepEqual(pagina.resumo, {
        saidas: 5,
        usados: 4,
        total: 4,
        maisUsado: { tipo: "notebook", numero: "01", saidas: 2 },
        parados: 0,
        atrasadosAgora: 1,
    });
    // A linha do notebook 03 cobre o período inteiro: saiu em 10/12 e segue fora.
    const nb3 = pagina.linhas.find((linha) => linha.tipo === "notebook" && linha.numero === "03")!;
    assert.deepEqual(nb3.celulas.map((celula) => celula.marca), [null, null, "atrasado", "fora", "fora"]);
});

test("detalhes (popups) somam o mesmo que os painéis, em todos os períodos", () => {
    const { agenda } = resultado;
    for (const chave of PERIODOS) {
        const periodo = resultado.periodos[chave];
        const janela = { inicio: periodo.inicio, fim: periodo.fim };
        const itens = itensNaJanela(agenda, janela);
        assert.equal(itens.length, periodo.total.itens, chave);

        // Professores e professores com atraso
        const lista = listarProfessores(agenda, janela);
        for (const linha of periodo.professores.linhas) {
            const p = lista.find((l) => l.chave === chaveProfessor(linha.nome))!;
            assert.equal(p.emprestimos, linha.valor, `${chave} ${linha.nome}`);
        }
        for (const linha of periodo.atrasosProfessores.linhas) {
            const p = detalharProfessor(agenda, janela, chaveProfessor(linha.nome), HOJE)!;
            assert.deepEqual(
                [p.atrasos, p.fechados, p.maiorAtraso, p.aindaFora],
                [linha.atrasos, linha.itens, linha.maiorAtraso, linha.aindaFora],
                `${chave} ${linha.nome}`
            );
        }
        assert.equal(lista.filter((l) => l.atrasos > 0).length, periodo.atrasosProfessores.total);

        // Horário e tempo até devolver
        for (const hora of periodo.horasDevolucao) {
            assert.equal(itens.filter((i) => i.devolvidoHora === hora.hora).length, hora.itens, `${chave} ${hora.hora}h`);
        }
        for (const faixa of periodo.tempoDevolucao) {
            assert.equal(itens.filter((i) => faixaDoItem(i) === faixa.chave).length, faixa.itens, `${chave} ${faixa.chave}`);
        }

        // Dia da semana, barras diárias e uso por equipamento
        for (const dia of periodo.diasSemana) {
            const ocorrencias = ocorrenciasDoDiaDaSemana(agenda, janela, dia.dia);
            assert.equal(ocorrencias.length, dia.ocorrencias);
            assert.equal(ocorrencias.reduce((s, o) => s + o.emprestimos, 0), dia.emprestimos);
        }
        if (periodo.agrupamento === "dia") {
            for (const barra of periodo.barras) {
                const r = resumirDia(agenda.find((d) => d.data === barra.inicio), HOJE);
                assert.deepEqual(
                    [r.emprestimos, r.itens, r.professores, r.mesmoDia],
                    [barra.valores.emprestimos, barra.valores.itens, barra.valores.professores, barra.valores.mesmoDia],
                    `${chave} ${barra.inicio}`
                );
            }
        }
        for (const linha of periodo.mapa) {
            assert.equal(detalharEquipamento(agenda, janela, linha.tipo, linha.id, HOJE).saidas, linha.usoPeriodo);
        }
    }
});

test("situação de cada equipamento agora bate com a frota", () => {
    const { equipamentos, frota } = resultado.agora;
    for (const tipo of ["notebook", "celular"] as const) {
        const doTipo = equipamentos.filter((e) => e.tipo === tipo);
        assert.equal(doTipo.filter((e) => e.situacao === "em-uso").length, frota[tipo].emUso);
        assert.equal(doTipo.filter((e) => e.situacao === "atrasado").length, frota[tipo].atrasados);
        assert.equal(doTipo.filter((e) => e.situacao === "livre").length, frota[tipo].livres);
        assert.equal(doTipo.filter((e) => e.situacao === "indisponivel").length, frota[tipo].indisponiveis);
    }
    // Notebook 03: em manutenção, mas com o Bruno desde 10/12.
    assert.deepEqual(equipamentos.find((e) => e.tipo === "notebook" && e.id === 3)!.emprestimo, {
        id: 3,
        professor: "Bruno",
        data: "2026-12-10",
        dias: 4,
    });
});
