'use client'

import { useEffect, useState } from 'react'
import { FabricDye } from './fabric-dye'

export function ShellRibbon() {
  const [hex, setHex] = useState('')
  useEffect(() => setHex(localStorage.getItem('nasaq-shade') ?? ''), [])
  return <FabricDye hex={hex} quiet />
}
