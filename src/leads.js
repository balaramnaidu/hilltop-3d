// Lead capture for the inquiry forms (investor corner, leasing page, neighbor updates).
// Sends through FormSubmit, like the deck request form; if that fails, the visitor's
// email app opens with the inquiry ready to send.
//
// Investor inquiries go to invest@; everything else (leasing, press, living at Hilltop,
// neighbor updates) goes to info@.
const INVEST = 'invest@hilltopdistrict.com';
const INFO = 'info@hilltopdistrict.com';
export function routeFor(interest) {
  return interest === 'Investing' ? INVEST : INFO;
}
const EMAIL = /^\S+@\S+\.\S+$/;
const LABEL = (el) => (el.closest('label') ? el.closest('label').firstChild.textContent.trim() : el.name);

export function wireLeadForm(form, { subject, okText, route } = {}) {
  if (!form) return;
  const status = form.querySelector('.form__status');
  const btn = form.querySelector('button[type="submit"]');
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (form.elements._honey && form.elements._honey.value) return;          // a bot filled the hidden field
    const bad = [];
    for (const el of form.elements) {
      if (!el.name || el.type === 'hidden' || el.name === '_honey') continue;
      let ok = true;
      if (el.type === 'checkbox') ok = !el.required || el.checked;
      else if (el.required) ok = !!el.value.trim();
      if (ok && el.type === 'email' && el.value.trim()) ok = EMAIL.test(el.value.trim());
      el.classList.toggle('is-bad', !ok); if (!ok) bad.push(el);
    }
    if (bad.length) { status.textContent = bad[0].type === 'checkbox' ? 'Please tick the confirmation box to continue.' : `Please check: ${bad.map(LABEL).join(', ')}.`; bad[0].focus(); return; }

    const data = {};
    for (const [k, v] of new FormData(form)) { if (k === '_honey' || !String(v).trim()) continue; data[k] = data[k] ? `${data[k]}, ${v}` : String(v).trim(); }
    const subj = typeof subject === 'function' ? subject(data) : subject || 'Hilltop District — website inquiry';
    const q = new URLSearchParams(location.search), utm = ['utm_source', 'utm_medium', 'utm_campaign'].map((k) => q.get(k) && `${k}=${q.get(k)}`).filter(Boolean).join(' ');
    const meta = { page: location.pathname + location.hash, referrer: document.referrer || 'direct', ...(utm ? { campaign: utm } : {}), sent: new Date().toISOString() };
    const TO = routeFor(route || data.interest);
    const body = Object.entries({ ...data, ...meta }).map(([k, v]) => `${k.replace(/_/g, ' ')}: ${v}`).join('\n');
    const mailto = `mailto:${TO}?subject=${encodeURIComponent(subj)}&body=${encodeURIComponent(body)}`;

    btn.disabled = true; status.textContent = 'Sending…';
    fetch(`https://formsubmit.co/ajax/${TO}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ _subject: subj, _template: 'table', _replyto: data.email, ...data, ...meta }),
    }).then((r) => r.json().then((d) => r.ok && String(d.success) === 'true')).then((ok) => {
      if (!ok) throw new Error('not sent');
      form.reset(); status.textContent = okText || 'Thank you. Your inquiry has been sent and we will be in touch.';
    }).catch(() => {
      status.textContent = 'We could not send it automatically. Your email app will open with the inquiry ready to send.';
      location.href = mailto;
    }).finally(() => { btn.disabled = false; });
  });
}
