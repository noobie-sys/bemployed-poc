# Mac Residential Forward Proxy (with ngrok & CapSolver integration)

Turn your local Mac (ACT Fibernet New Delhi residential IP: `183.83.158.230`) into an authenticated HTTP/HTTPS forward proxy for **Patchright** and **CapSolver**.

---

### 1. Start the Local Proxy Server

Run the server on your Mac:
```bash
npm run proxy
# or: node proxy-server/proxy.js
```

Default credentials:
* **Port**: `8899`
* **Username**: `aman`
* **Password**: `leverproxy123`
* **Local Endpoint**: `http://aman:leverproxy123@127.0.0.1:8899`

---

### 2. Expose with ngrok (for CapSolver / External Cloud Workers)

To allow external services like **CapSolver** to route traffic through your Mac's Indian residential IP:

1. **Verify Card on ngrok** (Free, 0 charge):
   ngrok requires linking a payment card to enable raw TCP endpoints (`ERR_NGROK_8013`):
   👉 [https://dashboard.ngrok.com/settings#id-verification](https://dashboard.ngrok.com/settings#id-verification)

2. **Open the TCP Tunnel**:
   ```bash
   ngrok tcp 8899
   ```

3. **Get your public address**:
   ngrok will output:
   `Forwarding tcp://0.tcp.ngrok.io:12345 -> localhost:8899`

---

### 3. Use in Patchright

In your automation script:
```javascript
import { chromium } from 'patchright';

const context = await chromium.launchPersistentContext('.user_profile', {
  channel: 'chrome',
  headless: false,
  proxy: {
    // When running locally on the same Mac:
    server: 'http://127.0.0.1:8899',
    // Or when using the ngrok public tunnel:
    // server: 'http://0.tcp.ngrok.io:12345',
    username: 'aman',
    password: 'leverproxy123'
  }
});
```

---

### 4. Use in CapSolver Payload

Pass the ngrok endpoint to CapSolver so that CapSolver solves hCaptcha through your Mac's residential IP:
```json
POST https://api.capsolver.com/createTask
{
  "clientKey": "YOUR_CAPSOLVER_API_KEY",
  "task": {
    "type": "HCaptchaEnterpriseTask",
    "websiteURL": "https://jobs.lever.co/dutch/ef1c88fa-7c07-44d8-95ef-56f45dd4e1e5/apply",
    "websiteKey": "e33f87f8-88ec-4e1a-9a13-df9bbb1d8120",
    "proxyType": "http",
    "proxyAddress": "0.tcp.ngrok.io",
    "proxyPort": 12345,
    "proxyLogin": "aman",
    "proxyPassword": "leverproxy123"
  }
}
```

Both CapSolver and Patchright will exit to Lever through `183.83.158.230` (New Delhi, India), guaranteeing **zero IP mismatch**!
