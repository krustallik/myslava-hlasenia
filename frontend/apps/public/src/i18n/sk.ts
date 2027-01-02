const days = (count: number) => `${count} ${count === 1 ? 'deň' : count >= 2 && count <= 4 ? 'dni' : 'dní'}`;

/** Whole years as years: a law and a person count them so. */
const period = (count: number) => {
  const years = count / 365;
  return Number.isInteger(years) ? `${years} ${years === 1 ? 'rok' : 'roky'}` : days(count);
};

export const sk = {
  title: 'Hlásenia Myslava',
  description: 'Nahláste nesvietiacu lampu alebo neporiadok v Košiciach-Myslave.',
  close: 'Zavrieť',
  retry: 'Skúsiť znova',
  loading: 'Načítava sa…',
  backToMap: 'Späť na mapu',
  contactAndPrivacy: 'Kontakt a osobné údaje',
  language: 'Jazyk',
  theme: { dark: 'Tmavý vzhľad', light: 'Svetlý vzhľad' },
  notFound: 'Táto stránka neexistuje.',
  days,

  map: {
    region: 'Mapa Myslavy',
    zoomIn: 'Priblížiť',
    zoomOut: 'Oddialiť',
    layers: 'Čo chcete vidieť',
    lampLayer: 'Svetlá',
    disorderLayer: 'Neporiadok',
    lampIntro: 'Kliknite na lampu, ktorá nesvieti alebo je poškodená.',
    disorderIntro: 'Kliknite na miesto, kde vidíte zle zaparkované auto, odpad alebo spadnutý strom.',
    reportDisorder: 'Nahlásiť neporiadok',
    lamp: 'Lampa',
    reportedLamp: 'Už nahlásená lampa',
    lampNumber: (number: string) => `Lampa ${number}`,
    reportLamp: 'Nahlásiť poruchu',
    alreadyReported: (date: string) =>
      `Porucha tejto lampy je nahlásená od ${date}. Znova ju hláste, len ak viete niečo nové.`,
    period: 'Obdobie',
    periods: { month: 'Posledný mesiac', 'half-year': 'Posledný polrok', year: 'Posledný rok', all: 'Všetky' },
    count: (count: number) =>
      count === 0
        ? 'V tomto období nie sú žiadne hlásenia.'
        : `${count} ${count === 1 ? 'hlásenie' : count <= 4 ? 'hlásenia' : 'hlásení'}`,
    reportedOn: (date: string) => `Nahlásené ${date}`,
    solvedOn: (date: string) => `vyriešené ${date}`,
    officeSays: 'Vyjadrenie úradu',
    photo: (index: number) => `Fotografia ${index}`,
    hereTitle: 'Je neporiadok tu?',
    hereHint: 'Ak nie, kliknite na mapu na správne miesto.',
    outsideTitle: 'Toto miesto je mimo Myslavy',
    outsideHint: 'Hlásenia prijímame iba z ohraničeného územia.',
    pickTitle: 'Kde to je?',
    pickHint: 'Posuňte mapu alebo na ňu kliknite, aby špička značky ukazovala na presné miesto.',
    pickOutside: 'Toto miesto je mimo Myslavy. Posuňte značku dovnútra ohraničeného územia.',
    pickConfirm: 'Pokračovať',
    cancel: 'Zrušiť',
    myLocation: 'Moja poloha',
    locationQuestion: {
      title: 'Ukázať na mape, kde ste?',
      reason:
        'Ak práve stojíte pri lampe alebo neporiadku, ktorý chcete nahlásiť, hneď uvidíte, kde na mape to je. Prehliadač sa vás na povolenie ešte spýta.',
      promise: 'Polohu neukladáme a úradu ju neposielame.',
      yes: 'Povoliť polohu',
      no: 'Teraz nie',
    },
    location: {
      requesting: 'Zisťuje sa vaša poloha…',
      denied: 'Poloha nie je povolená. Nájdite miesto na mape.',
      timeout: 'Polohu sa nepodarilo zistiť včas. Nájdite miesto na mape.',
      unavailable: 'Polohu sa nepodarilo zistiť. Nájdite miesto na mape.',
      unsupported: 'Tento prehliadač nevie zistiť polohu. Nájdite miesto na mape.',
      outside: 'Teraz ste mimo Myslavy.',
    },
    dataFailed: 'Údaje sa nepodarilo načítať.',
    mapFailed: 'Obrázok mapy sa nenačítal. Skúste stránku načítať znova.',
  },

  form: {
    lampTitle: 'Porucha lampy',
    disorderTitle: 'Neporiadok',
    lampGone: 'Táto lampa už v zozname nie je. Vyberte inú na mape.',
    placeMissing: 'Najprv vyberte miesto na mape.',
    changePlace: 'Zmeniť miesto',
    what: 'Čo sa stalo?',
    description: 'Opis',
    descriptionHint: {
      lamp: 'Napíšte, čo je s lampou. Nepíšte sem mená ani iné osobné údaje.',
      disorder: 'Napríklad pri ktorom dome alebo odkedy. Nepíšte sem mená ani iné osobné údaje.',
    },
    optional: 'nepovinné',
    photos: 'Fotografie',
    photosHint: 'Najviac 5. Údaje o mieste a telefóne z nich odstránime.',
    addPhoto: 'Pridať fotografiu',
    removePhoto: (index: number) => `Odstrániť fotografiu ${index}`,
    photosLost: 'Stránka sa medzitým znova načítala. Fotografie, prosím, pridajte ešte raz.',
    photoLoading: 'Fotografia sa pripravuje…',
    contact: 'Kontakt na vás',
    contactHint: 'Vidí ho iba úrad, aby sa vás mohol opýtať na podrobnosti. Na mape nebude.',
    phone: 'Telefón',
    email: 'E-mail',
    name: 'Meno',
    consentStart: 'Súhlasím so spracovaním mojich osobných údajov na vybavenie tohto hlásenia.',
    consentLink: 'Čo s nimi robíme',
    danger: 'Hrozí niekomu nebezpečenstvo? Volajte 112. Hlásenia nikto nečíta nepretržite.',
    send: 'Odoslať hlásenie',
    sending: 'Odosiela sa…',
    verification: {
      sendPhone: 'Poslať SMS kód',
      sendEmail: 'Poslať kód na e-mail',
      sending: 'Posiela sa kód…',
      codeLabel: '6-miestny overovací kód',
      verify: 'Overiť kód',
      verifying: 'Overuje sa…',
      resend: 'Poslať znova',
      resendIn: (seconds: number) => `Poslať znova o ${seconds} s`,
      sentPhone: 'SMS s 6-miestnym kódom sme poslali. Platí 10 minút.',
      sentEmail: 'E-mail s 6-miestnym kódom sme poslali. Pozrite si aj spam. Platí 10 minút.',
      verifiedPhone: 'Telefónne číslo je overené.',
      verifiedEmail: 'E-mailová adresa je overená.',
      invalidCode: 'Nesprávny kód. Skúste znova.',
      expired: 'Kód vypršal. Požiadajte o nový.',
      busy: 'Priveľa žiadostí o kód. Skúste to neskôr.',
      deliveryFailed: 'Kód sa nepodarilo odoslať. Skúste to znova.',
    },
    errors: {
      category: 'Vyberte, čo sa stalo.',
      description: 'Napíšte, čo sa stalo.',
      descriptionLong: 'Opis môže mať najviac 2000 znakov.',
      phone: 'Zadajte platné telefónne číslo, napríklad 0905 123 456.',
      email: 'Zadajte platnú e-mailovú adresu.',
      phoneVerify: 'Overte telefónne číslo 6-miestnym SMS kódom.',
      emailVerify: 'Overte e-mailovú adresu 6-miestnym kódom.',
      name: 'Meno môže mať najviac 120 znakov.',
      consent: 'Bez súhlasu nemôžeme hlásenie prijať.',
      photos: 'Fotografiu sa nepodarilo otvoriť. Skúste inú (JPEG, PNG alebo WebP).',
      photosMany: 'Pridať môžete najviac 5 fotografií.',
      photosLarge: 'Fotografie sú spolu príliš veľké. Odstráňte niektorú.',
      place: 'Miesto je mimo Myslavy. Vyberte iné na mape.',
      lamp: 'Táto lampa už v zozname nie je. Vyberte inú na mape.',
      consentOutdated: 'Text o osobných údajoch sa zmenil. Načítajte stránku znova.',
      busy: 'Z vašej siete prišlo priveľa hlásení. Skúste to o 10 minút.',
      network: 'Nepodarilo sa spojiť so serverom. Nič sa nestratilo, skúste odoslať znova – hlásenie prijmeme iba raz.',
      unknown: 'Hlásenie sa nepodarilo odoslať. Skúste to, prosím, znova.',
    },
  },

  mine: {
    title: (number: number) => `Hlásenie č. ${number}`,
    thanks: 'Ďakujeme, hlásenie sme prijali.',
    duplicate: 'Hlásenie prišlo už pri predošlom pokuse, zmeny urobené po ňom v ňom nie sú.',
    linkEmailed: (email: string) =>
      `Na adresu ${email} sme vám poslali odkaz, cez ktorý môžete sledovať, ako hlásenie pokračuje. Keď ho uzavrieme, napíšeme vám znova. Ak správu nevidíte, pozrite sa aj do nevyžiadanej pošty (spam).`,
    linkTitle: 'Uložte si odkaz na túto stránku',
    linkHint:
      'Iba cez tento odkaz uvidíte, ako hlásenie pokračuje, a môžete vymazať svoje údaje. Nikomu ho neposielajte.',
    copy: 'Kopírovať odkaz',
    copied: 'Odkaz je skopírovaný.',
    copyFailed: 'Skopírujte adresu z riadka prehliadača.',
    share: 'Poslať si odkaz',
    status: 'Stav',
    history: 'Priebeh',
    details: 'Čo ste nahlásili',
    place: 'Miesto',
    removed: (date: string) => `Osobné údaje z tohto hlásenia sú vymazané (${date}).`,
    withdraw: 'Vymazať moje údaje',
    withdrawHint:
      'Odvoláte tým súhlas. Vymažeme váš kontakt, opis aj fotografie; na mape ostane iba druh, miesto a stav.',
    withdrawSure: 'Naozaj vymazať? Úrad vás už nebude môcť kontaktovať a nedá sa to vrátiť.',
    withdrawYes: 'Áno, vymazať',
    withdrawFailed: 'Údaje sa nepodarilo vymazať. Skúste to znova.',
    unknownTitle: 'Hlásenie sa nenašlo',
    unknown: 'Skontrolujte, či je odkaz celý.',
    failed: 'Hlásenie sa nepodarilo načítať.',
  },

  info: {
    title: 'Kontakt a osobné údaje',
    contact: 'Kontakt',
    privacy: 'Čo bude s mojimi údajmi',
    website: 'Stránka mestskej časti',
    version: (date: string) => `Znenie platné od ${date}.`,
    paragraphs: ({
      days: count,
      limitDays,
    }: {
      days: number;
      limitDays: number;
    }): Array<[title: string, text: string]> => [
      ['Kto za ne zodpovedá', 'Prevádzkovateľom je Mestská časť Košice-Myslava. Kontakt je na začiatku tejto stránky.'],
      [
        'Čo a prečo zbierame',
        'Telefón, e-mail a meno (ak ich uvediete), opis, fotografie a miesto. Potrebujeme ich iba na vybavenie hlásenia: na e-mail vám príde potvrdenie s odkazom na hlásenie a správa, keď ho uzavrieme. Právnym základom je váš súhlas podľa čl. 6 ods. 1 písm. a) GDPR. Súhlas je dobrovoľný, bez neho však hlásenie cez túto stránku neprijmeme.',
      ],
      [
        'Kto ich uvidí',
        'Zamestnanci miestneho úradu, ktorí hlásenia vybavujú, a správca servera. Správy pre vás doručuje poskytovateľ e-mailovej schránky, z ktorej odchádzajú. Nikomu inému údaje neposielame a nerozhodujeme podľa nich automaticky.',
      ],
      [
        'Čo je verejné',
        'Pri neporiadku druh, miesto, dátum a stav. Pri lampe iba to, že je nahlásená. Opis a fotografie sa na mape objavia, len ak ich úrad skontroluje a zverejní. Váš kontakt nikdy.',
      ],
      [
        'Ako dlho ich máme',
        `Kontakt a všetko, čo úrad nezverejnil (opis, fotografie), sa automaticky vymaže ${count < limitDays ? `${period(count)} po uzavretí hlásenia, najneskôr ${period(limitDays)} po jeho odoslaní` : `${period(limitDays)} po odoslaní hlásenia`}. V zálohách ostanú najviac ďalších 30 dní.`,
      ],
      [
        'Vaše práva',
        'Súhlas môžete kedykoľvek odvolať: cez odkaz, ktorý ste dostali po odoslaní, alebo e-mailom úradu. Môžete žiadať o prístup k údajom, ich opravu, vymazanie, obmedzenie alebo prenos. Sťažnosť môžete podať na Úrad na ochranu osobných údajov SR.',
      ],
      [
        'Technické údaje',
        'Stránka nepoužíva cookies na sledovanie; počítame iba, koľkokrát za deň ju niekto otvoril, nie kto. V prehliadači si pamätá jazyk, vzhľad a rozpísané hlásenie, kým kartu nezavriete. Ak povolíte polohu, na mape ju ukáže iba váš prehliadač, nám ju neposiela. Obrázok mapy sa načítava zo serverov OpenStreetMap, ktoré pritom vidia vašu IP adresu. Náš server si IP adresu krátko pamätá na ochranu pred zneužitím.',
      ],
    ],
  },
};

export type Messages = typeof sk;
