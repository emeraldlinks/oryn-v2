const dbUrl = process.env.DATABASE_URL || "./test.db";
const isPostgres = dbUrl.startsWith("postgresql://") || dbUrl.startsWith("postgres://");

export default {
  driver: isPostgres ? "postgresql" : "sqlite",
  databaseUrl: dbUrl,
  dir: "./models",
};
