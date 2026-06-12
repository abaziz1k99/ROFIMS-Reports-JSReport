# jsReport + IIS Proxy Setup (Windows Server)

Only covers the **jsReport server** and the **IIS reverse proxy**. Frontend build/deploy
is out of scope.

---

## How it works

```
Browser ──▶ IIS site (http://<server>:9899)
                │  /jsreport-api/*   ← URL Rewrite + ARR reverse proxy
                ▼
            jsReport CE (Node service)  http://localhost:5488
                ▼
            Chromium (puppeteer) → HTML → PDF
```

The browser must **never** call `localhost:5488` directly (that's the *client's* machine,
and is blocked by CORS / Private-Network-Access). It calls the relative path
`/jsreport-api`, and IIS proxies it to jsReport on the same server. Same-origin → no CORS,
no mixed-content.

Paths used here: jsReport at `D:\RAB\jsreport`, IIS site at `D:\RAB\Frontend`.

---

## 1. Run jsReport as a Windows service (NSSM)

```cmd
nssm install ROFIMS-JsReport "C:\Program Files\nodejs\node.exe" "D:\RAB\jsreport\node_modules\@jsreport\jsreport-cli\cli.js" start
nssm set ROFIMS-JsReport AppDirectory "D:\RAB\jsreport"
nssm start ROFIMS-JsReport
```

Check: `nssm status ROFIMS-JsReport` → `SERVICE_RUNNING`, and `curl http://localhost:5488` → HTML.

> `AppDirectory` makes jsReport use `D:\RAB\jsreport\jsreport.config.json` and store its
> `data/` + `blobStorage/` there.

---

## 2. Install Chromium for jsReport (puppeteer)

The `chrome-pdf` recipe needs a Chrome binary, installed where the **service account**
(LocalSystem) looks for it.

```cmd
cd /d D:\RAB\jsreport
set PUPPETEER_CACHE_DIR=D:\RAB\jsreport\puppeteer-cache
npx puppeteer browsers install chrome
```

Point the service at the same cache folder:
```cmd
nssm set ROFIMS-JsReport AppEnvironmentExtra PUPPETEER_CACHE_DIR=D:\RAB\jsreport\puppeteer-cache
nssm restart ROFIMS-JsReport
```

**No internet on the server?** Copy `C:\Users\<you>\.cache\puppeteer\chrome\` (the
`win64-<version>` folder) from a machine that has it into
`D:\RAB\jsreport\puppeteer-cache\chrome\`, then do the `nssm set` + restart.

> Chrome launches with `--no-sandbox --disable-setuid-sandbox` (already in
> `jsreport.config.json`) — required under a service account.

---

## 3. IIS reverse proxy

### a) Install the modules (one-time)
- **URL Rewrite** — https://www.iis.net/downloads/microsoft/url-rewrite
- **ARR (Application Request Routing)** — install from the **direct MSI**:
  https://download.microsoft.com/download/E/9/8/E9849D6A-020E-47E4-9FD0-A023E99B54EB/requestRouter_amd64.msi
  - ⚠️ Do **not** use Web Platform Installer — it's discontinued and errors with
    `'doctype' is an unexpected token`.

### b) Enable the proxy (critical — without it you get 404.4)
IIS Manager → click the **server node** (top, machine name) → **Application Request
Routing Cache** → **Server Proxy Settings…** → tick **☑ Enable proxy** → **Apply** → `iisreset`.

### c) Add the proxy rule
In the site's `web.config` (`D:\RAB\Frontend\web.config`), add this as the **first**
rule inside `<system.webServer><rewrite><rules>`:

```xml
<rule name="jsreport-proxy" stopProcessing="true">
  <match url="^jsreport-api/(.*)" />
  <action type="Rewrite" url="http://localhost:5488/{R:1}" />
</rule>
```

> Must be **above** any SPA/catch-all rule, or that rule will swallow `/jsreport-api/*`.

### d) Frontend points at the relative path
`environment.jsreportUrl = '/jsreport-api'` (relative, not an IP). The app resolves it
against `window.location.origin` at runtime, so it works on any host without rebuilding.

---

## 4. Verify

1. `curl http://localhost:5488` (on server) → HTML — jsReport up.
2. Browser → `http://<server>:9899/jsreport-api/` → shows the **jsReport** tab — proxy works.
3. App → PDF / Print Preview renders.

---

## 5. Troubleshooting

| Error | Cause | Fix |
|-------|-------|-----|
| CORS: *"…more-private address space `loopback`"* | App called `http://localhost:5488` directly. | Use the proxy: `jsreportUrl: '/jsreport-api'` + the rule. |
| `Failed to construct 'URL': Invalid URL` | `@jsreport/browser-client` runs `new URL(serverUrl)`; a bare relative path is invalid. | App resolves relative `jsreportUrl` against `window.location.origin` — deploy that build. |
| **404 Not Found** (from app) | Request not reaching jsReport. | Confirm ARR enabled + rule present and first. |
| **HTTP 404.4** (IIS page, `ExtensionlessUrlHandler`, physical path `…\jsreport-api\`) | Rewrite didn't proxy → IIS served it as a local path. **ARR proxy off / not installed.** | Install ARR (direct MSI) → enable proxy → `iisreset`. |
| WebPI: `'doctype' is an unexpected token` | Web Platform Installer is retired. | Install ARR from the direct MSI instead. |
| **500 — `Could not find Chrome (ver. …)`**, cache `C:\Windows\system32\config\systemprofile\.cache\puppeteer` | Chromium not installed where the LocalSystem service looks. | Install with `PUPPETEER_CACHE_DIR` set + same env var on the service (§2). |
| PDF does nothing / "Is the server reachable?" | jsReport service stopped. | `nssm status` / `nssm start ROFIMS-JsReport`; `curl localhost:5488`. |
| Mixed content blocked | HTTPS site calling `http://…:5488`. | Use relative `/jsreport-api`. |
| Blank jsReport Studio page (tab title shows) | Studio UI not painting — harmless. | The render **API** still works; "on" = tab title shows or `curl` returns HTML. |

---

## Operations cheat-sheet

```cmd
nssm status  ROFIMS-JsReport
nssm restart ROFIMS-JsReport
nssm stop    ROFIMS-JsReport
curl http://localhost:5488
iisreset
```

### Must stay true
- jsReport service running, `AppDirectory = D:\RAB\jsreport`.
- `PUPPETEER_CACHE_DIR` set identically for the install **and** the service, with Chrome present there.
- ARR installed + **Enable proxy** on.
- `jsreport-proxy` rule is the **first** rewrite rule.
- `environment.jsreportUrl = '/jsreport-api'` (relative).
