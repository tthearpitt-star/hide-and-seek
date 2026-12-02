import { startServer } from './app.js';

const { port } = await startServer({
  log: (...a) => console.log(new Date().toISOString(), ...a),
});
console.log(`Hide & Seek – Couple Edition running on http://localhost:${port}`);

for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => process.exit(0));
process.on('uncaughtException', e => console.error('uncaught', e));
process.on('unhandledRejection', e => console.error('unhandled', e));
