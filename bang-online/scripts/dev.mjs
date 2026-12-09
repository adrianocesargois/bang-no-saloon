// Sobe servidor (porta 3000) e cliente Vite (porta 5173) juntos, em qualquer sistema.
import { spawn } from 'node:child_process';

const run = (cmd, args) => spawn(cmd, args, { stdio: 'inherit', shell: process.platform === 'win32' });
const procs = [run('npx', ['tsx', 'watch', 'server/index.ts']), run('npx', ['vite'])];
const stop = () => { procs.forEach(p => p.kill()); process.exit(0); };
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
