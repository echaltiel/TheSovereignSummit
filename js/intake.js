// Press pass and volunteer applications.
// 1. Checks the fields and says plainly what is missing, next to each field.
// 2. Sends a copy to /api/intake (Brevo) in the background. It never waits on Brevo.
// 3. Submits the form to email exactly as before.
// Add ?check=1 to the page address to run the whole flow without sending anything:
// the form posts back to the same page instead of to email or Brevo.
(function () {
  var form = document.querySelector('form[data-intake]');
  if (!form) return;
  var params = new URLSearchParams(location.search);
  var btn = form.querySelector('[type=submit]');
  var btnHTML = btn ? btn.innerHTML : '';
  var thanks = form.querySelector('.inq-form__thanks');

  // After a send, show the thank-you in place of the fields.
  if (params.get('sent') === '1' && thanks) {
    form.classList.add('is-sent');
    thanks.hidden = false;
    return;
  }

  // Our own messages replace the browser's small bubbles. Without this script
  // the browser's own checks still run, so an empty form can never be sent.
  form.noValidate = true;

  var note = document.createElement('p');
  note.className = 'inq-form__note';
  note.setAttribute('role', 'alert');
  note.hidden = true;
  if (btn) btn.insertAdjacentElement('afterend', note);

  function fieldOf(el) { return el.closest ? el.closest('.inq-form__field') : null; }
  function msgFor(el) {
    var v = el.validity;
    if (v.valueMissing) return el.tagName === 'SELECT' ? 'Please choose one.' : 'Please fill this in.';
    if (el.type === 'email') return 'Please enter a full email address.';
    return 'Please check this field.';
  }
  function clear(el) {
    var f = fieldOf(el);
    el.removeAttribute('aria-invalid');
    if (!f) return;
    f.classList.remove('is-invalid');
    var m = f.querySelector('.inq-form__err');
    if (m) m.parentNode.removeChild(m);
  }
  function mark(el) {
    var f = fieldOf(el);
    el.setAttribute('aria-invalid', 'true');
    if (!f) return;
    f.classList.add('is-invalid');
    var m = f.querySelector('.inq-form__err');
    if (!m) { m = document.createElement('em'); m.className = 'inq-form__err'; f.appendChild(m); }
    m.textContent = msgFor(el);
  }
  function recheck(e) {
    var el = e.target;
    if (!el.willValidate || el.getAttribute('aria-invalid') !== 'true') return;
    if (el.checkValidity()) clear(el); else mark(el);
    if (!form.querySelector('[aria-invalid=true]')) note.hidden = true;
  }
  form.addEventListener('input', recheck);
  form.addEventListener('change', recheck);

  // Coming back to the page with the browser's Back button: make the button usable again.
  window.addEventListener('pageshow', function (e) {
    if (!e.persisted) return;
    delete form.dataset.sending;
    if (btn) { btn.disabled = false; btn.innerHTML = btnHTML; }
  });

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    if (form.dataset.sending) return;

    var els = Array.prototype.filter.call(form.elements, function (el) { return el.willValidate; });
    var bad = els.filter(function (el) {
      if (el.required && el.tagName !== 'SELECT' && typeof el.value === 'string' && !el.value.trim()) el.value = '';
      return !el.checkValidity();
    });
    els.forEach(clear);
    if (bad.length) {
      bad.forEach(mark);
      note.textContent = bad.length === 1 ? 'One field above still needs an answer.' : bad.length + ' fields above still need an answer.';
      note.hidden = false;
      try { bad[0].focus({ preventScroll: true }); } catch (err) { bad[0].focus(); }
      bad[0].scrollIntoView({ block: 'center', behavior: 'smooth' });
      return;
    }
    note.hidden = true;
    form.dataset.sending = '1';
    if (btn) { btn.disabled = true; btn.textContent = 'Sending…'; }

    var check = params.get('check') === '1';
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

    // Brevo copy: fire and forget. keepalive lets it finish after the page moves on.
    if (!check) {
      try {
        fetch('/api/intake', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(data), keepalive: true
        }).catch(function () {});
      } catch (err) {}
    }

    // Email gets each checkbox group as one line, e.g. "Thu Feb 4, Sat Feb 6".
    Object.keys(data).forEach(function (k) {
      if (!Array.isArray(data[k])) return;
      Array.prototype.forEach.call(form.querySelectorAll('input[type=checkbox][name="' + k + '"]'), function (c) { c.disabled = true; });
      var h = document.createElement('input'); h.type = 'hidden'; h.name = k; h.value = data[k].join(', ');
      form.appendChild(h);
    });

    if (check) {
      form.action = location.pathname;
      form.method = 'get';
      var c = document.createElement('input'); c.type = 'hidden'; c.name = 'checked'; c.value = '1';
      form.appendChild(c);
    }
    setTimeout(function () { HTMLFormElement.prototype.submit.call(form); }, 60);
  });
})();
