// Anota cliques e filtros preenchidos no MV. Nunca anota nada de uma tela que tenha campo de senha.
(() => {
  if (window.__gravadorMV) return
  window.__gravadorMV = true
  const curto = (t, n = 80) => (t || '').replace(/\s+/g, ' ').trim().slice(0, n)
  const temSenha = () => [...document.querySelectorAll('input[type=password]')].some((e) => e.offsetParent !== null)
  const caminho = (el) => {
    const partes = []
    for (let e = el; e && e.nodeType === 1 && partes.length < 7; e = e.parentElement) {
      if (e.id) { partes.unshift('#' + CSS.escape(e.id)); break }
      const irmaos = e.parentElement ? [...e.parentElement.children].filter((i) => i.tagName === e.tagName) : []
      partes.unshift(e.tagName.toLowerCase() + (irmaos.length > 1 ? `:nth-of-type(${irmaos.indexOf(e) + 1})` : ''))
    }
    return partes.join(' > ')
  }
  const descrever = (el) => {
    const a = (n) => el.getAttribute?.(n) || undefined
    return {
      tag: el.tagName?.toLowerCase(), id: el.id || undefined, name: a('name'), type: a('type'), role: a('role'),
      classe: curto(a('class')) || undefined, title: a('title'), aria: a('aria-label'), placeholder: a('placeholder'),
      dica: a('data-original-title') || a('data-name') || a('data-field') || undefined,
      rotulo: curto(el.labels?.[0]?.innerText) || undefined,
      texto: el.matches?.('input,select,textarea') ? undefined : curto(el.innerText || el.textContent),
      caminho: caminho(el),
    }
  }
  const enviar = (tipo, ev, extra) => {
    if (temSenha()) return
    const el = ev.composedPath()[0]
    if (!el || el.nodeType !== 1) return
    window.gravarPassoMV({ tipo, ...descrever(el), x: Math.round(ev.clientX ?? 0), y: Math.round(ev.clientY ?? 0), ...extra })
  }
  addEventListener('click', (ev) => enviar('clique', ev), true)
  addEventListener('dblclick', (ev) => enviar('duplo-clique', ev), true)
  addEventListener('change', (ev) => {
    const el = ev.composedPath()[0]
    if (!el || el.type === 'password') return
    enviar('preencheu', ev, { valor: ['checkbox', 'radio'].includes(el.type) ? el.checked : curto(String(el.value ?? '')) })
  }, true)
  addEventListener('keydown', (ev) => {
    if (['Enter', 'Tab', 'Escape'].includes(ev.key) || /^F\d+$/.test(ev.key)) enviar('tecla', ev, { tecla: ev.key })
  }, true)
  window.__controlesMV = () => temSenha() ? [] : [...document.querySelectorAll('input,select,textarea,button,a,[role=button],[role=menuitem],[role=tab],[onclick]')]
    .filter((e) => e.type !== 'password' && e.getClientRects().length > 0).slice(0, 400).map(descrever)
})()
