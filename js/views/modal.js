// Help dialog shown when the Google sign-in pop-up may be blocked. It only explains; the user changes the setting.
const STEPS = {
  mac: [
    'Click the three dots (⋮) at the top of the app window.',
    'Choose <b>App info</b>.',
    'Choose <b>Settings</b>.',
    'Find <b>Pop-ups and redirects</b> and set it to <b>Allow</b>.'
  ],
  win: [
    'Click (or right-click) the three dots (⋮) at the top of the app window.',
    'Choose <b>App info</b>.',
    'Choose <b>Settings</b>.',
    'Choose <b>More settings and permissions</b>.',
    'Open <b>Pop-ups and redirects</b> and set it to <b>Allow</b>.'
  ]
};

export const defaultHelpTab = () => (/windows/i.test(navigator.userAgent) ? 'win' : 'mac');

export function popupHelpHtml(tab) {
  const t = STEPS[tab] ? tab : 'mac';
  return '<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="modal-title">' +
    '<div class="sheet-head"><h2 id="modal-title">Allow pop-ups for Google sign-in</h2><button class="x" data-a="modal-close" aria-label="Close">✕</button></div>' +
    '<p class="lead">Follow these steps if you don\'t see the Google pop-up when you click Connect to Drive.</p>' +
    '<div class="seg" role="tablist">' +
    '<button role="tab" class="' + (t === 'mac' ? 'on' : '') + '" data-a="modal-tab" data-tab="mac" aria-selected="' + (t === 'mac') + '">Mac (Chrome)</button>' +
    '<button role="tab" class="' + (t === 'win' ? 'on' : '') + '" data-a="modal-tab" data-tab="win" aria-selected="' + (t === 'win') + '">Windows (Chrome)</button></div>' +
    '<ol class="steps">' + STEPS[t].map(s => '<li>' + s + '</li>').join('') + '</ol>' +
    '<p class="hint">Then close this window and press Connect again. Using another browser? Look for "Pop-ups" in the site settings for this app and allow it. Opening the website in a normal browser tab and connecting there also works. You can open this help again from Settings → App.</p>' +
    '<button class="btn wide" data-a="modal-close">Close</button></div>';
}
