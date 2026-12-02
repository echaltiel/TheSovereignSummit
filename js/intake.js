// Sends a copy of the press or volunteer application to /api/intake (Brevo),
// then submits the form to email exactly as before. Brevo never blocks the email.
(function () {
  var form = document.querySelector('form[data-intake]');
  if (!form) return;
  form.addEventListener('submit', function (e) {
    if (form.dataset.sending) return;
    e.preventDefault();
    form.dataset.sending = '1';
    var data = { kind: form.getAttribute('data-intake') };
    Array.prototype.forEach.call(form.elements, function (el) {
      if (!el.name || el.type === 'submit') return;
      if (el.type === 'checkbox') {
        if (!el.checked) return;
        (data[el.name] = data[el.name] || []).push(el.value);
      } else {
        data[el.name] = el.value;
      }
    });
    var done = false;
    function go() {
      if (done) return; done = true;
      // Email gets each checkbox group as one line, e.g. "Thu Feb 4, Sat Feb 6".
      Object.keys(data).forEach(function (k) {
        if (!Array.isArray(data[k])) return;
        Array.prototype.forEach.call(form.querySelectorAll('input[type=checkbox][name="' + k + '"]'), function (c) { c.disabled = true; });
        var h = document.createElement('input'); h.type = 'hidden'; h.name = k; h.value = data[k].join(', ');
        form.appendChild(h);
      });
      HTMLFormElement.prototype.submit.call(form);
    }
    var btn = form.querySelector('[type=submit]');
    if (btn) btn.disabled = true;
    try {
      fetch('/api/intake', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data), keepalive: true
      }).then(go, go);
    } catch (err) { go(); }
    setTimeout(go, 3500);
  });
})();
