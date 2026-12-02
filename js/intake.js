// Site application and inquiry forms: volunteer, press, sponsor or partner, affiliate.
// 1. Checks the fields and says plainly what is missing, next to each field.
// 2. Sends it to /api/intake, which emails info@ through Brevo and adds the applicant to
//    the matching Brevo list. If that fails, it falls back to FormSubmit.
// 3. Shows the thank-you or a clear error in place. The page never navigates away.
// Add ?check=1 to the page address to run the whole flow without sending anything.
(function () {
  var form = document.querySelector('form[data-intake]');
  if (!form) return;
  var params = new URLSearchParams(location.search);
  var btn = form.querySelector('[type=submit]');
  var btnHTML = btn ? btn.innerHTML : '';
  var thanks = form.querySelector('.inq-form__thanks, .sp-form__thanks');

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
  if (btn) (btn.closest('.sp-form__foot') || btn).insertAdjacentElement('afterend', note);

  function fieldOf(el) { return el.closest ? el.closest('.inq-form__field, .sp-field') : null; }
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

    // FormSubmit can take a minute to answer. After a few seconds, say so on the button.
    var slowNote = setTimeout(function () { if (btn) btn.textContent = 'Sending\u2026 this can take a minute'; }, 6000);

    function done(slow) {
      clearTimeout(slowNote);
      form.classList.add('is-sent');
      if (thanks) {
        if (slow) thanks.textContent += ' If you don\u2019t hear from us within a week, please email info@thesovereignsummit.com.';
        thanks.hidden = false;
        thanks.setAttribute('tabindex', '-1');
        try { thanks.focus({ preventScroll: true }); } catch (err) {}
        thanks.scrollIntoView({ block: 'center', behavior: 'smooth' });
      }
    }
    function failed() {
      clearTimeout(slowNote);
      delete form.dataset.sending;
      if (btn) { btn.disabled = false; btn.innerHTML = btnHTML; }
      note.textContent = 'We could not confirm this was sent. Please try again in a minute, or email info@thesovereignsummit.com.';
      note.hidden = false;
    }

    if (check) {
      var slowCheck = params.get('slow') === '1';
      setTimeout(function () { done(slowCheck); }, slowCheck ? 7000 : 600);
      return;
    }

    // 1. Our own function: emails info@ through Brevo and adds the applicant to the right list.
    //    It answers in a second or two; 15 seconds is the limit.
    var ctrl = window.AbortController ? new AbortController() : null;
    var apiTimer = setTimeout(function () { if (ctrl) ctrl.abort(); }, 15000);
    fetch('/api/intake', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
      body: JSON.stringify(data),
      signal: ctrl ? ctrl.signal : undefined
    }).then(function (r) {
      clearTimeout(apiTimer);
      if (!r.ok) throw new Error(r.status);
      done();
    }).catch(function () {
      clearTimeout(apiTimer);
      viaFormSubmit();
    });

    // 2. Backup only if that failed: FormSubmit, which can take a minute. After 45 seconds with
    //    no answer, thank them and say what to do if they hear nothing. A real error shows the error.
    function viaFormSubmit() {
      var mail = {};
      Object.keys(data).forEach(function (k) {
        if (k === 'kind' || k === '_next') return;
        mail[k] = Array.isArray(data[k]) ? data[k].join(', ') : data[k];
      });
      mail._captcha = 'false';
      var timer = setTimeout(function () { timer = null; done(true); }, 45000);
      fetch(form.action.replace('formsubmit.co/', 'formsubmit.co/ajax/'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        body: JSON.stringify(mail)
      }).then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (j) {
          if (!r.ok || String(j.success) !== 'true') throw new Error(j.message || r.status);
        });
      }).then(function () {
        if (timer === null) return;
        clearTimeout(timer); done();
      }).catch(function () {
        if (timer === null) return;
        clearTimeout(timer); timer = null; failed();
      });
    }
  });
})();
