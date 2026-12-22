import { hexToRgb, type Lab } from './color'

export type DyeingPdfReportData = {
  title: string
  code?: string
  date?: string
  fabricType: string
  fabricGsm: number
  fabricWeightKg: number
  shadeDepth: string
  targetHex: string
  targetLab: Lab
  predictedHex: string
  predictedLab: Lab
  predictedDeltaE: number
  actualHex?: string | null
  actualLab?: Lab | null
  actualDeltaE?: number | null
  uncertainty?: number | null
  modelVersion?: string
  dataSource?: string
  dyes: { commercial_name: string; manufacturer?: string; pct_owf: number; quantity_g: number }[]
  waterLiters: number
  liquorRatio: number
  saltGL: number
  saltKg: number
  alkaliGL: number
  alkaliKg: number
  temperatureC: number
  timeMin: number
  ph?: number | null
  notes?: string
}

function esc(s: string) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

function swatchCard(label: string, hex: string, lab: Lab) {
  const rgb = hexToRgb(hex)
  return `
    <div class="swatch-card">
      <div class="swatch-box" style="background:${esc(hex)}"></div>
      <div class="swatch-meta">
        <div class="swatch-title">${esc(label)}</div>
        <div class="mono"><strong>${esc(hex.toUpperCase())}</strong> · RGB(${rgb.r}, ${rgb.g}, ${rgb.b})</div>
        <div class="mono muted">L* ${lab.L.toFixed(1)} · a* ${lab.a.toFixed(1)} · b* ${lab.b.toFixed(1)}</div>
      </div>
    </div>`
}

