import readline from 'node:readline';
import { setAdminPassword } from '../server/auth.js';

function prompt(question, { hidden = false } = {}) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    if (hidden) {
      const stdin = process.openStdin();
      process.stdin.on('data', () => {});
      rl.question(question, (val) => { rl.close(); resolve(val); });
      rl._writeToOutput = (s) => { rl.output.write(s.includes('\n') ? s : '*'); };
    } else {
      rl.question(question, (val) => { rl.close(); resolve(val); });
    }
  });
}

const username = (await prompt('Admin username [admin]: ')).trim() || 'admin';
const password = await prompt('Admin password: ', { hidden: true });
if (!password || password.length < 8) {
  console.error('Password must be at least 8 characters.');
  process.exit(1);
}
await setAdminPassword(username, password);
console.log(`\nPassword set for ${username}.`);
process.exit(0);
