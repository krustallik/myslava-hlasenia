import { createServer, type AddressInfo, type Socket } from 'node:net';
import { afterEach } from 'vitest';

export interface Letter {
  to: string;
  /** The head and the body as people read them. */
  source: string;
}
type Step = 'EHLO' | 'AUTH' | 'MAIL' | 'RCPT' | 'DATA' | 'TEXT';

const GOOD: Record<Step, string> = {
  EHLO: '250-mail.test\r\n250 AUTH PLAIN',
  AUTH: '235 Welcome',
  MAIL: '250 OK',
  RCPT: '250 OK',
  DATA: '354 Go on',
  TEXT: '250 Taken',
};

const readable = (source: string) =>
  Buffer.from(
    source
      .replace(/=\r\n/g, '')
      .replace(/=([0-9A-F]{2})/g, (_, code: string) => String.fromCharCode(parseInt(code, 16))),
    'latin1',
  ).toString('utf8');

const running: Array<() => Promise<void>> = [];
afterEach(async () => {
  for (const stop of running.splice(0)) await stop();
});

/** A mail server on this computer. It keeps every letter it takes, and answers what a test tells it to answer. */
export async function startSmtpServer() {
  const letters: Letter[] = [];
  const heard: string[] = [];
  const answers = { ...GOOD };
  const sockets = new Set<Socket>();

  const server = createServer((socket) => {
    sockets.add(socket);
    socket.on('close', () => sockets.delete(socket));
    socket.on('error', () => undefined);
    let rest = '';
    let to = '';
    let inText = false;
    const say = (text: string) => socket.write(`${text}\r\n`);
    say('220 mail.test');
    socket.on('data', (chunk) => {
      rest += chunk.toString('latin1');
      for (;;) {
        const end = rest.indexOf(inText ? '\r\n.\r\n' : '\r\n');
        if (end < 0) return;
        const part = rest.slice(0, end);
        rest = rest.slice(end + (inText ? 5 : 2));
        if (inText) {
          inText = false;
          if (answers.TEXT.startsWith('2')) letters.push({ to, source: readable(part) });
          say(answers.TEXT);
          continue;
        }
        const step = part.slice(0, 4).toUpperCase();
        heard.push(step);
        if (step === 'QUIT') return void socket.end('221 Bye\r\n');
        if (step === 'RCPT') to = /<(.*)>/.exec(part)?.[1] ?? '';
        inText = step === 'DATA' && answers.DATA.startsWith('3');
        say(answers[step as Step] ?? '502 Unknown command');
      }
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  running.push(async () => {
    sockets.forEach((socket) => socket.destroy());
    await new Promise((resolve) => server.close(resolve));
  });
  return { port: (server.address() as AddressInfo).port, letters, heard, answers };
}
