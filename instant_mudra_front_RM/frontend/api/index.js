import server from '../server.mjs';

export default function handler(req, res) {
  return new Promise((resolve, reject) => {
    const done = () => resolve();
    res.once('finish', done);
    res.once('close', done);
    res.once('error', reject);
    server.emit('request', req, res);
  });
}
