declare module 'sql.js' {
  interface SqlResult {
    columns: string[]
    values: unknown[][]
  }
  interface SqlDatabase {
    exec(sql: string): SqlResult[]
    close(): void
  }
  interface SqlStatic {
    Database: new (data?: ArrayLike<number> | Buffer | null) => SqlDatabase
  }
  export default function initSqlJs(config?: { locateFile?: (file: string) => string }): Promise<SqlStatic>
}
