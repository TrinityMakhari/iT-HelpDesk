/* =====================================================================
   SITE SETTINGS - edit this one file to change contact details and analytics.
   It is loaded on every page before anything else.
   ===================================================================== */
window.SITE = {
  name: 'DoE IT Helpdesk',
  org: 'Limpopo Department of Education',

  // Contact details shown on the home page, footers, privacy policy and 404 page.
  // Address and switchboard: Limpopo Department of Education head office (gov.za contact directory).
  contact: {
    office: 'IT Services, Head Office',
    street: 'Department of Education Building, cnr 113 Biccard & 24 Excelsior Streets, Polokwane, 0700',
    postal: 'Private Bag X9489, Polokwane, 0700',
    phone: '015 290 7611',          // Department switchboard
    tollFree: '0800 265 266',       // Department toll-free line
    website: 'https://www.edu.limpopo.gov.za',
    // Fill these in once the IT office confirms them; they are hidden while empty.
    itPhone: '',                    // e.g. '015 290 0000' (IT office direct line)
    itEmail: '',                    // e.g. 'ithelpdesk@edu.limpopo.gov.za'
    hours: '',                      // e.g. 'Monday to Friday, 07:30 - 16:00'
  },

  // Analytics. Leave provider empty to switch analytics off.
  // Analytics only load after the visitor clicks "Accept" on the cookie banner.
  //   provider: 'plausible'  id: 'your-domain.co.za'          (cookie-free, paid)
  //   provider: 'cloudflare' id: '<Cloudflare Web Analytics token>' (cookie-free, free)
  //   provider: 'ga4'        id: 'G-XXXXXXXXXX'                (Google Analytics 4, uses cookies)
  //   provider: 'goatcounter' id: 'yourcode'                   (cookie-free, free for small sites)
  analytics: { provider: '', id: '' },
};
