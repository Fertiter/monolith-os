declare module 'sql.js' {
  export interface SqlJsStatement {
    bind(values?: any): boolean;
    step(): boolean;
    getAsObject(params?: any): Record<string, any>;
    reset(): void;
    free(): void;
  }
  export interface SqlJsDatabase {
    run(sql: string, params?: any): void;
    exec(sql: string): any[];
    prepare(sql: string): SqlJsStatement;
    export(): Uint8Array;
    getRowsModified(): number;
    close(): void;
  }
  export interface SqlJsStatic {
    Database: new (data?: ArrayLike<number> | null) => SqlJsDatabase;
  }
  export default function initSqlJs(config?: {
    locateFile?: (file: string, prefix: string) => string;
  }): Promise<SqlJsStatic>;
}
