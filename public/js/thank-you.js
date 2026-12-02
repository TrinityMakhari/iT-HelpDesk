/* Thank-you page: the wording depends on what was just submitted (?for=register|forgot). */
(function () {
  'use strict';
  var kind = new URLSearchParams(location.search).get('for');
  var name = (new URLSearchParams(location.search).get('name') || '').slice(0, 60);
  var PAGES = {
    register: {
      kicker: 'Registration received',
      title: 'Thank you' + (name ? ', ' + name : '') + '! Your account is waiting for approval.',
      lead: 'Your details matched the Department\'s employee records. The System Administrator now needs to review and approve your account.',
      steps: ['The System Administrator reviews your account and confirms your access level.', 'Come back and log in with your work email and the password you chose.', 'Report and track IT problems from any office computer.'],
      icon: '<path d="M5 22h14"/><path d="M5 2h14"/><path d="M17 22v-4.172a2 2 0 0 0-.586-1.414L12 12l-4.414 4.414A2 2 0 0 0 7 17.828V22"/><path d="M7 2v4.172a2 2 0 0 0 .586 1.414L12 12l4.414-4.414A2 2 0 0 0 17 6.172V2"/>',
      tone: 'pending',
      docTitle: 'Registration received · DoE IT Helpdesk',
    },
    forgot: {
      kicker: 'Request sent',
      title: 'Thank you. Your password reset request has been sent.',
      lead: 'The System Administrator has been notified and will reset your password to the default password.',
      steps: ['The System Administrator resets your password.', 'They tell you the default password in person or by phone, never by email.', 'Log in with your same work email and the default password, then choose your own new password.'],
      icon: '<path d="M14.536 21.686a.5.5 0 0 0 .937-.024l6.5-19a.496.496 0 0 0-.635-.635l-19 6.5a.5.5 0 0 0-.024.937l7.93 3.18a2 2 0 0 1 1.112 1.11z"/><path d="m21.854 2.147-10.94 10.939"/>',
      tone: 'ok',
      docTitle: 'Request sent · DoE IT Helpdesk',
    },
  };
  var p = PAGES[kind];
  if (!p) return; // generic thank-you text stays
  function set(id, text) { var el = document.getElementById(id); if (el) el.textContent = text; }
  set('ty-kicker', p.kicker);
  set('ty-title', p.title);
  set('ty-lead', p.lead);
  document.title = p.docTitle;
  var ic = document.getElementById('ty-ic');
  ic.className = 'status-ic ' + p.tone;
  ic.innerHTML = '<svg class="i" viewBox="0 0 24 24">' + p.icon + '</svg>';
  var ol = document.getElementById('ty-steps');
  p.steps.forEach(function (s) { var li = document.createElement('li'); li.textContent = s; ol.appendChild(li); });
})();
