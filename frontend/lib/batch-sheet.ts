export type BatchSheetInput = {
  title: string
  target_hex: string
  predicted_hex: string
  predicted_delta_e: number
  fabric_type: string
  fabric_gsm: number
  batch_kg: number
  salt_gL: number
  alkali_gL: number
  temperature_c: number
  time_min: number
  liquor_ratio: number
  dyes: { commercial_name: string; pct_owf: number; quantity_kg: number }[]
  note?: string
}

/** Ask the backend for a real PDF and save it. No print dialog. */
export async function downloadBatchSheet(body: BatchSheetInput) {
  const res = await fetch('/api/report/batch-sheet', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!res.ok) throw new Error('Could not build the batch sheet.')
  const blob = await res.blob()
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = 'nasaq-batch-sheet.pdf'
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}
