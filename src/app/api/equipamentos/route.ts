import { NextResponse } from "next/server";
import { erro } from "@/lib/api";
import { listarEquipamentos } from "@/lib/emprestimos";

/**
 * Lista os equipamentos de um tipo com a disponibilidade atual.
 * Usada pela troca, que só precisa disso quando o modal é aberto.
 * (A mesma informação já aparece na página pública de empréstimo.)
 */
export async function GET(request: Request) {
    const tipo = new URL(request.url).searchParams.get("tipo");
    if (tipo !== "notebook" && tipo !== "celular") {
        return erro("Tipo de equipamento inválido.", 400);
    }

    try {
        const equipamentos = await listarEquipamentos();
        return NextResponse.json(equipamentos[tipo], {
            headers: { "Cache-Control": "no-store" },
        });
    } catch (error) {
        console.error("ERRO AO LISTAR EQUIPAMENTOS:", error);
        return erro("Não foi possível buscar os equipamentos.", 500);
    }
}
