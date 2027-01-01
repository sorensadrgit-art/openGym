import React from 'react'
import { createRoot } from 'react-dom/client'
import { Fieldbook } from './fieldbook.jsx'
import { createFieldbookStore } from './session-store.js'
import './fieldbook.css'

const scenario = new URLSearchParams(window.location.search).get('scenario')
const store = createFieldbookStore({ scenario })
createRoot(document.getElementById('fieldbook-root')).render(<Fieldbook store={store} />)
