import { join } from "node:path";
import { io } from "next/cache";
import { appMode, databaseUrl } from "../config";
import { createLocalDatabase } from "./local";
import { MIGRATIONS_DIR } from "./migrate";
import { createRemoteDatabase } from "./remote";
import type { Database } from "./types";

export type { Database, Identity, Tx } from "./types";

// 개발 서버가 코드를 다시 불러와도 연결을 하나만 쓰도록 전역에 보관한다.
const g = globalThis as unknown as { __mungeonDb?: Promise<Database> };

export async function getDatabase(): Promise<Database> {
  // 데이터베이스 읽기는 요청마다 새로 해야 한다(미리 그려 두지 않음).
  await io();
  if (!g.__mungeonDb) {
    g.__mungeonDb =
      appMode() === "server"
        ? Promise.resolve(createRemoteDatabase(databaseUrl()!, MIGRATIONS_DIR()))
        : createLocalDatabase(MIGRATIONS_DIR(), join(process.cwd(), ".local-data", "pg")).then((r) => r.db);
  }
  return g.__mungeonDb;
}
