# Vectra — Data Visualisation & Analytics Suite

Dibuat oleh [Lalu Arif Trasna Ashari](https://github.com/LALUARIFTA) · [Portofolio](https://porto.laluarif.site/)

[Open the live demo](https://laluarifta.github.io/vectra_data_visualisation_analytics_suite/)

Vectra is a static dashboard template for exploring financial flows, revenue trends, project budgets, and acquisition channels. It runs in the browser with sample data, no sign-in, and no backend.

![Vectra dashboard preview showing the financial Sankey diagram, sidebar metrics, and flow ledger](docs/preview/dashboard.png)

## What you can try

- **Overview:** change the timeline, inspect an interactive Sankey diagram, and edit the flow ledger to update the chart and sidebar.
- **Statistics, Dashboard, and Analytics:** explore charts and filter, sort, or edit the underlying records for each view.
- **Workspace:** changes stay in this browser's local storage. Use the profile menu to export your workspace as JSON or restore the sample data.

## Run locally

Use Node.js 22.12 or newer. Select **Use this template** on GitHub and clone your new repository, or clone this repository to explore it.

```sh
npm ci
npm run dev
```

Open the URL printed by Vite. To test the production build locally:

```sh
npm run build
npm run preview
```

## Project structure

```text
.github/workflows/deploy-pages.yml   GitHub Pages build and deploy
docs/preview/dashboard.png          README screenshot
public/licenses/inter-OFL.txt       Inter license included with the site
src/
├── assets/                         Logo and avatar images
├── data/                           Sample records and browser persistence
├── styles/dashboard.css            Dashboard styling
├── ui/icons.js                     Icons used by the dashboard
└── main.js                         Interactions, charts, and view rendering
index.html                          Dashboard markup
tailwind.config.js                  Theme tokens and utility class sources
vite.config.js                      Build settings
```

Edit `src/data/demo-data.js` to change the sample records. Use **Reset Default Data** in the profile menu to reload them if the browser has saved a workspace. Change the branding in `index.html`, `src/assets/vectra-mark.svg`, and `tailwind.config.js`.

## Deploy your copy

In your repository, set **Settings → Pages → Source** to **GitHub Actions**. Run **Deploy to GitHub Pages** from the **Actions** tab or push to `main`. The workflow builds and publishes `dist/`; the demo URL appears under **Settings → Pages**. Replace the demo link above with your URL. You can also upload `dist/` to any static host.
