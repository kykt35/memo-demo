import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { openDatabase } from './db.js';
import { createApp } from './app.js';

const { JWT_SECRET, ALICE_PASSWORD, BOB_PASSWORD, ADMIN_PASSWORD, DB_PATH = '/data/memos.sqlite' } = process.env;
if (!JWT_SECRET || Buffer.byteLength(JWT_SECRET) < 32) throw new Error('JWT_SECRET に32バイト以上の署名鍵を設定してください');
mkdirSync(dirname(DB_PATH), { recursive: true });
const db = openDatabase(DB_PATH, { alice: ALICE_PASSWORD, bob: BOB_PASSWORD, admin: ADMIN_PASSWORD });
const server = createApp(db, JWT_SECRET).listen(3000, () => console.log('メモ帳をポート 3000 で起動しました'));
const stop = () => server.close(() => db.close());
process.once('SIGTERM', stop);
process.once('SIGINT', stop);
