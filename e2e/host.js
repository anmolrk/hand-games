// A second site for the iframe test: http://127.0.0.1:4392/ frames the game from localhost, with the
// sandbox of the portfolio's LabViewer.jsx for a url item on another origin, and the permissions this
// project will ask the Lab for: camera, microphone and on-device speech recognition.
import http from 'node:http';

const GAME = process.env.GAME_URL || 'http://localhost:4391/';
const SANDBOX = 'allow-scripts allow-popups allow-forms allow-downloads allow-pointer-lock allow-same-origin';
const page = `<!doctype html><meta charset="utf-8"><title>Lab</title>
<iframe id="f" src="${GAME}#embed=1&theme=dark&bg=ocean" style="width:1100px;height:850px;border:0"
  sandbox="${SANDBOX}" allow="fullscreen; camera; microphone; on-device-speech-recognition"></iframe>`;

http.createServer((req, res) => {
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
  res.end(page);
}).listen(4392, '127.0.0.1');
