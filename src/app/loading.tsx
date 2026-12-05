import Loading from "@/components/Loading";

// Aparece na hora em que o aluno toca num link, enquanto o servidor consulta o banco
// (o Neon pode levar ~1s para "acordar" depois de um tempo parado).
export default function Carregando() {
    return (
        <main className="pagina pagina-centro">
            <Loading />
        </main>
    );
}
