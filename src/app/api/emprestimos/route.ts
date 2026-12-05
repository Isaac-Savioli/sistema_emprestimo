import { NextResponse } from "next/server";
import { listarEmprestimosAtivos } from "@/lib/emprestimos";

export async function GET() {
    try {
        return NextResponse.json(await listarEmprestimosAtivos());
    } catch (error) {
        console.error("ERRO AO BUSCAR EMPRÉSTIMOS:", error);
        return NextResponse.json(
            { erro: "Não foi possível buscar os empréstimos." },
            { status: 500 }
        );
    }
}
