// Aplica os arquivos de db/migracoes em ordem, cada um numa transação.
// Uso: npm run db:migrar   (lê DATABASE_URL do .env.local)

import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import pg from "pg";

if (!process.env.DATABASE_URL) {
    console.error("DATABASE_URL não definida. Confira o arquivo .env.local.");
    process.exit(1);
}

const pasta = join(import.meta.dirname, "..", "db", "migracoes");
const arquivos = (await readdir(pasta)).filter((nome) => nome.endsWith(".sql")).sort();

const cliente = new pg.Client({ connectionString: process.env.DATABASE_URL });
await cliente.connect();

try {
    for (const arquivo of arquivos) {
        const sql = await readFile(join(pasta, arquivo), "utf8");
        await cliente.query("BEGIN");
        try {
            await cliente.query(sql);
            await cliente.query("COMMIT");
            console.log(`✔ ${arquivo}`);
        } catch (erro) {
            await cliente.query("ROLLBACK");
            console.error(`✘ ${arquivo}: ${erro.message}`);
            process.exitCode = 1;
            break;
        }
    }
} finally {
    await cliente.end();
}
