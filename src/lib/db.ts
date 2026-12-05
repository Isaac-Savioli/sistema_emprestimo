import { Pool } from "pg";

// Uma única pool por processo. Em desenvolvimento o Next recarrega os módulos
// a cada alteração; guardar no globalThis evita abrir conexões novas toda vez.
const globalComPool = globalThis as typeof globalThis & { poolEmprestimos?: Pool };

export const db =
    globalComPool.poolEmprestimos ??
    new Pool({
        // URL do Neon (já inclui sslmode=require)
        connectionString: process.env.DATABASE_URL,
        max: 5,
    });

if (process.env.NODE_ENV !== "production") {
    globalComPool.poolEmprestimos = db;
}
