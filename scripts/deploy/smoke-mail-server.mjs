// The mail server of smoke-test.sh. Takes letters over TLS from whoever knows the password and prints them.
import { readFileSync } from 'node:fs';
import { createServer } from 'node:tls';

const file = (name) => readFileSync(new URL(name, import.meta.url));
const login = Buffer.from(`\0${process.env.MAILBOX}\0${process.env.MAILBOX_PASSWORD}`).toString('base64');
const readable = (letter) =>
  Buffer.from(
    letter.replace(/=\r\n/g, '').replace(/=([0-9A-F]{2})/g, (_, code) => String.fromCharCode(parseInt(code, 16))),
    'latin1',
  ).toString('utf8');

createServer({ key: file('key.pem'), cert: file('cert.pem') }, (socket) => {
  let rest = '';
  let inLetter = false;
  const say = (text) => socket.write(`${text}\r\n`);
  const answer = (line) => {
    const command = line.slice(0, 4).toUpperCase();
    if (command === 'EHLO') say('250-mail\r\n250 AUTH PLAIN');
    else if (command === 'AUTH') say(line === `AUTH PLAIN ${login}` ? '235 Welcome' : '535 Wrong password');
    else if (command === 'DATA') say('354 Go on');
    else if (command === 'QUIT') socket.end('221 Bye\r\n');
    else say('250 OK');
    inLetter = command === 'DATA';
  };
  socket.on('error', () => undefined);
  socket.on('data', (chunk) => {
    rest += chunk.toString('latin1');
    for (;;) {
      const mark = inLetter ? '\r\n.\r\n' : '\r\n';
      const end = rest.indexOf(mark);
      if (end < 0) return;
      const part = rest.slice(0, end);
      rest = rest.slice(end + mark.length);
      if (!inLetter) {
        answer(part);
        continue;
      }
      inLetter = false;
      console.log(readable(part));
      say('250 Taken');
    }
  });
  say('220 mail');
}).listen(465);
