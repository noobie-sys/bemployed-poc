import http from 'http';
import net from 'net';
import url from 'url';

const PORT = parseInt(process.env.PROXY_PORT || '8899', 10);
const PROXY_USER = process.env.PROXY_USER || 'aman';
const PROXY_PASS = process.env.PROXY_PASS || 'leverproxy123';

const AUTH_HEADER = 'Basic ' + Buffer.from(`${PROXY_USER}:${PROXY_PASS}`).toString('base64');

function log(msg, meta = null) {
  const ts = new Date().toISOString().split('T')[1].slice(0, 8);
  console.log(`[${ts}] ${msg}${meta ? ' ' + JSON.stringify(meta) : ''}`);
}

function checkAuth(req) {
  const auth = req.headers['proxy-authorization'];
  if (!auth || auth !== AUTH_HEADER) {
    return false;
  }
  return true;
}

// 1. Create HTTP Proxy Server
const server = http.createServer((req, res) => {
  const clientIp = req.socket.remoteAddress;

  if (!checkAuth(req)) {
    log(`[407 AUTH REQUIRED] HTTP ${req.method} ${req.url} from ${clientIp}`);
    res.writeHead(407, {
      'Proxy-Authenticate': 'Basic realm="MacResidentialProxy"',
      'Content-Type': 'text/plain',
    });
    res.end('Proxy Authentication Required\n');
    return;
  }

  log(`[HTTP FORWARD] ${req.method} ${req.url}`);

  const parsedUrl = url.parse(req.url);
  const options = {
    hostname: parsedUrl.hostname,
    port: parsedUrl.port || 80,
    path: parsedUrl.path,
    method: req.method,
    headers: { ...req.headers },
  };

  delete options.headers['proxy-authorization'];

  const proxyReq = http.request(options, (proxyRes) => {
    res.writeHead(proxyRes.statusCode, proxyRes.headers);
    proxyRes.pipe(res, { end: true });
  });

  proxyReq.on('error', (err) => {
    log(`[HTTP ERROR] ${err.message}`);
    res.writeHead(502, { 'Content-Type': 'text/plain' });
    res.end(`Bad Gateway: ${err.message}\n`);
  });

  req.pipe(proxyReq, { end: true });
});

// 2. Handle HTTPS Tunneling (CONNECT method)
server.on('connect', (req, clientSocket, head) => {
  const clientIp = clientSocket.remoteAddress;

  if (!checkAuth(req)) {
    log(`[407 AUTH REQUIRED] CONNECT ${req.url} from ${clientIp}`);
    clientSocket.write('HTTP/1.1 407 Proxy Authentication Required\r\nProxy-Authenticate: Basic realm="MacResidentialProxy"\r\n\r\n');
    clientSocket.end();
    return;
  }

  const [targetHost, targetPortStr] = req.url.split(':');
  const targetPort = parseInt(targetPortStr || '443', 10);

  log(`[HTTPS CONNECT] ${targetHost}:${targetPort} authorized from ${clientIp}`);

  const serverSocket = net.connect(targetPort, targetHost, () => {
    clientSocket.write('HTTP/1.1 200 Connection Established\r\n\r\n');
    serverSocket.write(head);
    serverSocket.pipe(clientSocket);
    clientSocket.pipe(serverSocket);
  });

  serverSocket.on('error', (err) => {
    log(`[CONNECT ERROR] ${targetHost}:${targetPort} - ${err.message}`);
    clientSocket.write('HTTP/1.1 502 Bad Gateway\r\n\r\n');
    clientSocket.end();
  });

  clientSocket.on('error', () => {
    serverSocket.destroy();
  });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log('================================================================');
  console.log(`🚀 Mac Residential Proxy Server is running on port ${PORT}`);
  console.log('================================================================');
  console.log(`• Local Address:    http://127.0.0.1:${PORT}`);
  console.log(`• Authentication:   Username: "${PROXY_USER}" | Password: "${PROXY_PASS}"`);
  console.log(`• Exit IP:          183.83.158.230 (ACT Fibernet New Delhi, India)`);
  console.log('================================================================\n');
});
