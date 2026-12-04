# Paisa Personal Expense Tracker

Paisa is a local-first expense tracker built with HTML, CSS, JavaScript modules, and IndexedDB. The app has no npm runtime dependencies or server-side account. Financial records stay in the browser profile and origin where they were created.

**Tagline:** Your money, clearly tracked — online or off.

## Features

- Track income, expenses, and transfers between accounts.
- Organize transactions with categories, search, filters, and sorting.
- View account balances, budgets, recurring transactions, and savings goals.
- Review dashboard summaries, spending charts, and period-based reports.
- Choose a display theme, currency, and date format.
- Export a complete JSON backup or a transaction CSV.

## Technologies

- HTML and CSS
- Vanilla JavaScript using ES modules
- IndexedDB for local financial records
- Service Worker and Cache API for offline app-shell support
- Web App Manifest and local PNG/SVG icons for PWA support

There are no third-party runtime libraries or npm dependencies.

## Screenshots

Screenshots are not included yet. Before publishing any, capture the app with synthetic demo data only. Suggested images: dashboard, transactions list, reports/budgets, and a narrow mobile layout.

## Run locally

Requirements: Node.js or Python 3, and a modern browser with IndexedDB and service-worker support.

1. Open PowerShell and change to the project folder. Replace the placeholder with your local project path:

   ```powershell
   cd "<path-to-project-folder>"
   ```

2. Start a local static web server. The following uses Node.js built-in modules and installs no packages:

   ```powershell
   node -e "const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),root=process.cwd(),types={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json','.svg':'image/svg+xml','.png':'image/png'};http.createServer((req,res)=>{let file=path.resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname));if(file!==root&&!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}if(file===root)file=path.join(root,'index.html');fs.stat(file,(error,stat)=>{if(error||!stat.isFile()){res.writeHead(404).end();return;}res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream'});fs.createReadStream(file).pipe(res);});}).listen(8000,'127.0.0.1',()=>console.log('http://127.0.0.1:8000/'));"
   ```

   Alternatively, if Python 3 is installed, run `py -m http.server 8000` (or `python -m http.server 8000`).

3. Open `http://127.0.0.1:8000/` in your browser. Keep using the same browser profile and address for the same data. Stop the server with `Ctrl+C`; stopping it does not remove browser data.

Do not use `file://` when you need service-worker/offline support. `file://`, `http://127.0.0.1:8000`, and other hosts or ports have separate browser storage. If moving data between them, export a backup from the original location and import it at the new one; do not delete the original profile or database.

## Offline use and installation

The service worker (`service-worker.js`, cache `paisa-expense-tracker-v16`) precaches the application shell and local assets after the first successful online visit. Allow installation to finish, then reload the same address once before testing offline. Later visits can load the cached shell and use IndexedDB without a network connection. Its cache is separate from IndexedDB: updating the app shell does not delete financial records.

For installation on phones and laptops, publish the repository with GitHub Pages and use its HTTPS URL (for example, `https://<username>.github.io/<repository>/`). Keep using that same URL; the relative manifest, service-worker, and asset paths support the repository subpath used by GitHub Pages.

### Android (Chrome)

1. Open the GitHub Pages URL in Chrome and let the first online load finish so the app shell can be cached.
2. Open Chrome's menu and choose **Install app**. If Chrome instead offers **Add to Home screen**, choose the install option when prompted (not just a shortcut).
3. Launch Paisa from the installed app icon. Reload once while online before relying on offline use.

### Windows (Chrome or Edge)

1. Open the same GitHub Pages URL in Chrome or Edge and let the first online load finish.
2. In Chrome, use the install icon in the address bar or the browser menu's **Install page as app** option. In Edge, use **Apps → Install this site as an app** from the browser menu.
3. Launch Paisa from the installed app or Start menu. Reload once while online before relying on offline use.

Browser and operating-system menu labels can vary by version. These steps install the website as a browser-managed app; they do not create an APK or Windows EXE.

The app's data is local to each browser profile and origin. Installing the same app URL on a phone and laptop does not synchronize records between them; offline changes remain on that device. To move records between them, use **Settings → Backup & restore** to export and import a JSON backup.

## Local data storage

The app stores records in the browser's IndexedDB database named `PaisaExpenseTracker`. It uses separate stores for transactions, categories, accounts, budgets, recurring transactions, savings goals, and settings. Data is scoped to the browser profile and origin; it is not uploaded or synchronized by this app.

## Backup, export, and restore

- In **Settings → Backup & restore**, choose **Export JSON** for a complete backup. It contains transactions, categories, accounts, budgets, recurring transactions, savings goals, and settings.
- **Export CSV** exports transactions only and is intended for spreadsheet use.
- To restore, choose **Import backup** and select a Paisa JSON file. The app validates the backup before writing. When an imported record has an ID already present, the app asks whether to replace that record; declining skips that conflicting record while other accepted/new records may still be imported.
- Keep backup files in a secure location. Importing is not a substitute for keeping an untouched copy of important records.

## Tests

With Node.js 24 installed, run the focused business-logic tests from the project folder:

```powershell
node --test tests\business-logic.test.mjs
```

No package installation is required.

## Project structure

```text
README.md
.gitignore
index.html
style.css
script.js
service-worker.js
manifest.json
assets\icons\                 PWA and app icons
js\app.js                     Main UI and application workflows
js\database.js                IndexedDB schema and operations
js\utils.js                   Currency, formatting, and CSV helpers
js\backup.js                  Backup validation
js\recurring.js               Recurrence date helpers
js\accounts.js                Account helper module
js\categories.js              Category helper module
js\budgets.js                 Budget helper module
js\transactions.js            Transaction helper module
js\reports.js                 Report calculation helper
tests\business-logic.test.mjs Business-logic tests
```

The application entry point is `script.js`, which imports `js/app.js`; that module imports the database, utilities, backup validation, and recurrence helpers. The account, category, budget, transaction, and report helper modules are standalone modules; the main UI currently implements its corresponding workflows in `js/app.js`.

## Known limitations and security

- IndexedDB is **not encrypted by this app**. Anyone with access to the browser profile or device may be able to access its local data.
- JSON and CSV exports are unencrypted files. Store them securely and do not share them publicly.
- There is no login, access-control layer, cloud synchronization, or remote recovery service.
- Browser/site storage can be lost if the browser profile is removed or its site data is cleared. Keep independent backups.
- The app permits account balances to go below zero; it does not enforce overdraft limits.
- Reports do not currently provide a custom date-range selector or transaction-count metric.

Protect the device and browser profile, make regular backups, and verify a backup before relying on it.

## Possible future improvements

Potential follow-up work—not currently implemented—could include optional encrypted backups, custom report ranges, a transaction-count summary, and broader browser/accessibility automation.

## License recommendation

No license is included yet. If you own or have permission to license all project code and assets and want to allow reuse, the MIT License is a simple permissive option. Choose and add a license before publishing if you want to grant those rights; without a license, normal copyright restrictions apply.