/** Opens a print-ready dyeing batch sheet and invokes browser Print / Save as PDF. */
export function exportDyeingReportPdf(data: DyeingPdfReportData) {
  if (typeof window === 'undefined') return
  const win = window.open('', '_blank', 'width=920,height=780')
  if (!win) return

  const dyeRows = data.dyes
    .map(
      (d) => `
      <tr>
        <td>${esc(d.commercial_name)}</td>
        <td>${esc(d.manufacturer || '—')}</td>
        <td class="num mono">${d.pct_owf.toFixed(3)} %</td>
        <td class="num mono">${d.quantity_g >= 1000 ? `${(d.quantity_g / 1000).toFixed(3)} kg` : `${d.quantity_g.toFixed(1)} g`}</td>
      </tr>`,
    )
    .join('')

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>${esc(data.title)} — Dyeing Report</title>
<style>
  * { box-sizing: border-box; }
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #111827; margin: 0; padding: 28px; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  h1 { font-size: 20px; margin: 0 0 4px; }
  h2 { font-size: 13px; text-transform: uppercase; letter-spacing: 0.06em; color: #4b5563; margin: 22px 0 8px; border-bottom: 1px solid #e5e7eb; padding-bottom: 4px; }
  .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #111827; padding-bottom: 12px; }
  .muted { color: #6b7280; font-size: 12px; }
  .mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px; }
  .swatches { display: grid; grid-template-columns: repeat(${data.actualHex && data.actualLab ? 3 : 2}, 1fr); gap: 12px; margin-top: 10px; }
  .swatch-card { border: 1px solid #d1d5db; border-radius: 8px; overflow: hidden; }
  .swatch-box { height: 76px; width: 100%; border-bottom: 1px solid #d1d5db; }
  .swatch-meta { padding: 8px 10px; }
  .swatch-title { font-size: 11px; font-weight: 600; text-transform: uppercase; color: #4b5563; margin-bottom: 3px; }
  .grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; }
  .kv { border: 1px solid #e5e7eb; border-radius: 6px; padding: 8px 10px; }
  .kv .k { font-size: 11px; color: #6b7280; }
  .kv .v { font-size: 14px; font-weight: 600; margin-top: 2px; }
  table { width: 100%; border-collapse: collapse; margin-top: 6px; font-size: 13px; }
  th, td { border-bottom: 1px solid #e5e7eb; padding: 7px 8px; text-align: left; }
  th { font-size: 11px; text-transform: uppercase; color: #6b7280; background: #f9fafb; }
  .num { text-align: right; }
  .provenance { margin-top: 18px; padding: 10px 12px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; font-size: 11px; color: #475569; }
  @media print { body { padding: 12px; } }
</style>
</head>
<body>
  <div class="header">
    <div>
      <h1>${esc(data.title)}</h1>
      <div class="muted">Textile Color Intelligence · Cotton Reactive Dyeing Batch Report</div>
    </div>
    <div style="text-align:right">
      <div class="mono"><strong>${esc(data.code || 'DRAFT')}</strong></div>
      <div class="muted">${esc(data.date || new Date().toISOString().slice(0, 10))}</div>
    </div>
  </div>

  <h2>Color Comparison (HEX · RGB · CIELAB · ΔE2000)</h2>
  <div class="swatches">
    ${swatchCard('Target Shade', data.targetHex, data.targetLab)}
    ${swatchCard(`Predicted (ΔE2000 ${data.predictedDeltaE.toFixed(2)})`, data.predictedHex, data.predictedLab)}
    ${data.actualHex && data.actualLab ? swatchCard(`Actual Lab (ΔE2000 ${(data.actualDeltaE ?? 0).toFixed(2)})`, data.actualHex, data.actualLab) : ''}
  </div>

  <h2>Cotton Fabric &amp; Batch Parameters</h2>
  <div class="grid">
    <div class="kv"><div class="k">Fabric Type</div><div class="v">${esc(data.fabricType)}</div></div>
    <div class="kv"><div class="k">Fabric Weight (GSM)</div><div class="v mono">${data.fabricGsm} GSM</div></div>
    <div class="kv"><div class="k">Batch Weight</div><div class="v mono">${data.fabricWeightKg} kg</div></div>
  </div>

  <h2>Reactive Dye Formulation (${data.dyes.length} ${data.dyes.length === 1 ? 'Dye' : 'Dyes'})</h2>
  <table>
    <thead><tr><th>Commercial Dye</th><th>Manufacturer</th><th class="num">Dosage (% owf)</th><th class="num">Required Qty</th></tr></thead>
    <tbody>${dyeRows}</tbody>
  </table>

  <h2>Dyeing Process Conditions (${esc(data.shadeDepth)} Shade)</h2>
  <div class="grid">
    <div class="kv"><div class="k">Water / Liquor Ratio</div><div class="v mono">${data.waterLiters} L (1:${data.liquorRatio})</div></div>
    <div class="kv"><div class="k">Glauber Salt</div><div class="v mono">${data.saltGL} g/L (${data.saltKg} kg)</div></div>
    <div class="kv"><div class="k">Alkali (Soda Ash)</div><div class="v mono">${data.alkaliGL} g/L (${data.alkaliKg} kg)</div></div>
    <div class="kv"><div class="k">Temperature</div><div class="v mono">${data.temperatureC} °C</div></div>
    <div class="kv"><div class="k">Duration</div><div class="v mono">${data.timeMin} min</div></div>
    <div class="kv"><div class="k">Bath pH</div><div class="v mono">${data.ph != null ? data.ph.toFixed(1) : '—'}</div></div>
  </div>

  <div class="provenance">
    <div><strong>Model:</strong> ${esc(data.modelVersion || 'HybridModel')} · <strong>Uncertainty (1σ):</strong> ${data.uncertainty != null ? `±${data.uncertainty.toFixed(2)} ΔE` : '—'}</div>
    <div><strong>Data Source:</strong> ${esc(data.dataSource || 'PolyU 2025 calibrated cotton spectra + Hybrid AI model')}</div>
    ${data.notes ? `<div style="margin-top:4px"><strong>Notes:</strong> ${esc(data.notes)}</div>` : ''}
  </div>

  <script>window.onload = function(){ window.print(); };</script>
</body>
</html>`

  win.document.open()
  win.document.write(html)
  win.document.close()
}
