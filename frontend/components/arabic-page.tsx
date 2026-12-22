'use client'

import { useEffect } from 'react'
import { useLang } from '@/components/lang-provider'
import { AR } from '@/lib/ar-dict'

const SKIP_TRANSLATE = new Set(['SCRIPT', 'STYLE', 'TEXTAREA'])
const SKIP_BIDI = new Set(['SCRIPT', 'STYLE'])
const ATTRS = ['placeholder', 'title', 'aria-label', 'alt']
const KEYS = Object.keys(AR).sort((a, b) => b.length - a.length)
const ARABIC = /[\u0600-\u06FF]/

const originals = new WeakMap<Node, string>()
const attrOriginals = new WeakMap<Element, Record<string, string>>()

/** Keys that start and end with a Latin letter only match whole words. */
function matcher(key: string): RegExp | null {
  if (!/^[A-Za-z]/.test(key) || !/[A-Za-z0-9)]$/.test(key)) return null
  const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return new RegExp(`(?<![A-Za-z0-9])${escaped}(?![A-Za-z0-9])`, 'g')
}

const MATCHERS = KEYS.map((k) => [k, matcher(k)] as const)

/** Sentences whose numbers change with the data, rewritten rather than looked up. */
const RULES: [RegExp, string][] = [
  [/\(error ([\d.]+) → ([\d.]+) g\/m² on unseen combinations\)/g, '(الخطأ من $1 إلى $2 g/m² في تركيبات ما اتدربش عليها)'],
  [
    /'domain' is the range holding ([\d.]+ ?%) of the training data \(stitch length ([\d.\-–]+) mm\/10 loops\); predictions outside it are extrapolations\./g,
    '«المدى» هو النطاق اللي فيه $1 من بيانات التدريب (طول الغرزة $2 مم/10 غرز)؛ أي توقع بره النطاق ده يبقى استقراء.',
  ],
  [/n=(\d+), synthetic test split/g, 'n=$1، تقسيم اختبار محاكاة'],
  [/n=(\d+), structural extrapolation split/g, 'n=$1، تقسيم استقراء بنيوي'],
  [/nominal (\d+)%, calibration n=(\d+)/g, 'اسمي $1%، معايرة n=$2'],
  [/calibration n=(\d+)/g, 'معايرة n=$1'],
  [/Trained on ([\d,]+) real knitting records/g, 'اتدرّب على $1 سجل حياكة حقيقي'],
  [
    /([\d.]+)% of the test inputs also appear in training, so the "unseen combinations" row is the fairer estimate\./g,
    '$1% من مدخلات الاختبار موجودة كمان في التدريب، فسطر «تركيبات ما اتدربش عليها» هو التقدير الأعدل.',
  ],
  [/(\d+) of (\d+)/g, '$1 من $2'],
  [/Hue (\d+)° · L (\d+)/g, 'درجة $1° · L $2'],
  [/Grey (\d+)/g, 'رمادي $1'],
  [/([\d.]+)% to ([\d.]+)%/g, '$1% إلى $2%'],
  [/Median upper bound at (\d+)%/g, 'الحد الأعلى الوسيط عند $1%'],
  [/^for$/g, 'لـ'],
  [/^% to$/g, '% إلى'],
  [/(.+) swatch$/g, '$1 — عينة'],
  [/(.+) stock$/g, '$1 — مخزون'],
  [/^Edit (.+)$/g, 'تعديل $1'],
  [/^Delete (.+)$/g, 'مسح $1'],
  [/^(.+) color (#[0-9A-Fa-f]{6})$/g, '$1 لون $2'],
]

/** Names we keep exactly as written, shielded from the shorter words inside them. */
const IDENTITY = KEYS.filter((k) => AR[k] === k && k.length > 4)

function protect(text: string, out: string[], back: string[]): string {
  let s = text
  for (const key of IDENTITY) {
    if (!s.includes(key)) continue
    const token = `\u0001${out.length}\u0001`
    out.push(token)
    back.push(key)
    s = s.split(key).join(token)
  }
  return s
}

function translateText(text: string): string {
  if (ARABIC.test(text)) return text
  // a Colour Index name is a stored identifier: never translated, never reordered
  if (/^[\s·]*C\.I\.\s/.test(text)) return text
  const tokens: string[] = []
  const names: string[] = []
  let out = protect(text, tokens, names)
  for (const [re, to] of RULES) {
    re.lastIndex = 0
    out = out.replace(re, to)
  }
  for (const [key, re] of MATCHERS) {
    if (re) {
      re.lastIndex = 0
      if (re.test(out)) {
        re.lastIndex = 0
        out = out.replace(re, AR[key])
      }
    } else if (out.includes(key)) {
      out = out.split(key).join(AR[key])
    }
  }
  for (let i = 0; i < tokens.length; i++) out = out.split(tokens[i]).join(names[i])
  return out
}

// codes, ranges and units must not be reordered by the RTL paragraph direction
const LTR_TOKEN =
  /(#[0-9A-Fa-f]{6}\b|±\s?\d+(?:[.,]\d+)?(?:\s?ΔE)?(?:\s?\(1σ\))?|\bΔE\s?≤?\s?\d+(?:\.\d+)?|\bRGB\([^)]*\)|\b\d+(?:\.\d+)?(?:\s?(?:%|g\/L|kg|°C|min|mm|g\/m²|ΔE))|\b\d+(?:\.\d+)?\s*[-–]\s*\d+(?:\.\d+)?\b|\b\d+:\d+\b|\bpH\s?\d+(?:\.\d+)?)/g

function ltrSpan(text: string): HTMLSpanElement {
  const span = document.createElement('span')
  span.setAttribute('dir', 'ltr')
  span.setAttribute('data-bidi', 'ltr')
  span.className = 'nasaq-bidi'
  span.textContent = text
  return span
}

function isolateBidi(root: Node) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  const nodes: Text[] = []
  while (walker.nextNode()) nodes.push(walker.currentNode as Text)
  for (const node of nodes) {
    const parent = node.parentElement
    if (!parent || SKIP_BIDI.has(parent.tagName) || parent.closest('[data-bidi="ltr"], svg, option, textarea, title, [data-no-translate]')) continue
    const value = node.nodeValue ?? ''
    if (!value.trim()) continue
    if (!ARABIC.test(value)) {
      // a cell that is only a code, a number or a unit stays left-to-right as a whole
      if (/[A-Za-z0-9]/.test(value)) node.parentNode?.replaceChild(ltrSpan(value), node)
      continue
    }
    LTR_TOKEN.lastIndex = 0
    if (!LTR_TOKEN.test(value)) continue
    LTR_TOKEN.lastIndex = 0
    const frag = document.createDocumentFragment()
    let last = 0
    let match: RegExpExecArray | null
    while ((match = LTR_TOKEN.exec(value)) !== null) {
      if (match.index > last) frag.appendChild(document.createTextNode(value.slice(last, match.index)))
      frag.appendChild(ltrSpan(match[0]))
      last = match.index + match[0].length
    }
    if (last < value.length) frag.appendChild(document.createTextNode(value.slice(last)))
    node.parentNode?.replaceChild(frag, node)
  }
}

const SEPARATOR = /^\s*[-–—/·:±×x]\s*$/

/** Puts a range, a percentage or a divided pair back into one left-to-right run. */
function mergeSpans(root: ParentNode) {
  root.querySelectorAll('[data-bidi="ltr"]').forEach((span) => {
    let next = span.nextSibling
    if (next && next.nodeType === Node.TEXT_NODE && /^%/.test(next.nodeValue ?? '')) {
      span.textContent = `${span.textContent ?? ''}%`
      next.nodeValue = (next.nodeValue ?? '').slice(1)
      next = span.nextSibling
    }
    if (next && next.nodeType === Node.TEXT_NODE && SEPARATOR.test(next.nodeValue ?? '')) {
      const after = next.nextSibling
      if (after && after.nodeType === Node.ELEMENT_NODE && (after as Element).getAttribute('data-bidi') === 'ltr') {
        span.textContent = `${span.textContent ?? ''}${next.nodeValue ?? ''}${after.textContent ?? ''}`
        after.remove()
        next.remove()
      }
    }
  })
}

function fixHexInputs(root: ParentNode) {
  root.querySelectorAll('input').forEach((el) => {
    const input = el as HTMLInputElement
    if (input.value && input.value.startsWith('#')) input.setAttribute('dir', 'ltr')
  })
}

function walkText(node: Node) {
  if (node.nodeType === Node.TEXT_NODE) {
    const parent = node.parentElement
    if (!parent || SKIP_TRANSLATE.has(parent.tagName) || parent.closest('[data-no-translate]')) return
    const raw = node.nodeValue ?? ''
    if (!raw.trim()) return
    if (!originals.has(node)) originals.set(node, raw)
    const source = originals.get(node) ?? raw
    const next = translateText(source)
    if (next !== raw) node.nodeValue = next
    return
  }
  if (node.nodeType === Node.ELEMENT_NODE) {
    const el = node as Element
    if (SKIP_TRANSLATE.has(el.tagName) || el.closest('[data-no-translate]')) return
    for (const attr of ATTRS) {
      const value = el.getAttribute(attr)
      if (!value || ARABIC.test(value)) continue
      const store = attrOriginals.get(el) ?? {}
      if (!(attr in store)) {
        store[attr] = value
        attrOriginals.set(el, store)
      }
      const next = translateText(store[attr])
      if (next !== value) el.setAttribute(attr, next)
    }
  }
  node.childNodes.forEach(walkText)
}

function restore(node: Node) {
  if (node.nodeType === Node.TEXT_NODE) {
    const original = originals.get(node)
    if (original !== undefined && node.nodeValue !== original) node.nodeValue = original
    return
  }
  if (node.nodeType === Node.ELEMENT_NODE) {
    const el = node as Element
    const store = attrOriginals.get(el)
    if (store) {
      for (const [attr, value] of Object.entries(store)) el.setAttribute(attr, value)
    }
  }
  node.childNodes.forEach(restore)
}

/**
 * Translates the visible page into Arabic in place. English comes back on a reload, because
 * bidi isolation rewrites text nodes and an in-place restore would leave Arabic fragments behind.
 */
export function ArabicPage() {
  const { lang } = useLang()

  useEffect(() => {
    if (typeof document === 'undefined') return
    const body = document.body

    if (lang !== 'ar') {
      if (document.documentElement.dataset.nasaqTranslated === '1') {
        delete document.documentElement.dataset.nasaqTranslated
        window.location.reload()
        return
      }
      restore(body)
      return
    }

    document.documentElement.dataset.nasaqTranslated = '1'
    walkText(body)
    isolateBidi(body)
    mergeSpans(document)
    fixHexInputs(document)
    const observer = new MutationObserver((records) => {
      for (const record of records) {
        record.addedNodes.forEach((n) => {
          walkText(n)
          isolateBidi(n as Node)
          if (n.nodeType === Node.ELEMENT_NODE) {
            mergeSpans(n as Element)
            fixHexInputs(n as Element)
          }
        })
        if (record.type === 'characterData' && record.target) walkText(record.target)
      }
    })
    observer.observe(body, { childList: true, subtree: true, characterData: true })
    return () => observer.disconnect()
  }, [lang])

  return null
}
