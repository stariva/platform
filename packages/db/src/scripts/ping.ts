import { Client } from "pg";

// End-to-end проверка соединения через kubectl port-forward. Локальный
// listener kubectl принимает TCP ещё до того, как поднялся upstream-туннель
// до пода (и не закрывает его, когда туннель умирает), поэтому проверки
// уровня /dev/tcp или pg_isready ничего не гарантируют — нужен реальный
// запрос. Используется в .github/workflows/migrate.yml; падает быстро и
// с ненулевым кодом, чтобы цикл готовности мог перезапустить port-forward.
const connectionString = process.env.POSTGRES_URL;
if (!connectionString) throw new Error("Missing POSTGRES_URL");

const client = new Client({
  connectionString,
  connectionTimeoutMillis: 5_000,
  query_timeout: 5_000,
});
try {
  await client.connect();
  await client.query("SELECT 1");
  console.log("postgres reachable");
} catch (err) {
  console.error(
    "postgres unreachable:",
    err instanceof Error ? err.message : err,
  );
  process.exitCode = 1;
} finally {
  await client.end().catch(() => {});
}
